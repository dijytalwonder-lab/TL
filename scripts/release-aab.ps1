# Builds the signed release bundle (.aab) for Google Play.
#
#   powershell -ExecutionPolicy Bypass -File "C:\New game\TinyLife\scripts\release-aab.ps1"
#
# The first run creates your upload key (android\tinylife-upload.jks). keytool and jarsigner ask for the password
# in this window; you type it, and it is never written to disk or into the project.
# KEEP THE .jks FILE AND ITS PASSWORD SAFE (back both up): Play needs the same key for every future update.
param(
  [string]$OutDir = "$env:USERPROFILE\OneDrive\Documents\TinyLife-play",
  [switch]$SkipBuild    # sign the bundle that is already built
)
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$jdk = 'C:\Program Files\Microsoft\jdk-17.0.20.101-hotspot'
if (-not (Test-Path "$jdk\bin\jarsigner.exe")) { throw "JDK 17 not found at $jdk" }
$env:JAVA_HOME = $jdk
$keystore = Join-Path $root 'android\tinylife-upload.jks'
$alias = 'tinylife'
$bundle = Join-Path $root 'android\app\build\outputs\bundle\release\app-release.aab'

function Assert-Ok($what) { if ($LASTEXITCODE -ne 0) { throw "$what failed (exit code $LASTEXITCODE)" } }

if (-not $SkipBuild) {
  Set-Location $root
  npm run build; Assert-Ok 'web build'
  npx cap sync android; Assert-Ok 'capacitor sync'
  Set-Location (Join-Path $root 'android')
  .\gradlew.bat bundleRelease --no-daemon; Assert-Ok 'gradle bundleRelease'
  Set-Location $root
}
if (-not (Test-Path $bundle)) { throw "No release bundle at $bundle (run without -SkipBuild)" }

if (-not (Test-Path $keystore)) {
  Write-Host ''
  Write-Host "No upload key yet. Creating: $keystore" -ForegroundColor Cyan
  Write-Host 'Choose a password (at least 6 characters) when asked, and keep it somewhere safe.' -ForegroundColor Cyan
  & "$jdk\bin\keytool.exe" -genkeypair -storetype PKCS12 -keystore $keystore -alias $alias -keyalg RSA -keysize 2048 -validity 10000 -dname 'CN=Tiny Life'
  Assert-Ok 'key creation'
}

$version = (Select-String -Path (Join-Path $root 'android\app\build.gradle') -Pattern 'versionName "([^"]+)"').Matches[0].Groups[1].Value
New-Item -ItemType Directory -Force $OutDir | Out-Null
$signed = Join-Path $OutDir "TinyLife-$version-release.aab"
Write-Host ''
Write-Host 'Signing the bundle (type the key password):' -ForegroundColor Cyan
& "$jdk\bin\jarsigner.exe" -sigalg SHA256withRSA -digestalg SHA-256 -keystore $keystore -signedjar $signed $bundle $alias
Assert-Ok 'signing'
$check = & "$jdk\bin\jarsigner.exe" -verify $signed
if (($check -join ' ') -notmatch 'jar verified') { throw "The signed bundle did not verify: $check" }
Write-Host ''
Write-Host "Signed bundle ready for Play Console: $signed" -ForegroundColor Green
Write-Host "Back up this key file AND its password: $keystore" -ForegroundColor Yellow
