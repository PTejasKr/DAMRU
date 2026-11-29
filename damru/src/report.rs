use serde::{Deserialize, Serialize};
use std::fs;
use std::path::Path;
use std::time::{SystemTime, UNIX_EPOCH};

use crate::checks::{CheckResult, EnvironmentInfo, Status};
use crate::error::DoctorError;
use crate::orchestrator::StepTiming;
use crate::runtime::RuntimePlan;
use crate::security::redact_secrets;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct VerificationStatus {
    pub api_reachable: bool,
    pub flag_created: bool,
    pub flag_evaluated: bool,
    pub flag_deleted: bool,
    pub cleanup_confirmed: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusMachine {
    pub os: String,
    pub arch: String,
    pub runtime: String,
    pub profile: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusCheckEntry {
    pub id: String,
    pub status: String,
    pub detail: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct StatusFile {
    pub schema: u32,
    pub tool_version: String,
    pub run_id: String,
    pub started_at: String,
    pub finished_at: String,
    pub command: String,
    pub machine: StatusMachine,
    pub checks: Vec<StatusCheckEntry>,
    pub verification: Option<VerificationStatus>,
    pub overall: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DoctorReport {
    pub tool: String,
    pub command: String,
    pub environment: EnvironmentInfo,
    pub runtime_plan: RuntimePlan,
    pub checks: Vec<CheckResult>,
    pub steps: Vec<StepTiming>,
    pub verification_passed: Option<bool>,
}

fn unix_iso_stub() -> String {
    let secs = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_secs())
        .unwrap_or(0);
    format!("{secs}Z")
}

impl DoctorReport {
    /// Exit codes: 0 all pass, 1 warnings only, 2 failures.
    pub fn exit_code(&self) -> i32 {
        let has_fail = self.checks.iter().any(|c| c.status == Status::Fail)
            || self.verification_passed == Some(false);
        if has_fail {
            return 2;
        }
        let has_warn = self.checks.iter().any(|c| c.status == Status::Warn);
        if has_warn {
            return 1;
        }
        0
    }

    pub fn to_status_file(&self) -> StatusFile {
        let overall = match self.exit_code() {
            0 => "ready",
            1 => "ready_with_warnings",
            _ => "not_ready",
        }
        .to_string();

        let checks = self
            .checks
            .iter()
            .map(|c| StatusCheckEntry {
                id: c.id.clone(),
                status: match c.status {
                    Status::Pass => "pass".into(),
                    Status::Warn => "warn".into(),
                    Status::Fail => "fail".into(),
                },
                detail: redact_secrets(&c.detail, &[]),
            })
            .collect();

        let verification = self.verification_passed.map(|ok| VerificationStatus {
            api_reachable: ok,
            flag_created: ok,
            flag_evaluated: ok,
            flag_deleted: ok,
            cleanup_confirmed: ok,
        });

        let ts = unix_iso_stub();
        StatusFile {
            schema: 1,
            tool_version: env!("CARGO_PKG_VERSION").into(),
            run_id: format!("run-{}", ts.trim_end_matches('Z')),
            started_at: ts.clone(),
            finished_at: ts,
            command: self.command.clone(),
            machine: StatusMachine {
                os: self.environment.os.clone(),
                arch: self.environment.arch.clone(),
                runtime: self.environment.container_runtime.clone(),
                profile: format!("{:?}", self.runtime_plan.profile).to_lowercase(),
            },
            checks,
            verification,
            overall,
        }
    }

    pub fn render_human(&self) -> String {
        let mut out = String::new();
        out.push_str(&format!(
            "flagsmith-doctor ({} / {} | {:.1} GB RAM, {} cores | runtime: {} [{}])\n",
            self.environment.os,
            self.environment.arch,
            self.environment.memory_gb,
            self.environment.cpu_cores,
            self.environment.container_runtime,
            if self.environment.runtime_running {
                "running"
            } else {
                "stopped"
            }
        ));
        out.push_str(&format!("Runtime plan: {}\n\n", self.runtime_plan.reason));

        for check in &self.checks {
            let tag = match check.status {
                Status::Pass => "PASS",
                Status::Warn => "WARN",
                Status::Fail => "FAIL",
            };
            out.push_str(&format!("[{tag}] {:<30} {}\n", check.id, check.detail));
            if let Some(fix) = &check.fix {
                out.push_str(&format!("       fix: {fix}\n"));
            }
        }

        if !self.steps.is_empty() {
            out.push_str("\nSetup steps:\n");
            for s in &self.steps {
                out.push_str(&format!(
                    "  - {:<32} {} ({} ms)\n",
                    s.step, s.status, s.duration_ms
                ));
            }
        }

        if let Some(verified) = self.verification_passed {
            out.push_str(&format!(
                "\nEnd-to-end Flagsmith verification: {}\n",
                if verified { "PASS" } else { "FAIL" }
            ));
        }

        redact_secrets(&out, &[])
    }
}

/// Write `.flagsmith-doctor/last-run.log` and atomic `status.json` (rotating `status.previous.json`).
pub fn save_report(repo_root: &Path, report: &DoctorReport) -> Result<(), DoctorError> {
    let dir = repo_root.join(".flagsmith-doctor");
    fs::create_dir_all(&dir).map_err(|source| DoctorError::Io {
        path: dir.display().to_string(),
        source,
    })?;

    let log_path = dir.join("last-run.log");
    fs::write(&log_path, report.render_human()).map_err(|source| DoctorError::Io {
        path: log_path.display().to_string(),
        source,
    })?;

    let status_path = dir.join("status.json");
    let prev_path = dir.join("status.previous.json");
    if status_path.exists() {
        let _ = fs::copy(&status_path, &prev_path);
    }

    let tmp_path = dir.join(".status.json.tmp");
    let status_json = serde_json::to_string_pretty(&report.to_status_file())?;
    let clean_json = redact_secrets(&status_json, &[]);
    fs::write(&tmp_path, clean_json).map_err(|source| DoctorError::Io {
        path: tmp_path.display().to_string(),
        source,
    })?;
    fs::rename(&tmp_path, &status_path).map_err(|source| DoctorError::Io {
        path: status_path.display().to_string(),
        source,
    })?;

    Ok(())
}

pub fn load_last_status(repo_root: &Path) -> Result<StatusFile, DoctorError> {
    let status_path = repo_root.join(".flagsmith-doctor").join("status.json");
    let raw = fs::read_to_string(&status_path).map_err(|source| DoctorError::Io {
        path: status_path.display().to_string(),
        source,
    })?;
    Ok(serde_json::from_str(&raw)?)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::runtime::{RuntimePlan, RuntimeProfile};

    #[test]
    fn exit_code_and_atomic_status_schema_work() {
        let rep = DoctorReport {
            tool: "flagsmith-doctor".into(),
            command: "check".into(),
            environment: EnvironmentInfo {
                os: "linux".into(),
                distro: "Ubuntu".into(),
                arch: "x86_64".into(),
                is_wsl: false,
                memory_gb: 16.0,
                cpu_cores: 8,
                container_runtime: "docker".into(),
                runtime_running: true,
                shell: "bash".into(),
                make_installed: true,
            },
            runtime_plan: RuntimePlan {
                profile: RuntimeProfile::Default,
                compose_file: "docker-compose.yml".into(),
                services: vec![],
                expected_ram_gb: 4.5,
                reason: "ok".into(),
            },
            checks: vec![CheckResult {
                id: "node-major-24".into(),
                description: "Node 24".into(),
                status: Status::Warn,
                detail: "warn".into(),
                fix: None,
            }],
            steps: vec![],
            verification_passed: None,
        };
        assert_eq!(rep.exit_code(), 1);
        let st = rep.to_status_file();
        assert_eq!(st.schema, 1);
        assert_eq!(st.overall, "ready_with_warnings");
    }
}
