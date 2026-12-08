param([switch]$KeepRunning)
$ErrorActionPreference = 'Stop'
$projectRoot = Split-Path -Parent $PSScriptRoot
$project = 'novax-acceptance-' + [guid]::NewGuid().ToString('N').Substring(0, 10)
$evidence = Join-Path $projectRoot ('output/acceptance/' + $project)
New-Item -ItemType Directory -Path $evidence -Force | Out-Null
$composeArgs = @('compose','-p',$project,'--env-file',(Join-Path $projectRoot '.env'),'--env-file',(Join-Path $PSScriptRoot 'qa.env'),'-f',(Join-Path $projectRoot 'compose.yaml'),'-f',(Join-Path $PSScriptRoot 'acceptance.compose.yaml'))
$results = [System.Collections.Generic.List[object]]::new()
function Invoke-RecordedDocker([string]$Name, [string[]]$DockerArgs, [switch]$AllowFailure) {
    $log = Join-Path $evidence ($Name + '.log')
    # Windows PowerShell 5.1 turns native stderr into ErrorRecords, even on exit 0.
    # Docker writes normal build/progress output there. Capture both streams as
    # text and judge success by the native exit code, not the stream used.
    $previousPreference = $ErrorActionPreference
    $previousNativePreference = $PSNativeCommandUseErrorActionPreference
    try {
        $ErrorActionPreference = 'Continue'
        $PSNativeCommandUseErrorActionPreference = $false
        & docker @DockerArgs 2>&1 | ForEach-Object { $_.ToString() } | Tee-Object -FilePath $log
        $code = $LASTEXITCODE
    } finally {
        $ErrorActionPreference = $previousPreference
        $PSNativeCommandUseErrorActionPreference = $previousNativePreference
    }
    $results.Add([pscustomobject]@{ suite=$Name; exit_code=$code; status=$(if ($code -eq 0) {'PASS'} else {'ERROR_OR_FAILURE'}); log=($Name+'.log') })
    if ($code -ne 0 -and -not $AllowFailure) { throw "${Name} failed (exit $code). See $log" }
}
Push-Location $projectRoot
try {
    Invoke-RecordedDocker 'docker-version' @('version')
    Invoke-RecordedDocker 'compose-validation' ($composeArgs + @('config','--quiet'))
    Invoke-RecordedDocker 'build' ($composeArgs + @('build'))
    Invoke-RecordedDocker 'startup' ($composeArgs + @('up','-d','--wait','--wait-timeout','180'))
    Invoke-RecordedDocker 'mosquitto-http-smoke' ($composeArgs + @('run','--rm','-T','smoke'))
    Invoke-RecordedDocker 'api-postgresql-annex' ($composeArgs + @('run','--rm','-T','-e','NODE_ENV=test','backend','node','scripts/run-integration-isolated.js'))
} finally {
    if (-not $KeepRunning -and ($results | Where-Object suite -eq 'startup')) {
        Invoke-RecordedDocker 'shutdown' ($composeArgs + @('down')) -AllowFailure
    }
    $revision = (& git rev-parse HEAD 2>$null) -join ''
    $dirty = [bool]((& git status --porcelain 2>$null) -join '')
    [pscustomobject]@{ generated_at=[DateTime]::UtcNow.ToString('o'); project=$project; commit=$revision; working_tree_dirty=$dirty; suites=$results; scope='Docker build, Mosquitto/HTTP smoke, API/PostgreSQL annex. Does not validate physical devices, TLS, SUS or browser usability.' } | ConvertTo-Json -Depth 6 | Set-Content (Join-Path $evidence 'summary.json') -Encoding utf8
    Pop-Location
    Write-Host "Evidence: $evidence"
}
