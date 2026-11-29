use thiserror::Error;

/// Typed error enum for all flagsmith-doctor operations.
#[derive(Debug, Error)]
pub enum DoctorError {
    #[error("Not inside a Flagsmith repository checkout (expected api/pyproject.toml and docs/docusaurus.config.ts)")]
    NotFlagsmithRepo,

    #[error("I/O error at {path}: {source}")]
    Io {
        path: String,
        #[source]
        source: std::io::Error,
    },

    #[error("TOML parse error in {path}: {source}")]
    TomlParse {
        path: String,
        #[source]
        source: toml::de::Error,
    },

    #[error("JSON serialisation error: {0}")]
    Json(#[from] serde_json::Error),

    #[error("Command '{program}' failed with exit code {code:?}: {stderr}")]
    CommandFailed {
        program: String,
        code: Option<i32>,
        stderr: String,
    },

    #[error("Container runtime unavailable: {0}")]
    RuntimeUnavailable(String),

    #[error("End-to-end verification failed: {0}")]
    VerificationFailed(String),

    #[error("User aborted: {0}")]
    Aborted(String),
}
