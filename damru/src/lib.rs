pub mod checks;
pub mod envfile;
pub mod error;
pub mod orchestrator;
pub mod report;
pub mod runtime;
pub mod security;
pub mod tui;

use std::fs;
use std::path::Path;
use std::process::Command;

use rayon::prelude::*;
use sysinfo::System;

use crate::checks::{
    check_node_version, check_npm_version, check_uv_version, parse_precommit_uv_version,
    parse_pyproject_uv_min, CheckResult, EnvironmentInfo, Status,
};
use crate::error::DoctorError;

/// Verify the current directory is a Flagsmith repository checkout.
pub fn ensure_flagsmith_checkout(root: &Path) -> Result<(), DoctorError> {
    let pyproject = root.join("api").join("pyproject.toml");
    let docusaurus = root.join("docs").join("docusaurus.config.ts");
    if pyproject.exists() && docusaurus.exists() {
        Ok(())
    } else {
        Err(DoctorError::NotFlagsmithRepo)
    }
}

fn run_capture(program: &str, args: &[&str]) -> Option<String> {
    let out = Command::new(program).args(args).output().ok()?;
    if out.status.success() {
        let s = String::from_utf8_lossy(&out.stdout).trim().to_string();
        if s.is_empty() {
            Some(String::from_utf8_lossy(&out.stderr).trim().to_string())
        } else {
            Some(s)
        }
    } else {
        None
    }
}

pub fn detect_environment() -> EnvironmentInfo {
    let mut sys = System::new_all();
    sys.refresh_memory();
    let memory_gb = (sys.total_memory() as f64) / (1024.0 * 1024.0 * 1024.0);
    let cpu_cores = sys.cpus().len().max(1);

    let os = std::env::consts::OS.to_string();
    let arch = std::env::consts::ARCH.to_string();
    let is_wsl = fs::read_to_string("/proc/version")
        .map(|v| v.to_lowercase().contains("microsoft"))
        .unwrap_or(false);

    let (container_runtime, runtime_running) =
        if run_capture("docker", &["info", "--format", "{{.ServerVersion}}"]).is_some() {
            ("docker".into(), true)
        } else if run_capture("podman", &["info"]).is_some() {
            ("podman".into(), true)
        } else if run_capture("docker", &["--version"]).is_some() {
            ("docker".into(), false)
        } else {
            ("none".into(), false)
        };

    let shell = std::env::var("SHELL")
        .or_else(|_| std::env::var("ComSpec"))
        .unwrap_or_else(|_| "unknown".into());
    let make_installed = run_capture("make", &["--version"]).is_some();

    EnvironmentInfo {
        os: os.clone(),
        distro: if is_wsl { "WSL".into() } else { os },
        arch,
        is_wsl,
        memory_gb,
        cpu_cores,
        container_runtime,
        runtime_running,
        shell,
        make_installed,
    }
}

pub fn run_all_checks(repo_root: &Path) -> Vec<CheckResult> {
    let nvmrc = fs::read_to_string(repo_root.join(".nvmrc")).ok();
    let pyproject = fs::read_to_string(repo_root.join("api").join("pyproject.toml")).ok();
    let precommit = fs::read_to_string(repo_root.join(".pre-commit-config.yaml")).ok();

    let uv_min = pyproject
        .as_deref()
        .and_then(parse_pyproject_uv_min)
        .unwrap_or_else(|| "0.13.7".into());
    let uv_pinned = precommit.as_deref().and_then(parse_precommit_uv_version);

    let jobs: Vec<Box<dyn Fn() -> CheckResult + Send + Sync>> = vec![
        Box::new(move || {
            let uv_out = run_capture("uv", &["--version"]);
            check_uv_version(uv_out.as_deref(), uv_pinned.as_deref(), Some(&uv_min))
        }),
        Box::new(move || {
            let node_out = run_capture("node", &["--version"]);
            check_node_version(node_out.as_deref(), nvmrc.as_deref())
        }),
        Box::new(|| {
            let npm_out = run_capture("npm", &["--version"]);
            check_npm_version(npm_out.as_deref())
        }),
        Box::new(|| {
            let compose = run_capture("docker", &["compose", "version"]);
            match compose {
                Some(v) => CheckResult {
                    id: "docker-compose-v2".into(),
                    description: "Docker Compose v2 available".into(),
                    status: Status::Pass,
                    detail: v,
                    fix: None,
                },
                None => CheckResult {
                    id: "docker-compose-v2".into(),
                    description: "Docker Compose v2 available".into(),
                    status: Status::Fail,
                    detail: "docker compose v2 not found".into(),
                    fix: Some("Install Docker Desktop or docker-compose-plugin".into()),
                },
            }
        }),
    ];

    jobs.par_iter().map(|job| job()).collect()
}
