$ErrorActionPreference = "Stop"
Set-Location $PSScriptRoot
Set-ExecutionPolicy -Scope Process -ExecutionPolicy RemoteSigned -Force

# --- Windows : renommer l'installeur anime ---
$win = "release\tauri\Nartya-1.41.4-win.exe"
$winAnime = "release\tauri\Nartya-1.41.4-anime-win.exe"
if (Test-Path $win) {
  Move-Item $win $winAnime -Force
  Move-Item "$win.sha256" "$winAnime.sha256" -Force
  Write-Host "[anime] $winAnime"
}

# --- Android ---
$env:ANDROID_HOME = "C:\Users\kylian\AppData\Local\Android\Sdk"
$env:ANDROID_SDK_ROOT = $env:ANDROID_HOME
$ndk = Get-ChildItem "$env:ANDROID_HOME\ndk" -Directory | Sort-Object Name -Descending | Select-Object -First 1
if ($ndk) { $env:NDK_HOME = $ndk.FullName; Write-Host "[anime] NDK_HOME=$env:NDK_HOME" }

if (-not (Test-Path .env)) { Copy-Item .env.example .env }
$env:VITE_NARTYA_EDITION = "anime"

if (-not (Get-Command cargo-ndk -ErrorAction SilentlyContinue)) {
  cargo install cargo-ndk --locked
}
npm.cmd run build
npx.cmd cap sync android
Push-Location android
.\gradlew.bat assembleDebug --console=plain
Pop-Location
Write-Host "[anime] android\app\build\outputs\apk\debug\app-debug.apk"