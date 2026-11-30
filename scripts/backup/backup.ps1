# Backup Script for Cosakata Project
# -----------------------------------
# This PowerShell script creates a timestamped ZIP archive of the entire project
# and stores it in a "backups" folder located at the project root.
#
# Usage:
#   1. Open PowerShell in the project root (c:\yohanis b\cosakata)
#   2. Run the script:  .\scripts\backup\backup.ps1
#   3. The backup file will be created in the "backups" folder.
#
# Requirements:
#   - PowerShell 5.0+ (comes with Windows 10/11)
#   - Sufficient disk space for the archive.
#
# Script begins
$projectRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectRoot = Resolve-Path "$projectRoot\.."
$backupDir = Join-Path $projectRoot "backups"
if (-not (Test-Path $backupDir)) {
    New-Item -ItemType Directory -Path $backupDir | Out-Null
}

# Create a timestamp (e.g., 20231127_0945)
$timestamp = Get-Date -Format "yyyyMMdd_HHmmss"
$archiveName = "cosakata_backup_$timestamp.zip"
$archivePath = Join-Path $backupDir $archiveName

Write-Host "Creating backup archive..."
Compress-Archive -Path $projectRoot -DestinationPath $archivePath -Force

Write-Host "Backup created at: $archivePath"
