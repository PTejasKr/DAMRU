use serde::{Deserialize, Serialize};
use crate::checks::EnvironmentInfo;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "lowercase")]
pub enum RuntimeProfile {
    Low,
    Default,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RuntimePlan {
    pub profile: RuntimeProfile,
    pub compose_file: String,
    pub services: Vec<String>,
    pub expected_ram_gb: f64,
    pub reason: String,
}

/// Select the smoothest Compose file and resource profile from detected machine specs.
pub fn select_runtime_profile(
    env: &EnvironmentInfo,
    override_profile: Option<RuntimeProfile>,
) -> RuntimePlan {
    let profile = override_profile.unwrap_or(if env.memory_gb < 16.0 {
        RuntimeProfile::Low
    } else {
        RuntimeProfile::Default
    });

    match profile {
        RuntimeProfile::Low => RuntimePlan {
            profile,
            compose_file: "docker/api/docker-compose.local.yml".into(),
            services: vec!["postgres".into(), "flagsmith".into()],
            expected_ram_gb: 2.5,
            reason: format!(
                "Selected 'low' profile ({:.1} GB RAM detected; omitting optional ClickHouse to keep footprint ~2.5 GB).",
                env.memory_gb
            ),
        },
        RuntimeProfile::Default => RuntimePlan {
            profile,
            compose_file: "docker-compose.yml".into(),
            services: vec!["postgres".into(), "flagsmith".into(), "task-processor".into()],
            expected_ram_gb: 4.5,
            reason: format!(
                "Selected 'default' profile ({:.1} GB RAM detected; full local stack ~4.5 GB).",
                env.memory_gb
            ),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn mock_env(memory_gb: f64) -> EnvironmentInfo {
        EnvironmentInfo {
            os: "linux".into(),
            distro: "Ubuntu 24.04".into(),
            arch: "x86_64".into(),
            is_wsl: false,
            memory_gb,
            cpu_cores: 8,
            container_runtime: "docker".into(),
            runtime_running: true,
            shell: "bash".into(),
            make_installed: true,
        }
    }

    #[test]
    fn selects_low_profile_under_16gb() {
        let plan = select_runtime_profile(&mock_env(8.0), None);
        assert_eq!(plan.profile, RuntimeProfile::Low);
        assert_eq!(plan.compose_file, "docker/api/docker-compose.local.yml");
    }

    #[test]
    fn allows_explicit_override() {
        let plan = select_runtime_profile(&mock_env(32.0), Some(RuntimeProfile::Low));
        assert_eq!(plan.profile, RuntimeProfile::Low);
    }
}
