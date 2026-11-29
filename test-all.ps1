$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

function Invoke-TestSuite {
    param([string]$Label, [scriptblock]$Command)
    Write-Host "=== $Label ==="
    & $Command
    if ($LASTEXITCODE -ne 0) {
        throw "$Label failed with exit code $LASTEXITCODE"
    }
}

Invoke-TestSuite "1/5 plugin-1 unit tests" { node "$root\plugin-1\test.js" }
Invoke-TestSuite "2/5 plugin-1 security tests" { node "$root\plugin-1\security_test.js" }
Invoke-TestSuite "3/5 damru ts-verify tests" { node "$root\damru\ts-verify\test.js" }
Invoke-TestSuite "4/5 plugin-3 CLI tests" { python "$root\plugin-3\test_plugin3_cli.py" }
Invoke-TestSuite "5/5 plugin-3 VS Code extension tests" { node "$root\plugin-3\vscode-flagsmith-inline\test.js" }

Write-Host "ALL TEST SUITES PASSED" -ForegroundColor Green
