use crate::error::DoctorError;

/// SP-01: Redact secret values, tokens, and credential assignments from any output or log.
pub fn redact_secrets(input: &str, known_secrets: &[&str]) -> String {
    let mut out = input.to_string();
    for secret in known_secrets {
        let trimmed = secret.trim();
        if !trimmed.is_empty() {
            out = out.replace(trimmed, "[REDACTED]");
        }
    }

    let mut redacted_lines = Vec::new();
    for line in out.lines() {
        let lower = line.to_ascii_lowercase();
        if (lower.contains("token=")
            || lower.contains("password=")
            || lower.contains("secret=")
            || lower.contains("api_key="))
            && line.contains('=')
        {
            if let Some((lhs, _)) = line.split_once('=') {
                redacted_lines.push(format!("{lhs}=[REDACTED]"));
                continue;
            }
        }
        redacted_lines.push(line.to_string());
    }

    let mut joined = redacted_lines.join("\n");
    if input.ends_with('\n') {
        joined.push('\n');
    }
    joined
}

/// SP-02: Refuse any non-local Flagsmith base URL unless `--allow-remote` is explicitly set.
pub fn validate_local_base_url(url: &str, allow_remote: bool) -> Result<(), DoctorError> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("http://") || trimmed.starts_with("https://")) {
        return Err(DoctorError::VerificationFailed(
            "Base URL must start with http:// or https://".into(),
        ));
    }
    if allow_remote {
        return Ok(());
    }
    let after_scheme = trimmed
        .split_once("://")
        .map(|(_, rest)| rest)
        .unwrap_or("");
    let host_port = after_scheme.split('/').next().unwrap_or("");
    let host = if host_port.starts_with('[') {
        host_port
            .split(']')
            .next()
            .unwrap_or("")
            .trim_start_matches('[')
    } else {
        host_port.split(':').next().unwrap_or("")
    };

    if matches!(host, "localhost" | "127.0.0.1" | "::1") {
        Ok(())
    } else {
        Err(DoctorError::VerificationFailed(format!(
            "Refusing non-local URL '{trimmed}' without --allow-remote (SP-02)"
        )))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn sp01_redacts_known_tokens_and_env_assignments() {
        let token = "tok_live_abc123xyz";
        let raw = format!("Using token {token}\nFLAGSMITH_API_TOKEN={token}\n");
        let clean = redact_secrets(&raw, &[token]);
        assert!(!clean.contains(token));
        assert!(clean.contains("[REDACTED]"));
    }

    #[test]
    fn sp02_rejects_non_local_urls_unless_overridden() {
        assert!(validate_local_base_url("http://localhost:8000/api/v1", false).is_ok());
        assert!(validate_local_base_url("http://127.0.0.1:8000/api/v1", false).is_ok());
        assert!(validate_local_base_url("https://api.flagsmith.com/api/v1", false).is_err());
        assert!(validate_local_base_url("https://api.flagsmith.com/api/v1", true).is_ok());
    }
}
