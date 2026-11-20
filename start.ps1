<#
.SYNOPSIS
  Starts Remote Cockpit.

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
Set-Location $PSScriptRoot

# pnpm version pinned in package.json; Node 25+ no longer bundles corepack.
$pnpmVersion = ((Get-Content package.json -Raw | ConvertFrom-Json).packageManager -split '@')[1]
function Invoke-Pnpm {
  if (Get-Command pnpm -ErrorAction SilentlyContinue) { pnpm @args }
  else { npx --yes "pnpm@$pnpmVersion" @args }
  if ($LASTEXITCODE -ne 0) { throw "pnpm $args failed (exit $LASTEXITCODE)" }
}

if (-not (Test-Path node_modules)) { Invoke-Pnpm install --frozen-lockfile }

# Settings inherited from this shell override .env: say so, it is easy to forget one.
if ($Mode -ne 'mock') {
  foreach ($name in 'RC_SIM_PROVIDER', 'RC_AIRPORT_DATA', 'RC_DEV_PAIRING_CODE') {
    $value = (Get-Item "env:$name" -ErrorAction SilentlyContinue).Value
    if ($value) {
      Write-Warning "$name=$value is set in this PowerShell window. Remove it with: Remove-Item Env:$name"
    }
  }
}

switch ($Mode) {
  'dev' { Invoke-Pnpm dev }
  'mock' {
    # Load the committed mock profile, then let turbo pass it through to the API. Variables
    # already set win, e.g. $env:RC_AIRPORT_DATA='overpass' for real airports with the mock sim.
    # The ones added here are removed on exit, so a later `.\start.ps1` in the same window does
    # not silently inherit the mock simulator.
    $added = @()
    Get-Content apps/api/.env.mock | Where-Object { $_ -match '^\s*([A-Z_]+)=(.*)$' } |
      ForEach-Object {
        if (-not (Test-Path "env:$($Matches[1])")) {
          Set-Item "env:$($Matches[1])" $Matches[2].Trim()
          $added += $Matches[1]
        }
      }
    try { Invoke-Pnpm dev --env-mode=loose }
    finally { foreach ($name in $added) { Remove-Item "env:$name" -ErrorAction SilentlyContinue } }
  }
  'prod' {
    if (-not $NoBuild) { Invoke-Pnpm build }
    # The API serves apps/web/dist itself, so one process and one port is enough.
    if (-not $env:RC_HOST) { $env:RC_HOST = if ($Local) { '127.0.0.1' } else { '0.0.0.0' } }
    $envFile = Join-Path $PSScriptRoot '.env'   # optional overrides, see .env.example
    Set-Location apps/api
    node --enable-source-maps "--env-file-if-exists=$envFile" dist/main.js
  }
}
