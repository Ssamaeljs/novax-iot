# Regression for Windows PowerShell 5.1 and PowerShell 7; never calls Docker.
$ErrorActionPreference = 'Stop'
$source = Join-Path $PSScriptRoot 'verify-acceptance.ps1'
$tokens = $null
$parseErrors = $null
$ast = [System.Management.Automation.Language.Parser]::ParseFile($source, [ref]$tokens, [ref]$parseErrors)
if ($parseErrors.Count) { throw 'Invalid acceptance script syntax' }
$functionAst = $ast.Find({ param($node) $node -is [System.Management.Automation.Language.FunctionDefinitionAst] -and $node.Name -eq 'Invoke-RecordedDocker' }, $true)
. ([scriptblock]::Create($functionAst.Extent.Text))
$evidence = Join-Path (Split-Path -Parent $PSScriptRoot) ('output/acceptance-script-test/' + [guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$results = [System.Collections.Generic.List[object]]::new()
Set-Alias -Name docker -Value (Get-Command node -ErrorAction Stop).Source -Scope Script
try {
    Invoke-RecordedDocker 'informational-stderr' @('-e', "process.stdout.write('stdout-ok\n'); process.stderr.write('Built: informational output\n'); process.exit(0)") | Out-Null
    if ($results.Count -ne 1 -or $results[0].status -ne 'PASS') { throw 'Exit 0 was incorrectly rejected' }
    $log = Get-Content (Join-Path $evidence 'informational-stderr.log') -Raw
    if ($log -notmatch 'stdout-ok' -or $log -notmatch 'Built: informational output') { throw 'Output streams were not preserved' }
    $failedAsExpected = $false
    try {
        Invoke-RecordedDocker 'actual-failure' @('-e', "process.stderr.write('real failure\n'); process.exit(7)") | Out-Null
    } catch {
        if ($_.Exception.Message -notmatch 'failed \(exit 7\)') { throw }
        $failedAsExpected = $true
    }
    if (-not $failedAsExpected -or $results[1].exit_code -ne 7) { throw 'A genuine nonzero exit was hidden' }
    Invoke-RecordedDocker 'cleanup-failure' @('-e', 'process.exit(9)') -AllowFailure | Out-Null
    if ($results[2].status -ne 'ERROR_OR_FAILURE') { throw 'Cleanup failure was not recorded' }
    if ($ErrorActionPreference -ne 'Stop') { throw 'Error preference was not restored' }
    Write-Output "PASS: stderr with exit 0 accepted; exit 7 rejected; cleanup failure recorded; preferences restored. PowerShell $($PSVersionTable.PSVersion)"
} finally {
    Remove-Item Alias:docker -ErrorAction SilentlyContinue
}
