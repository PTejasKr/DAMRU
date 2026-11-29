use std::fs;
use std::io::{self, Write};
use std::path::Path;

use crate::checks::inspect_env_keys;
use crate::error::DoctorError;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct EnvFileStatus {
    pub path: String,
    pub exists: bool,
    pub set_keys: Vec<String>,
    pub missing_keys: Vec<String>,
}

/// Inspect `.env` / `.env-local` without ever returning or logging secret values.
pub fn inspect_env_file(path: &Path) -> Result<EnvFileStatus, DoctorError> {
    if !path.exists() {
        return Ok(EnvFileStatus {
            path: path.display().to_string(),
            exists: false,
            set_keys: Vec::new(),
            missing_keys: Vec::new(),
        });
    }
    let content = fs::read_to_string(path).map_err(|source| DoctorError::Io {
        path: path.display().to_string(),
        source,
    })?;
    let keys = inspect_env_keys(&content);
    let mut set_keys = Vec::new();
    let mut missing_keys = Vec::new();
    for (k, has_val) in keys {
        if has_val {
            set_keys.push(k);
        } else {
            missing_keys.push(k);
        }
    }
    Ok(EnvFileStatus {
        path: path.display().to_string(),
        exists: true,
        set_keys,
        missing_keys,
    })
}

/// Create `target` from `template` only after explicit confirmation, never overwriting silently.
pub fn ensure_env_from_template(
    template: &Path,
    target: &Path,
    dry_run: bool,
    auto_yes: bool,
) -> Result<bool, DoctorError> {
    if target.exists() {
        return Ok(false);
    }
    if !template.exists() {
        return Ok(false);
    }
    if dry_run {
        return Ok(true);
    }

    if !auto_yes {
        print!(
            "Create {} from {}? [y/N]: ",
            target.display(),
            template.display()
        );
        io::stdout().flush().map_err(|source| DoctorError::Io {
            path: "stdout".into(),
            source,
        })?;
        let mut input = String::new();
        io::stdin()
            .read_line(&mut input)
            .map_err(|source| DoctorError::Io {
                path: "stdin".into(),
                source,
            })?;
        if !matches!(input.trim().to_lowercase().as_str(), "y" | "yes") {
            return Err(DoctorError::Aborted("Skipped creating .env file".into()));
        }
    }

    fs::copy(template, target).map_err(|source| DoctorError::Io {
        path: target.display().to_string(),
        source,
    })?;
    Ok(true)
}
