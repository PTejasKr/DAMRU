$ErrorActionPreference = "Stop"
$root = Split-Path -Parent $MyInvocation.MyCommand.Path

Write-Host "=== 1/5 plugin-1 unit tests ==="
node "$root\plugin-1\test.js"

Write-Host "=== 2/5 plugin-1 security tests ==="
node "$root\plugin-1\security_test.js"

Write-Host "=== 3/5 damru ts-verify tests ==="
node "$root\damru\ts-verify\test.js"

Write-Host "=== 4/5 plugin-3 CLI tests ==="
python "$root\plugin-3\test_plugin3_cli.py"

Write-Host "=== 5/5 plugin-3 VS Code extension tests ==="
node "$root\plugin-3\vscode-flagsmith-inline\test.js"

Write-Host "ALL TEST SUITES PASSED" -ForegroundColor Green
