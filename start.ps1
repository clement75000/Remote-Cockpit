<#
.SYNOPSIS
  Starts Remote Cockpit.

.DESCRIPTION
  The script never changes the PowerShell window it runs in: every RC_* environment variable
  and the current folder are restored when it exits, whatever the mode. Settings you set
  yourself before starting (e.g. $env:RC_AIRPORT_DATA='overpass') are honoured, except that
  dev and prod never run on mock-only settings left over from an earlier mock session.

.EXAMPLE
  .\start.ps1            # prod: build, then serve API + web app on http://<this-pc>:4380
  .\start.ps1 dev        # dev: API (real simulator) on :4380, web with hot reload on :5173
  .\start.ps1 mock       # dev with a simulated A32NX, pairing code 424242
  .\start.ps1 prod -Local  # prod, reachable from this PC only
#>
param(
  [ValidateSet('prod', 'dev', 'mock')] [string] $Mode = 'prod',
  [switch] $Local,     # prod only: bind to 127.0.0.1 instead of the LAN
  [switch] $NoBuild    # prod only: reuse the existing build
)
$ErrorActionPreference = 'Stop'

# pnpm version pinned in package.json; Node 25+ no longer bundles corepack.
function Invoke-Pnpm {
  if (Get-Command pnpm -ErrorAction SilentlyContinue) { pnpm @args }
  else { npx --yes "pnpm@$script:pnpmVersion" @args }
  if ($LASTEXITCODE -ne 0) { throw "pnpm $args failed (exit $LASTEXITCODE)" }
}

function Get-RcEnvironment {
  $snapshot = @{}
  Get-ChildItem Env: | Where-Object { $_.Name -like 'RC_*' } |
    ForEach-Object { $snapshot[$_.Name] = $_.Value }
  return $snapshot
}

function Restore-RcEnvironment([hashtable] $snapshot) {
  Get-ChildItem Env: | Where-Object { $_.Name -like 'RC_*' -and -not $snapshot.ContainsKey($_.Name) } |
    ForEach-Object { Remove-Item "env:$($_.Name)" }
  foreach ($name in $snapshot.Keys) { Set-Item "env:$name" $snapshot[$name] }
}

function Remove-InheritedSetting([string] $name, [string] $reason) {
  $value = (Get-Item "env:$name" -ErrorAction SilentlyContinue).Value
  if ($value) {
    Write-Warning "Ignoring $name=$value from this PowerShell window ($reason)."
    Remove-Item "env:$name"
  }
}

$initialEnvironment = Get-RcEnvironment
Push-Location $PSScriptRoot
try {
  $script:pnpmVersion = ((Get-Content package.json -Raw | ConvertFrom-Json).packageManager -split '@')[1]
  if (-not (Test-Path node_modules)) { Invoke-Pnpm install --frozen-lockfile }

  if ($Mode -eq 'mock') {
    # The committed mock profile, without overriding anything set beforehand.
    Get-Content apps/api/.env.mock | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } |
      ForEach-Object {
        if (-not (Test-Path "env:$($Matches[1])")) { Set-Item "env:$($Matches[1])" $Matches[2].Trim() }
      }
  } else {
    # dev and prod talk to the real simulator: mock-only settings never apply to them.
    if ($env:RC_SIM_PROVIDER -eq 'mock') { Remove-InheritedSetting 'RC_SIM_PROVIDER' 'use .\start.ps1 mock for the simulated aircraft' }
    if ($env:RC_AIRPORT_DATA -eq 'mock') { Remove-InheritedSetting 'RC_AIRPORT_DATA' 'mock airports only exist in mock mode' }
    Remove-InheritedSetting 'RC_MOCK_SCENARIO' 'mock mode only'
    # A fixed pairing code on a LAN-reachable server would let anyone pair: never in prod.
    if ($Mode -eq 'prod') { Remove-InheritedSetting 'RC_DEV_PAIRING_CODE' 'never used in prod' }
  }

  $simulator = if ($env:RC_SIM_PROVIDER) { $env:RC_SIM_PROVIDER } else { 'simbridge (MSFS via SimBridge + SimConnect)' }
  $airports = if ($env:RC_AIRPORT_DATA) { $env:RC_AIRPORT_DATA } else { 'overpass (OpenStreetMap)' }
  Write-Host "Remote Cockpit - mode: $Mode | simulator: $simulator | airport data: $airports" -ForegroundColor Cyan

  switch ($Mode) {
    # node directly, not pnpm/turbo: their batch-file shims make Ctrl+C hang on Windows
    # ("Terminate batch job (Y/N)?" that nobody can answer). The RC_* settings above are inherited.
    { $_ -in 'dev', 'mock' } { node scripts/dev.mjs }
    'prod' {
      if (-not $NoBuild) { Invoke-Pnpm build }
      # The API serves apps/web/dist itself, so one process and one port is enough.
      if (-not $env:RC_HOST) { $env:RC_HOST = if ($Local) { '127.0.0.1' } else { '0.0.0.0' } }
      $envFile = Join-Path $PSScriptRoot '.env'   # optional overrides, see .env.example
      Set-Location apps/api
      node --enable-source-maps "--env-file-if-exists=$envFile" dist/main.js
    }
  }
} finally {
  # Leave the window exactly as it was: same folder, same RC_* variables.
  Pop-Location
  Restore-RcEnvironment $initialEnvironment
}
