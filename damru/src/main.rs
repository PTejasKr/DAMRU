use std::path::{Path, PathBuf};
use std::process::{Command, ExitCode};

use clap::{Parser, Subcommand, ValueEnum};

use flagsmith_doctor::checks::Status;
use flagsmith_doctor::envfile::ensure_env_from_template;
use flagsmith_doctor::orchestrator::run_setup_steps;
use flagsmith_doctor::report::{load_last_status, save_report, DoctorReport};
use flagsmith_doctor::runtime::{select_runtime_profile, RuntimeProfile};
use flagsmith_doctor::{detect_environment, ensure_flagsmith_checkout, run_all_checks};

#[derive(Debug, Clone, Copy, ValueEnum)]
enum ProfileArg {
    Low,
    Default,
}

impl From<ProfileArg> for RuntimeProfile {
    fn from(v: ProfileArg) -> Self {
        match v {
            ProfileArg::Low => RuntimeProfile::Low,
            ProfileArg::Default => RuntimeProfile::Default,
        }
    }
}

#[derive(Parser)]
#[command(
    name = "flagsmith-doctor",
    version,
    about = "Damru: Flagsmith local dev doctor & verifier"
)]
struct Cli {
    #[command(subcommand)]
    command: Option<Commands>,

    #[arg(long, global = true, help = "Plan without executing setup commands")]
    dry_run: bool,

    #[arg(
        long,
        global = true,
        help = "Describe what each step would do without doing it"
    )]
    explain: bool,

    #[arg(
        long,
        global = true,
        value_enum,
        help = "Override runtime profile (low|default)"
    )]
    profile: Option<ProfileArg>,

    #[arg(long, global = true, help = "Keep containers running if setup fails")]
    keep_running: bool,

    #[arg(
        long,
        global = true,
        help = "Auto-confirm .env creation from .env-local"
    )]
    yes: bool,
}

#[derive(Subcommand)]
enum Commands {
    /// Run prerequisite checks only (F1, F2)
    Check,
    /// Run full setup (F3 to F6)
    Setup,
    /// Run F6 only against a running stack
    Verify,
    /// Print the last run's report
    Report {
        #[arg(long)]
        json: bool,
    },
    /// Launch the interactive, animated Clay TUI for Damru & plugins
    Tui,
}

fn has_ts_verify(dir: &Path) -> bool {
    dir.join("package.json").exists() || dir.join("dist").join("cli.js").exists()
}

fn find_ts_verify_dir(repo_root: &Path) -> Option<PathBuf> {
    if let Ok(val) = std::env::var("FLAGSMITH_DOCTOR_TS_VERIFY") {
        let p = PathBuf::from(val);
        if has_ts_verify(&p) {
            return Some(p);
        }
    }

    let mut seeds = vec![repo_root.to_path_buf()];
    if let Ok(cwd) = std::env::current_dir() {
        seeds.push(cwd);
    }
    if let Ok(exe) = std::env::current_exe() {
        if let Some(parent) = exe.parent() {
            seeds.push(parent.to_path_buf());
            let share = parent.join("share").join("damru").join("ts-verify");
            if has_ts_verify(&share) {
                return Some(share);
            }
        }
    }

    for seed in seeds {
        let mut cur = Some(seed.as_path());
        for _ in 0..6 {
            let Some(dir) = cur else { break };
            for rel in ["ts-verify", "damru/ts-verify"] {
                let candidate = dir.join(rel);
                if has_ts_verify(&candidate) {
                    return Some(candidate);
                }
            }
            cur = dir.parent();
        }
    }

    for home_var in ["HOME", "USERPROFILE"] {
        if let Ok(home) = std::env::var(home_var) {
            let p = PathBuf::from(home).join(".damru").join("ts-verify");
            if has_ts_verify(&p) {
                return Some(p);
            }
        }
    }

    for sys_dir in [
        "/usr/local/share/damru/ts-verify",
        "/opt/homebrew/share/damru/ts-verify",
    ] {
        let p = PathBuf::from(sys_dir);
        if has_ts_verify(&p) {
            return Some(p);
        }
    }

    None
}

fn run_ts_verify(repo_root: &Path) -> bool {
    if let Some(verify_dir) = find_ts_verify_dir(repo_root) {
        let cli = verify_dir.join("dist").join("cli.js");
        if !cli.exists() {
            println!("Building TypeScript verifier...");
            let npm = if cfg!(windows) { "npm.cmd" } else { "npm" };
            let build_status = Command::new(npm)
                .arg("run")
                .arg("build")
                .current_dir(&verify_dir)
                .status();
            match build_status {
                Ok(s) if s.success() => {}
                _ => {
                    eprintln!(
                        "TypeScript verifier not built. Run 'npm --prefix {} run build'",
                        verify_dir.display()
                    );
                    return false;
                }
            }
        }

        let node = if cfg!(windows) { "node.exe" } else { "node" };
        return Command::new(node)
            .arg(cli)
            .status()
            .map(|s| s.success())
            .unwrap_or(false);
    }

    let bin = if cfg!(windows) {
        "flagsmith-verify.cmd"
    } else {
        "flagsmith-verify"
    };
    if let Ok(status) = Command::new(bin).status() {
        return status.success();
    }

    let npx = if cfg!(windows) {
        "npx.cmd"
    } else {
        "npx"
    };
    if let Ok(status) = Command::new(npx)
        .args(["--yes", "@ptejaskr/flagsmith-verify"])
        .status()
    {
        return status.success();
    }

    eprintln!(
        "TypeScript verifier (ts-verify) not found. Place ts-verify next to the binary, in ~/.damru/ts-verify, or set FLAGSMITH_DOCTOR_TS_VERIFY."
    );
    false
}

fn main() -> ExitCode {
    let cli = Cli::parse();
    let cwd = std::env::current_dir().unwrap_or_else(|_| PathBuf::from("."));

    if cli.explain {
        println!(
            "flagsmith-doctor steps:\n  \
             1. F1/F2: Detect OS, RAM, CPU, container runtime, and verify uv/Node/npm/Compose.\n  \
             2. F3: Inspect api/.env-local and frontend/.env without printing secrets.\n  \
             3. F4: Choose 'low' (<16 GB RAM) or 'default' (>=16 GB RAM) Compose profile.\n  \
             4. F5: Call make install-packages, npm install, make docker-up, docker-ready, django-migrate.\n  \
             5. F6: Create, evaluate, and delete a temporary doctor-tmp-* flag via Flagsmith API."
        );
        return ExitCode::from(0);
    }

    match cli.command {
        Some(Commands::Report { json }) => match load_last_status(&cwd) {
            Ok(st) => {
                if json {
                    if let Ok(raw) = serde_json::to_string_pretty(&st) {
                        println!("{raw}");
                    }
                } else {
                    println!(
                        "flagsmith-doctor status ({}) — overall: {} [profile: {}, runtime: {}]",
                        st.command, st.overall, st.machine.profile, st.machine.runtime
                    );
                    for c in &st.checks {
                        println!("  [{}] {}: {}", c.status.to_uppercase(), c.id, c.detail);
                    }
                }
                let code = match st.overall.as_str() {
                    "ready" => 0,
                    "ready_with_warnings" => 1,
                    _ => 2,
                };
                ExitCode::from(code)
            }
            Err(e) => {
                eprintln!("Error: {e}");
                ExitCode::from(2)
            }
        },
        Some(Commands::Verify) => {
            let ok = run_ts_verify(&cwd);
            ExitCode::from(if ok { 0 } else { 2 })
        }
        Some(Commands::Tui) => match flagsmith_doctor::tui::run_tui(cwd) {
            Ok(()) => ExitCode::from(0),
            Err(e) => {
                eprintln!("TUI error: {e}");
                ExitCode::from(2)
            }
        },
        Some(Commands::Check) | None => {
            let env = detect_environment();
            let plan = select_runtime_profile(&env, cli.profile.map(Into::into));
            let checks = run_all_checks(&cwd);
            let rep = DoctorReport {
                tool: "flagsmith-doctor".into(),
                command: "check".into(),
                environment: env,
                runtime_plan: plan,
                checks,
                steps: vec![],
                verification_passed: None,
            };
            print!("{}", rep.render_human());
            let _ = save_report(&cwd, &rep);
            ExitCode::from(rep.exit_code() as u8)
        }
        Some(Commands::Setup) => {
            if let Err(e) = ensure_flagsmith_checkout(&cwd) {
                eprintln!("Error: {e}");
                return ExitCode::from(2);
            }
            let env = detect_environment();
            let plan = select_runtime_profile(&env, cli.profile.map(Into::into));
            let checks = run_all_checks(&cwd);
            if checks.iter().any(|c| c.status == Status::Fail) {
                let rep = DoctorReport {
                    tool: "flagsmith-doctor".into(),
                    command: "setup".into(),
                    environment: env,
                    runtime_plan: plan,
                    checks,
                    steps: vec![],
                    verification_passed: None,
                };
                print!("{}", rep.render_human());
                let _ = save_report(&cwd, &rep);
                return ExitCode::from(2);
            }

            if let Err(e) = ensure_env_from_template(
                &cwd.join("api").join(".env-local"),
                &cwd.join("api").join(".env"),
                cli.dry_run,
                cli.yes,
            ) {
                eprintln!("Error: {e}");
                return ExitCode::from(2);
            }

            let steps = match run_setup_steps(&cwd, cli.dry_run, cli.keep_running) {
                Ok(s) => s,
                Err(e) => {
                    eprintln!("Setup failed: {e}");
                    return ExitCode::from(2);
                }
            };

            let verified = if cli.dry_run {
                None
            } else {
                Some(run_ts_verify(&cwd))
            };
            let rep = DoctorReport {
                tool: "flagsmith-doctor".into(),
                command: "check".into(),
                environment: env,
                runtime_plan: plan,
                checks,
                steps,
                verification_passed: verified,
            };
            print!("{}", rep.render_human());
            let _ = save_report(&cwd, &rep);
            ExitCode::from(rep.exit_code() as u8)
        }
    }
}
