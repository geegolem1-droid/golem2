# Installs Anansi for the current Windows user. No administrator rights needed.
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Anansi'
$version = '@ELECTRON_VERSION@'
$sha256 = '@ELECTRON_SHA256@'
$work = Join-Path $env:TEMP ('anansi-' + [Guid]::NewGuid())
New-Item -ItemType Directory $work | Out-Null
try {
  # This app used to be called Nana, Athena and Hermes. Its runtime is reused, so nothing big has to be downloaded again.
  # The settings and keys stay where they are. Anansi copies them the first time it starts.
  foreach ($name in 'Nana', 'Athena', 'Hermes') {
    $before = Join-Path $env:LOCALAPPDATA "Programs\$name"
    if (-not (Test-Path "$before\$name.exe")) { continue }
    $running = @(Get-Process $name -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$before\$name.exe" })
    $running | Stop-Process -Force -ErrorAction SilentlyContinue
    $running | Wait-Process -Timeout 20 -ErrorAction SilentlyContinue
    if (-not (Test-Path $dest)) {
      # Windows can hold on to files for a moment after the app has closed.
      for ($try = 1; Test-Path $before; $try++) {
        try { Rename-Item $before 'Anansi' } catch { if ($try -ge 30) { throw "$name is still open. Close it from the icons next to the clock and run the installer again." }; Start-Sleep -Milliseconds 500 }
      }
      Rename-Item "$dest\$name.exe" 'Anansi.exe'
    } else { Remove-Item $before -Recurse -Force -ErrorAction SilentlyContinue }
    foreach ($folder in [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop')) {
      $old = Join-Path $folder "$name.lnk"
      if (Test-Path $old) { Remove-Item $old -Force }
    }
    Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name "com.$($name.ToLower()).assistant" -ErrorAction SilentlyContinue
  }
  $marker = Join-Path $dest 'runtime-version.txt'
  $ready = (Test-Path "$dest\Anansi.exe") -and (Test-Path $marker) -and ((Get-Content $marker -Raw).Trim() -eq $version)
  # Close a running copy so its files can be replaced.
  $running = @(Get-Process Anansi -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$dest\Anansi.exe" })
  $running | Stop-Process -Force -ErrorAction SilentlyContinue
  $running | Wait-Process -Timeout 20 -ErrorAction SilentlyContinue
  if (-not $ready) {
    Write-Host 'Downloading the app runtime (about 150 MB). This can take a few minutes...'
    $zip = Join-Path $work 'runtime.zip'
    Invoke-WebRequest -UseBasicParsing "https://github.com/electron/electron/releases/download/v$version/electron-v$version-win32-x64.zip" -OutFile $zip
    if ((Get-FileHash $zip -Algorithm SHA256).Hash -ne $sha256) { throw 'The download was damaged. Please run the installer again.' }
    Write-Host 'Unpacking...'
    Expand-Archive $zip (Join-Path $work 'runtime')
    if (Test-Path $dest) { Remove-Item $dest -Recurse -Force }
    New-Item -ItemType Directory (Split-Path $dest) -Force | Out-Null
    Move-Item (Join-Path $work 'runtime') $dest
    Rename-Item "$dest\electron.exe" 'Anansi.exe'
    Set-Content $marker $version
  }
  # The new files are unpacked next to the old ones first, so a problem never leaves half an app.
  $app = "$dest\resources\app"
  foreach ($left in "$app.new", "$app.old") { if (Test-Path $left) { Remove-Item $left -Recurse -Force } }
  Expand-Archive (Join-Path $here 'app.zip') "$app.new"
  # Windows can hold on to files for a moment after the app has closed.
  for ($try = 1; Test-Path $app; $try++) {
    try { Rename-Item $app 'app.old' } catch { if ($try -ge 30) { Remove-Item "$app.new" -Recurse -Force; throw 'Anansi is still open. Close it from the icons next to the clock and run the installer again.' }; Start-Sleep -Milliseconds 500 }
  }
  Rename-Item "$app.new" 'app'
  Remove-Item "$app.old" -Recurse -Force -ErrorAction SilentlyContinue
  $shell = New-Object -ComObject WScript.Shell
  foreach ($folder in [Environment]::GetFolderPath('Programs'), [Environment]::GetFolderPath('Desktop')) {
    $link = $shell.CreateShortcut((Join-Path $folder 'Anansi.lnk'))
    $link.TargetPath = "$dest\Anansi.exe"; $link.WorkingDirectory = $dest; $link.IconLocation = "$dest\resources\app\assets\icon.ico"; $link.Description = 'Anansi desktop assistant'
    $link.Save()
  }
  Write-Host 'Anansi is installed.'
  if ($args -notcontains '-NoStart') { Start-Process "$dest\Anansi.exe" }
} finally { Remove-Item $work -Recurse -Force -ErrorAction SilentlyContinue }
