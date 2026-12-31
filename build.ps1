$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
if (!(Test-Path .buildenv)) {
    py -3.12 -m venv .buildenv
    if ($LASTEXITCODE) { throw 'Python 3.12 is required to build' }
}
$python = '.\.buildenv\Scripts\python.exe'
& $python -m pip install -r requirements-desktop.txt pyinstaller==6.22.3
if ($LASTEXITCODE) { throw 'Dependency installation failed' }
& $python -m pytest -q
if ($LASTEXITCODE) { throw 'Tests failed' }
& $python -m PyInstaller --noconfirm --clean --onedir --windowed --name LinkGraph --add-data 'static:static' --add-data 'LICENSE:.' --collect-all openpyxl --collect-all pypdf --collect-all docx --collect-all webview --collect-all dns --hidden-import uvicorn.logging --hidden-import uvicorn.loops.asyncio --hidden-import uvicorn.protocols.http.h11_impl --hidden-import uvicorn.lifespan.on desktop.py
if ($LASTEXITCODE) { throw 'Packaging failed' }
$old = $env:LINK_GRAPH_HOME
try {
    $env:LINK_GRAPH_HOME = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
    $process = Start-Process '.\dist\LinkGraph\LinkGraph.exe' -ArgumentList '--smoke' -Wait -PassThru
    if ($process.ExitCode) {
        Get-Content "$env:LINK_GRAPH_HOME\startup.log" -ErrorAction Continue
        throw 'Packaged application did not start'
    }
    $window = Start-Process '.\dist\LinkGraph\LinkGraph.exe' -ArgumentList '--window-test' -PassThru
    $done = $window.WaitForExit(70000)
    Get-Content "$env:LINK_GRAPH_HOME\window-test.log" -ErrorAction Continue
    if (!$done) {
        Get-Process -Id $window.Id | Select-Object Id,MainWindowTitle,Responding | Format-List
        Stop-Process -Id $window.Id -ErrorAction Continue
        throw 'WebView2 launch timed out'
    }
    if ($window.ExitCode) { throw 'Packaged window check failed' }
    Write-Output 'WebView2 rendered the example and saved seven nodes.'
} finally { $env:LINK_GRAPH_HOME = $old }
Compress-Archive -Path dist\LinkGraph -DestinationPath dist\LinkGraph-0.4.1-Portable-x64.zip -Force
$compiler = "${env:ProgramFiles(x86)}\Inno Setup 6\ISCC.exe"
if (!(Test-Path $compiler)) { throw 'Install Inno Setup 6 to build the installer. Portable ZIP is ready.' }
& $compiler packaging\setup.iss
if ($LASTEXITCODE) { throw 'Installer build failed' }
& .\packaging\check-installer.ps1 -Path dist\LinkGraph-0.4.1-Setup-x64.exe
Get-FileHash dist\*.zip,dist\*.exe | ForEach-Object { "$($_.Hash)  $(Split-Path $_.Path -Leaf)" } | Set-Content -Encoding ascii dist\SHA256SUMS.txt
