Set-Location $PSScriptRoot

$envPath = Join-Path $PSScriptRoot ".env"
$examplePath = Join-Path $PSScriptRoot ".env.example"

if (-not (Test-Path -LiteralPath $envPath)) {
  Copy-Item -LiteralPath $examplePath -Destination $envPath
}

function Set-EnvValue {
  param(
    [string]$Key,
    [string]$Value
  )

  $lines = @(Get-Content -LiteralPath $envPath)
  $escaped = [regex]::Escape($Key)
  $replacement = "$Key=$Value"
  $found = $false

  $lines = $lines | ForEach-Object {
    if ($_ -match "^$escaped=") {
      $found = $true
      $replacement
    } else {
      $_
    }
  }

  if (-not $found) {
    $lines += $replacement
  }

  Set-Content -LiteralPath $envPath -Value $lines -Encoding UTF8
}

Write-Host ""
Write-Host "Fyers setup for Bullion Rate Board" -ForegroundColor Cyan
Write-Host "Do not paste your key in chat. Enter it only in this local window." -ForegroundColor Yellow
Write-Host ""

$clientId = Read-Host "Enter FYERS_CLIENT_ID / App ID (example: ABCD1234-100)"
$secretSecure = Read-Host "Enter FYERS_SECRET_KEY" -AsSecureString
$secretPtr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secretSecure)
try {
  $secretKey = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($secretPtr)
} finally {
  [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($secretPtr)
}

$redirectDefault = "http://127.0.0.1:8000/api/integrations/fyers/callback"
$redirectUri = Read-Host "Enter FYERS_REDIRECT_URI or press Enter for [$redirectDefault]"
if ([string]::IsNullOrWhiteSpace($redirectUri)) {
  $redirectUri = $redirectDefault
}

if ([string]::IsNullOrWhiteSpace($clientId) -or [string]::IsNullOrWhiteSpace($secretKey)) {
  Write-Host "Client ID and Secret Key are required. No changes saved." -ForegroundColor Red
  exit 1
}

Set-EnvValue -Key "FYERS_CLIENT_ID" -Value $clientId.Trim()
Set-EnvValue -Key "FYERS_SECRET_KEY" -Value $secretKey.Trim()
Set-EnvValue -Key "FYERS_REDIRECT_URI" -Value $redirectUri.Trim()
Set-EnvValue -Key "FYERS_API_BASE" -Value "https://api-t1.fyers.in"
Set-EnvValue -Key "FYERS_REQUEST_TIMEOUT_SECONDS" -Value "10"

Write-Host ""
Write-Host "Saved Fyers settings to:" -ForegroundColor Green
Write-Host $envPath
Write-Host ""
Write-Host "Next: restart backend, then open Admin > Settings > Fyers Feed > Open Login." -ForegroundColor Green
