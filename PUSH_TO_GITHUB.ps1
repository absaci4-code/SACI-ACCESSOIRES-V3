$ErrorActionPreference = 'Stop'

$Project = $PSScriptRoot
Set-Location $Project

if (!(Get-Command git -ErrorAction SilentlyContinue)) {
    throw 'Git for Windows is not installed or not in PATH. Install Git, reopen PowerShell, then run this script again.'
}

$pkg = Get-Content (Join-Path $Project 'package.json') -Raw | ConvertFrom-Json
if ($pkg.version -ne '3.1.4') {
    throw "Expected SACI version 3.1.4, found $($pkg.version)."
}

if (Test-Path (Join-Path $Project '.git')) {
    throw 'This folder already contains a .git repository. Use a clean extracted folder to avoid pushing to the wrong repository.'
}

if (Test-Path (Join-Path $Project '.env')) {
    throw 'A .env file exists in this deployment folder. Remove it from this folder before uploading; keep your real .env in your local app folder only.'
}

$repoUrl = Read-Host 'Paste the HTTPS URL of the EMPTY GitHub repository you just created'
if ($repoUrl -notmatch '^https://github\.com/[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+(?:\.git)?$') {
    throw 'Expected a GitHub HTTPS repository URL such as https://github.com/absaci4-code/saci-accessoires-v3.git'
}

if (!(git config user.name)) {
    $gitName = Read-Host 'Git commit display name'
    if (!$gitName.Trim()) { throw 'Git display name is required.' }
    git config user.name $gitName
}
if (!(git config user.email)) {
    $gitEmail = Read-Host 'Git commit email (your GitHub noreply email is acceptable)'
    if (!$gitEmail.Trim()) { throw 'Git commit email is required.' }
    git config user.email $gitEmail
}

git init
git branch -M main
git add --all

$tracked = @(git ls-files)
$unsafe = @($tracked | Where-Object {
    $_ -eq '.env' -or $_ -eq '.npmrc' -or $_ -match '(^|/)node_modules(/|$)' -or $_ -match '(^|/)\.vercel(/|$)'
})
if ($unsafe.Count -gt 0) {
    throw "Unsafe files are staged for GitHub: $($unsafe -join ', '). Review .gitignore before proceeding."
}

Write-Host 'Files staged. Secrets and local caches are excluded.' -ForegroundColor Green
git status --short

$confirm = Read-Host 'Type PUSH to commit and upload this source to GitHub'
if ($confirm -cne 'PUSH') {
    throw 'Upload cancelled before commit/push.'
}

git commit -m 'Prepare SACI ACCESSOIRES V3.1.4 for Vercel'
git remote add origin $repoUrl
git push -u origin main

Write-Host 'GitHub upload completed.' -ForegroundColor Green
Write-Host "Repository: $repoUrl"
