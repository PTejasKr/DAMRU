use std::fs;
use std::path::Path;
use std::process::Command;
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};

use crate::error::DoctorError;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StepTiming {
    pub step: String,
    pub status: String,
    pub duration_ms: u128,
}

#[derive(Debug, Clone, Default, Serialize, Deserialize)]
struct LockCache {
    uv_lock_len: Option<u64>,
    npm_lock_len: Option<u64>,
}

fn file_len(path: &Path) -> Option<u64> {
    fs::metadata(path).ok().map(|m| m.len())
}

fn run_step(
    label: &str,
    program: &str,
    args: &[&str],
    cwd: &Path,
    dry_run: bool,
) -> Result<StepTiming, DoctorError> {
    let start = Instant::now();
    if dry_run {
        println!(
            "[dry-run] (in {}) {} {}",
            cwd.display(),
            program,
            args.join(" ")
        );
        return Ok(StepTiming {
            step: label.into(),
            status: "planned".into(),
            duration_ms: 0,
        });
    }

    let output = Command::new(program)
        .args(args)
        .current_dir(cwd)
        .output()
        .map_err(|source| DoctorError::Io {
            path: program.into(),
            source,
        })?;

    let duration_ms = start.elapsed().as_millis();
    if !output.status.success() {
        return Err(DoctorError::CommandFailed {
            program: format!("{} {}", program, args.join(" ")),
            code: output.status.code(),
            stderr: String::from_utf8_lossy(&output.stderr).trim().to_string(),
        });
    }

    Ok(StepTiming {
        step: label.into(),
        status: "completed".into(),
        duration_ms,
    })
}

/// Execute F5 setup steps using existing Makefile targets and idempotent lockfile checks.
pub fn run_setup_steps(
    repo_root: &Path,
    dry_run: bool,
    keep_running: bool,
) -> Result<Vec<StepTiming>, DoctorError> {
    let api_dir = repo_root.join("api");
    let frontend_dir = repo_root.join("frontend");
    let state_dir = repo_root.join(".flagsmith-doctor");
    let cache_path = state_dir.join("cache.json");

    let prev_cache: LockCache = fs::read_to_string(&cache_path)
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default();

    let uv_len = file_len(&api_dir.join("uv.lock"));
    let npm_len = file_len(&frontend_dir.join("package-lock.json"));

    let mut timings = Vec::new();

    if uv_len.is_some() && uv_len == prev_cache.uv_lock_len && !dry_run {
        timings.push(StepTiming {
            step: "api: make install-packages".into(),
            status: "skipped (uv.lock unchanged)".into(),
            duration_ms: 0,
        });
    } else {
        timings.push(run_step(
            "api: make install-packages",
            "make",
            &["install-packages"],
            &api_dir,
            dry_run,
        )?);
    }

    if npm_len.is_some()
        && npm_len == prev_cache.npm_lock_len
        && frontend_dir.join("node_modules").exists()
        && !dry_run
    {
        timings.push(StepTiming {
            step: "frontend: npm install".into(),
            status: "skipped (package-lock.json unchanged)".into(),
            duration_ms: 0,
        });
    } else {
        timings.push(run_step(
            "frontend: npm install",
            "npm",
            &["install"],
            &frontend_dir,
            dry_run,
        )?);
    }

    if let Err(err) = run_step(
        "api: make docker-up",
        "make",
        &["docker-up"],
        &api_dir,
        dry_run,
    ) {
        if !keep_running && !dry_run {
            let _ = run_step(
                "cleanup: make docker-down",
                "make",
                &["docker-down"],
                &api_dir,
                false,
            );
        }
        return Err(err);
    }
    timings.push(StepTiming {
        step: "api: make docker-up".into(),
        status: if dry_run {
            "planned".into()
        } else {
            "completed".into()
        },
        duration_ms: Duration::from_millis(0).as_millis(),
    });

    timings.push(run_step(
        "api: make docker-ready",
        "make",
        &["docker-ready"],
        &api_dir,
        dry_run,
    )?);
    timings.push(run_step(
        "api: make django-migrate",
        "make",
        &["django-migrate"],
        &api_dir,
        dry_run,
    )?);

    if !dry_run {
        let _ = fs::create_dir_all(&state_dir);
        let next_cache = LockCache {
            uv_lock_len: uv_len,
            npm_lock_len: npm_len,
        };
        if let Ok(raw) = serde_json::to_string_pretty(&next_cache) {
            let _ = fs::write(cache_path, raw);
        }
    }

    Ok(timings)
}
