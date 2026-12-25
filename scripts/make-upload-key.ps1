# Makes the key that signs Opeska's uploads to Google Play. Run it ONCE, on your own PC:
#   powershell -ExecutionPolicy Bypass -File scripts\make-upload-key.ps1
# The key and its password go to <your user folder>\opeska-keys, outside the project.
# Back that folder up (USB drive or password manager), and never send it to anyone.
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:USERPROFILE 'opeska-keys'
$jks = Join-Path $dir 'opeska-upload.jks'
$props = Join-Path $dir 'keystore.properties'
if ((Test-Path $jks) -or (Test-Path $props)) {
    Write-Host "A key is already in $dir. Nothing was changed."
    exit 1
}
$keytool = @($env:JAVA_HOME, 'C:\Program Files\Java\jdk-21') | Where-Object { $_ } |
    ForEach-Object { Join-Path $_ 'bin\keytool.exe' } | Where-Object { Test-Path $_ } | Select-Object -First 1
if (-not $keytool) { throw 'Java (JDK 21) was not found.' }

function Read-Password([string]$Prompt) {
    [System.Net.NetworkCredential]::new('', (Read-Host $Prompt -AsSecureString)).Password
}
$pass = Read-Password 'Choose a password (letters and numbers only, 8 or more)'
if ($pass -notmatch '^[A-Za-z0-9]{8,}$') { throw 'Use at least 8 letters and numbers, nothing else.' }
if ($pass -cne (Read-Password 'Type it again')) { throw 'The two passwords are different.' }

New-Item -ItemType Directory -Force $dir | Out-Null
$env:OPESKA_KEY_PASS = $pass
try {
    & $keytool -genkeypair -keystore $jks -alias upload -keyalg RSA -keysize 2048 -validity 10000 `
        -dname 'CN=Opeska' '-storepass:env' OPESKA_KEY_PASS '-keypass:env' OPESKA_KEY_PASS
    if ($LASTEXITCODE -ne 0) { throw 'keytool could not make the key.' }
} finally { Remove-Item Env:OPESKA_KEY_PASS }
$lines = @("storeFile=$($jks -replace '\\', '/')", "storePassword=$pass", 'keyAlias=upload', "keyPassword=$pass")
[System.IO.File]::WriteAllLines($props, $lines)
Write-Host "Done. Your key is in $dir. Back that folder up now."
