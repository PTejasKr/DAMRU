use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use std::fs;
use std::path::Path;

use crate::error::DoctorError;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Status {
    Pass,
    Warn,
    Fail,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum Severity {
    Fail,
    Warn,
    Info,
}

#[derive(Debug, Clone, Deserialize)]
pub struct CheckDefinition {
    #[serde(default = "default_check_version")]
    pub version: u32,
    pub id: String,
    pub description: String,
    pub command: String,
    #[serde(default)]
    pub args: Vec<String>,
    pub expected_pattern: Option<String>,
    pub fix: String,
    pub severity: Severity,
}

fn default_check_version() -> u32 {
    1
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CheckResult {
    pub id: String,
    pub description: String,
    pub status: Status,
    pub detail: String,
    pub fix: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct EnvironmentInfo {
    pub os: String,
    pub distro: String,
    pub arch: String,
    pub is_wsl: bool,
    pub memory_gb: f64,
    pub cpu_cores: usize,
    pub container_runtime: String,
    pub runtime_running: bool,
    pub shell: String,
    pub make_installed: bool,
}

/// Load data-driven check definitions from `checks/*.toml`.
pub fn load_check_definitions(checks_dir: &Path) -> Result<Vec<CheckDefinition>, DoctorError> {
    if !checks_dir.exists() {
        return Ok(Vec::new());
    }
    let mut defs = Vec::new();
    let entries = fs::read_dir(checks_dir).map_err(|source| DoctorError::Io {
        path: checks_dir.display().to_string(),
        source,
    })?;
    for entry in entries {
        let entry = entry.map_err(|source| DoctorError::Io {
            path: checks_dir.display().to_string(),
            source,
        })?;
        let path = entry.path();
        if path.extension().and_then(|s| s.to_str()) == Some("toml") {
            let raw = fs::read_to_string(&path).map_err(|source| DoctorError::Io {
                path: path.display().to_string(),
                source,
            })?;
            let def: CheckDefinition =
                toml::from_str(&raw).map_err(|source| DoctorError::TomlParse {
                    path: path.display().to_string(),
                    source,
                })?;
            if def.version != 1 {
                return Err(DoctorError::VerificationFailed(format!(
                    "Unsupported check schema version {} in {}",
                    def.version,
                    path.display()
                )));
            }
            if def.command.contains(' ') || def.command.contains(';') || def.command.contains('|') {
                return Err(DoctorError::VerificationFailed(format!(
                    "Check '{}' command must be an executable name, not a shell string (SP-03)",
                    def.id
                )));
            }
            defs.push(def);
        }
    }
    defs.sort_by(|a, b| a.id.cmp(&b.id));
    Ok(defs)
}

/// Parse a semver-like `MAJOR.MINOR.PATCH` prefix from tool output.
pub fn parse_semver(raw: &str) -> Option<(u64, u64, u64)> {
    let token = raw.split_whitespace().find(|part| {
        part.trim_start_matches('v')
            .chars()
            .next()
            .is_some_and(|c| c.is_ascii_digit())
    })?;
    let cleaned = token
        .trim_start_matches('v')
        .trim_end_matches(|c: char| !c.is_ascii_digit());
    let mut nums = cleaned.split('.').map(|n| n.parse::<u64>().ok());
    let major = nums.next()??;
    let minor = nums.next().unwrap_or(Some(0))?;
    let patch = nums.next().unwrap_or(Some(0))?;
    Some((major, minor, patch))
}

/// Extract `required-version = ">=X.Y.Z"` from `api/pyproject.toml`.
pub fn parse_pyproject_uv_min(pyproject: &str) -> Option<String> {
    for line in pyproject.lines() {
        let trimmed = line.trim();
        if trimmed.starts_with("required-version") {
            if let Some((_, rhs)) = trimmed.split_once('=') {
                let cleaned = rhs.trim().trim_matches('"').trim_matches('\'');
                let ver = cleaned.trim_start_matches(|c: char| !c.is_ascii_digit());
                if !ver.is_empty() {
                    return Some(ver.to_string());
                }
            }
        }
    }
    None
}

/// Extract pinned `uv` rev from `.pre-commit-config.yaml` (e.g. `astral-sh/uv-pre-commit` rev).
pub fn parse_precommit_uv_version(precommit: &str) -> Option<String> {
    let mut in_uv_repo = false;
    for line in precommit.lines() {
        let trimmed = line.trim();
        if trimmed.contains("uv-pre-commit") {
            in_uv_repo = true;
            continue;
        }
        if in_uv_repo && trimmed.starts_with("rev:") {
            let rev = trimmed
                .trim_start_matches("rev:")
                .trim()
                .trim_matches('"')
                .trim_matches('\'')
                .trim_start_matches('v');
            if !rev.is_empty() {
                return Some(rev.to_string());
            }
        }
        if in_uv_repo && trimmed.starts_with("- repo:") {
            in_uv_repo = false;
        }
    }
    None
}

/// Pure evaluation function for `uv` version vs `.pre-commit-config.yaml` and `api/pyproject.toml`.
pub fn check_uv_version(
    installed: Option<&str>,
    precommit_pinned: Option<&str>,
    min_required: Option<&str>,
) -> CheckResult {
    let Some(raw) = installed else {
        return CheckResult {
            id: "uv-installed".into(),
            description: "uv package manager installed".into(),
            status: Status::Fail,
            detail: "uv not found on PATH".into(),
            fix: Some("Install uv: curl -LsSf https://astral.sh/uv/install.sh | sh".into()),
        };
    };

    let Some(actual) = parse_semver(raw) else {
        return CheckResult {
            id: "uv-version-matches-precommit".into(),
            description: "uv version matches .pre-commit-config.yaml".into(),
            status: Status::Fail,
            detail: format!("Could not parse uv version from '{raw}'"),
            fix: Some("Reinstall uv matching .pre-commit-config.yaml".into()),
        };
    };

    if let Some(min_str) = min_required.and_then(parse_semver) {
        if actual < min_str {
            return CheckResult {
                id: "uv-min-version".into(),
                description: "uv meets minimum version in api/pyproject.toml".into(),
                status: Status::Fail,
                detail: format!(
                    "Found {}.{}.{}, require >= {}.{}.{}",
                    actual.0, actual.1, actual.2, min_str.0, min_str.1, min_str.2
                ),
                fix: Some("Run: uv self update".into()),
            };
        }
    }

    if let Some(pinned) = precommit_pinned.and_then(parse_semver) {
        if actual != pinned {
            return CheckResult {
                id: "uv-version-matches-precommit".into(),
                description: "uv matches the version pinned in .pre-commit-config.yaml".into(),
                status: Status::Fail,
                detail: format!(
                    "Found {}.{}.{}, expected {}.{}.{}",
                    actual.0, actual.1, actual.2, pinned.0, pinned.1, pinned.2
                ),
                fix: Some(format!(
                    "Install uv {}.{}.{} (e.g. pipx install uv=={}.{}.{})",
                    pinned.0, pinned.1, pinned.2, pinned.0, pinned.1, pinned.2
                )),
            };
        }
    }

    CheckResult {
        id: "uv-version-matches-precommit".into(),
        description: "uv matches .pre-commit-config.yaml and api/pyproject.toml".into(),
        status: Status::Pass,
        detail: format!("uv {}.{}.{}", actual.0, actual.1, actual.2),
        fix: None,
    }
}

/// Pure evaluation function for Node.js major version against `.nvmrc` (Node 24.x).
pub fn check_node_version(installed: Option<&str>, nvmrc: Option<&str>) -> CheckResult {
    let expected_major = nvmrc.and_then(parse_semver).map(|v| v.0).unwrap_or(24);
    let Some(raw) = installed else {
        return CheckResult {
            id: "node-major-24".into(),
            description: format!("Node.js {expected_major}.x installed"),
            status: Status::Fail,
            detail: "node not found on PATH".into(),
            fix: Some(format!(
                "Run `nvm use` or install Node {expected_major}.x from https://nodejs.org/"
            )),
        };
    };

    match parse_semver(raw) {
        Some((major, minor, patch)) if major == expected_major => CheckResult {
            id: "node-major-24".into(),
            description: format!("Node.js {expected_major}.x installed"),
            status: Status::Pass,
            detail: format!("v{major}.{minor}.{patch}"),
            fix: None,
        },
        Some((major, minor, patch)) => CheckResult {
            id: "node-major-24".into(),
            description: format!("Node.js {expected_major}.x installed"),
            status: Status::Warn,
            detail: format!("Found v{major}.{minor}.{patch}, .nvmrc specifies {expected_major}.x"),
            fix: Some(format!(
                "Run `nvm install {expected_major} && nvm use {expected_major}`"
            )),
        },
        None => CheckResult {
            id: "node-major-24".into(),
            description: format!("Node.js {expected_major}.x installed"),
            status: Status::Fail,
            detail: format!("Could not parse node version '{raw}'"),
            fix: Some(format!("Install Node {expected_major}.x")),
        },
    }
}

/// Pure evaluation function for npm >= 11.10.0.
pub fn check_npm_version(installed: Option<&str>) -> CheckResult {
    let Some(raw) = installed else {
        return CheckResult {
            id: "npm-min-11-10".into(),
            description: "npm >= 11.10.0 installed".into(),
            status: Status::Fail,
            detail: "npm not found on PATH".into(),
            fix: Some("Install npm 11.10+: npm install -g npm@latest".into()),
        };
    };

    match parse_semver(raw) {
        Some(v) if v >= (11, 10, 0) => CheckResult {
            id: "npm-min-11-10".into(),
            description: "npm >= 11.10.0 installed".into(),
            status: Status::Pass,
            detail: format!("{}.{}.{}", v.0, v.1, v.2),
            fix: None,
        },
        Some(v) => CheckResult {
            id: "npm-min-11-10".into(),
            description: "npm >= 11.10.0 installed".into(),
            status: Status::Fail,
            detail: format!("Found {}.{}.{}, require >= 11.10.0", v.0, v.1, v.2),
            fix: Some("Upgrade npm: npm install -g npm@^11.10.0".into()),
        },
        None => CheckResult {
            id: "npm-min-11-10".into(),
            description: "npm >= 11.10.0 installed".into(),
            status: Status::Fail,
            detail: format!("Could not parse npm version '{raw}'"),
            fix: Some("Upgrade npm: npm install -g npm@latest".into()),
        },
    }
}

/// Pure helper to redact secret values when reporting `.env` key presence.
pub fn inspect_env_keys(content: &str) -> BTreeMap<String, bool> {
    let mut map = BTreeMap::new();
    for line in content.lines() {
        let trimmed = line.trim();
        if trimmed.is_empty() || trimmed.starts_with('#') {
            continue;
        }
        if let Some((key, val)) = trimmed.split_once('=') {
            let k = key.trim().to_string();
            let has_val = !val.trim().is_empty();
            map.insert(k, has_val);
        }
    }
    map
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn uv_mismatch_reports_fail_with_fix() {
        let res = check_uv_version(Some("uv 0.5.1"), Some("0.5.4"), Some("0.1.0"));
        assert_eq!(res.status, Status::Fail);
        assert!(res.fix.is_some());
    }

    #[test]
    fn uv_exact_match_passes() {
        let res = check_uv_version(Some("uv 0.5.4"), Some("0.5.4"), Some("0.5.0"));
        assert_eq!(res.status, Status::Pass);
    }

    #[test]
    fn node_and_npm_checks_handle_missing_and_valid() {
        assert_eq!(check_node_version(None, Some("24")).status, Status::Fail);
        assert_eq!(
            check_node_version(Some("v24.1.0"), Some("24")).status,
            Status::Pass
        );
        assert_eq!(check_npm_version(Some("11.10.1")).status, Status::Pass);
        assert_eq!(check_npm_version(Some("10.9.0")).status, Status::Fail);
    }

    #[test]
    fn env_key_inspection_never_exposes_values() {
        let keys = inspect_env_keys("SECRET_KEY=supersecret\nEMPTY_KEY=\n# COMMENT=1\n");
        assert_eq!(keys.get("SECRET_KEY"), Some(&true));
        assert_eq!(keys.get("EMPTY_KEY"), Some(&false));
        assert!(!keys.contains_key("# COMMENT"));
    }

    #[test]
    fn parses_pyproject_and_precommit_uv_versions() {
        let py = "[tool.uv]\nrequired-version = \">=0.13.7\"\n";
        assert_eq!(parse_pyproject_uv_min(py).as_deref(), Some("0.13.7"));

        let pc = "repos:\n  - repo: https://github.com/astral-sh/uv-pre-commit\n    rev: 0.5.11\n";
        assert_eq!(parse_precommit_uv_version(pc).as_deref(), Some("0.5.11"));
    }
}
