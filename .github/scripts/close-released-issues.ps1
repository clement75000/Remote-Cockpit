# Closes every open issue labelled `fixed-on-dev` whose fix has reached the checked-out branch (main).
#
# Fix PRs target `dev`, where GitHub ignores `Fixes #N`, so the `issue` skill labels the issue
# `fixed-on-dev` instead. This script runs after each push to `main` (close-released-issues.yml):
# for each such issue it finds the PRs merged into `dev` whose body says Fixes/Closes/Resolves #N,
# and closes the issue once every one of them is an ancestor of HEAD.
#
# Needs: gh authenticated (GH_TOKEN), a full-history checkout of main. Set DRY_RUN=true to only
# print what it would do. Run locally with: pwsh .github/scripts/close-released-issues.ps1
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false

$dryRun = $env:DRY_RUN -eq 'true'
$label = 'fixed-on-dev'

function Invoke-Gh {
    $out = & gh @args
    if ($LASTEXITCODE -ne 0) { throw "gh $($args -join ' ') failed ($LASTEXITCODE)" }
    $out
}

function Test-Released([string] $sha) {
    if (-not $sha) { return $false }
    git merge-base --is-ancestor $sha HEAD 2>$null
    return $LASTEXITCODE -eq 0
}

$repo = Invoke-Gh repo view --json nameWithOwner --jq .nameWithOwner
$issues = Invoke-Gh issue list --state open --label $label --limit 200 --json number | ConvertFrom-Json
if (-not $issues) { Write-Host "No open issue labelled $label."; exit 0 }

foreach ($issue in $issues) {
    $n = $issue.number
    $pattern = "(?i)\b(fix(es|ed)?|close[sd]?|resolve[sd]?):?\s+#$n(?!\d)"
    $prs = Invoke-Gh pr list --state merged --base dev --search "$n in:body" --limit 50 `
        --json 'number,body,mergeCommit' | ConvertFrom-Json
    $fixes = @($prs | Where-Object { $_.body -match $pattern })

    if ($fixes.Count -eq 0) {
        Write-Host "#${n}: no merged dev PR says Fixes #$n; left open."
        continue
    }
    $pending = @($fixes | Where-Object { -not (Test-Released $_.mergeCommit.oid) })
    if ($pending.Count -gt 0) {
        $list = ($pending | ForEach-Object { "#$($_.number)" }) -join ', '
        Write-Host "#${n}: $list not on main yet; left open."
        continue
    }

    $fixList = ($fixes | ForEach-Object { "#$($_.number)" }) -join ', '
    $release = gh api "repos/$repo/commits/$($env:GITHUB_SHA ?? (git rev-parse HEAD))/pulls" `
        --jq '[.[] | select(.base.ref == "main")][0].number // empty' 2>$null
    $where = if ($release) { "in #$release" } else { "to ``main``" }
    $comment = "Fixed by $fixList, now released $where."

    if ($dryRun) {
        Write-Host "#${n}: would close: $comment"
        continue
    }
    Invoke-Gh issue edit $n --remove-label $label | Out-Null
    Invoke-Gh issue close $n --reason completed --comment $comment
}
