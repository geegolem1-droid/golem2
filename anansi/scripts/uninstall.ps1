# Removes Anansi, its shortcuts, saved keys and settings.
$dest = Join-Path $env:LOCALAPPDATA 'Programs\Anansi'
Get-Process Anansi -ErrorAction SilentlyContinue | Where-Object { $_.Path -eq "$dest\Anansi.exe" } | Stop-Process -Force
Start-Sleep -Milliseconds 600
Remove-ItemProperty 'HKCU:\Software\Microsoft\Windows\CurrentVersion\Run' -Name 'com.anansi.assistant' -ErrorAction SilentlyContinue
foreach ($p in $dest, (Join-Path $env:APPDATA 'Anansi'), (Join-Path $env:APPDATA 'Nana'), (Join-Path $env:APPDATA 'Athena'), (Join-Path $env:APPDATA 'Hermes'), (Join-Path ([Environment]::GetFolderPath('Programs')) 'Anansi.lnk'), (Join-Path ([Environment]::GetFolderPath('Desktop')) 'Anansi.lnk')) {
  if (Test-Path $p) { Remove-Item $p -Recurse -Force }
}
Write-Host 'Anansi is removed.'
