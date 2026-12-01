# Runs every test suite in the DAMRU repository.
# Launch with test-all.bat (double-click), or from PowerShell:
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\test-all.ps1
#   powershell -NoProfile -ExecutionPolicy Bypass -File .\test-all.ps1 -Live
param([switch]$Live)
$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path
$script:failures = @()

function Find-Python {
    foreach ($candidate in @("python", "py", "python3")) {
        if (Get-Command $candidate -ErrorAction SilentlyContinue) { return $candidate }
    }
    throw "Python 3 was not found on PATH. Install it from python.org and tick 'Add to PATH'."
}

function Require-Tool([string]$name) {
    if (-not (Get-Command $name -ErrorAction SilentlyContinue)) {
        throw "$name was not found on PATH. Install it and try again."
    }
}

function Invoke-Step {
    param([string]$Label, [string]$Dir, [scriptblock]$Command)
    if ($Live) {
    Invoke-Step "Live self-hosted Flagsmith E2E (ts-verify + plugin-3 + plugin-1)" "." { node scripts/verify-live-flagsmith.mjs }
}

Write-Host ""
    Write-Host "=== $Label ===" -ForegroundColor Cyan
    Push-Location (Join-Path $root $Dir)
    try {
        & $Command
        if ($LASTEXITCODE -ne 0) {
            $script:failures += $Label
            Write-Host "FAILED: $Label (exit $LASTEXITCODE)" -ForegroundColor Red
        } else {
            Write-Host "PASSED: $Label" -ForegroundColor Green
        }
    } catch {
        $script:failures += $Label
        Write-Host "FAILED: $Label - $($_.Exception.Message)" -ForegroundColor Red
    } finally {
        Pop-Location
    }
}

Require-Tool "node"
Require-Tool "npm"
$python = Find-Python

Invoke-Step "plugin-1 tests (experiment server)" "plugin-1" { npm test }

Invoke-Step "damru TypeScript verifier: install" "damru\ts-verify" { npm ci }
Invoke-Step "damru TypeScript verifier: build" "damru\ts-verify" { npm run build }
Invoke-Step "damru TypeScript verifier: tests" "damru\ts-verify" { npm test }

Invoke-Step "plugin-3 Python tests (dashboard)" "plugin-3" { & $python -m unittest discover -s . -p "test_*.py" }

Invoke-Step "plugin-3 VS Code extension tests" "plugin-3\vscode-flagsmith-inline" { node --test test.js }

if (Get-Command cargo -ErrorAction SilentlyContinue) {
    Invoke-Step "damru Rust: format check" "damru" { cargo fmt --all -- --check }
    Invoke-Step "damru Rust: clippy" "damru" { cargo clippy --all-targets -- -D warnings }
    Invoke-Step "damru Rust: tests" "damru" { cargo test --all }
} else {
    if ($Live) {
    Invoke-Step "Live self-hosted Flagsmith E2E (ts-verify + plugin-3 + plugin-1)" "." { node scripts/verify-live-flagsmith.mjs }
}

Write-Host ""
    Write-Host "SKIPPED: damru Rust tests (cargo not installed). Install from https://rustup.rs" -ForegroundColor Yellow
    $script:failures += "damru Rust tests (cargo missing)"
}

if ($Live) {
    Invoke-Step "Live self-hosted Flagsmith E2E (ts-verify + plugin-3 + plugin-1)" "." { node scripts/verify-live-flagsmith.mjs }
}

Write-Host ""
if ($script:failures.Count -eq 0) {
    Write-Host "ALL TEST SUITES PASSED" -ForegroundColor Green
    exit 0
} else {
    Write-Host "FAILED SUITES:" -ForegroundColor Red
    $script:failures | ForEach-Object { Write-Host " - $_" -ForegroundColor Red }
    exit 1
}
