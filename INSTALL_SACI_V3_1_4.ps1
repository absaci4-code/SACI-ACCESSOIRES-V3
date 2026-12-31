$ErrorActionPreference = 'Stop'
$Project = 'D:\SACI_ACCESSOIRES_V3'
$Source = $PSScriptRoot
if (!(Test-Path "$Project\package.json")) { throw "Project not found: $Project" }
if (!(Test-Path "$Project\.env")) { throw 'Existing .env not found. Stopped to protect settings.' }
if (!(Test-Path "$Source\package.json")) { throw 'Update package.json missing.' }
$Version = (Get-Content "$Source\package.json" -Raw | ConvertFrom-Json).version
if ($Version -ne '3.1.4') { throw "Wrong update version: $Version" }
$EnvHashBefore = (Get-FileHash "$Project\.env" -Algorithm SHA256).Hash
$Backup = "D:\temp\SACI_V3_BACKUP_3_1_4_$(Get-Date -Format 'yyyyMMdd_HHmmss')"
New-Item -ItemType Directory -Force -Path $Backup | Out-Null
& robocopy $Project $Backup /E /R:2 /W:2 /XF '.env' /XD 'node_modules' '.git' /NFL /NDL /NJH /NJS /NP
if ($LASTEXITCODE -ge 8) { throw "Backup failed: robocopy code $LASTEXITCODE" }
& robocopy $Source $Project /E /R:2 /W:2 /XF '.env' /XD 'node_modules' '.git'
if ($LASTEXITCODE -ge 8) { throw "Update copy failed: robocopy code $LASTEXITCODE. Backup: $Backup" }
$Installed = (Get-Content "$Project\package.json" -Raw | ConvertFrom-Json).version
$EnvHashAfter = (Get-FileHash "$Project\.env" -Algorithm SHA256).Hash
if ($Installed -ne '3.1.4') { throw "Final version verification failed: $Installed. Backup: $Backup" }
if ($EnvHashBefore -ne $EnvHashAfter) { throw "The .env file changed unexpectedly. Backup: $Backup" }
Write-Host 'SACI ACCESSOIRES V3.1.4 installed successfully.' -ForegroundColor Green
Write-Host "Project: $Project"
Write-Host "Version: $Installed"
Write-Host '.env: preserved (SHA256 unchanged)'
Write-Host 'node_modules: preserved'
Write-Host "Backup: $Backup"
Write-Host 'No database migration was run.'
