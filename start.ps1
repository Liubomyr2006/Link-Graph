param([switch]$Browser, [string]$Migrate)
$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path '.venv')) {
    py -m venv .venv
    if ($LASTEXITCODE) { throw 'Install Python 3.12 or newer' }
}
$python = '.\.venv\Scripts\python.exe'
$requirements = if ($Browser) { 'requirements.txt' } else { 'requirements-desktop.txt' }
& $python -m pip install --quiet -r $requirements
if ($LASTEXITCODE) { throw 'Dependency installation failed' }
if ($Migrate) {
    & $python -m backend.legacy $Migrate
    if ($LASTEXITCODE) { throw 'Migration failed' }
}
if ($Browser) { & $python -m uvicorn app:app --host 127.0.0.1 --port 8000 }
else { & $python desktop.py }
