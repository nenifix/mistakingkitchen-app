# install.ps1 — mistakingkitchen-app installer (Windows PowerShell)
#Requires -Version 5.1

$AppName = "mistakingkitchen-app"
$GithubUrl = "https://github.com/nenifix/mistakingkitchen-app"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$BinName = "mkk-site"

Write-Host "=== $AppName installer ===" -ForegroundColor Cyan
Write-Host ""

# --- Check dependencies ---
Write-Host "[1/5] Checking dependencies..." -ForegroundColor Yellow

$node = Get-Command node -ErrorAction SilentlyContinue
if (-not $node) {
    Write-Host "ERROR: Node.js is not installed. Please install Node.js >= 18 first." -ForegroundColor Red
    Write-Host "  https://nodejs.org/"
    exit 1
}

$nodeVersion = & node --version
$nodeMajor = [int]($nodeVersion -replace 'v(\d+)\..*', '$1')
if ($nodeMajor -lt 18) {
    Write-Host "ERROR: Node.js $nodeVersion is too old. Need >= 18." -ForegroundColor Red
    exit 1
}
Write-Host "  Node.js $nodeVersion OK"

$git = Get-Command git -ErrorAction SilentlyContinue
if (-not $git) {
    Write-Host "ERROR: git is not installed." -ForegroundColor Red
    exit 1
}
Write-Host "  git OK"

# --- Clone or update ---
Write-Host ""
Write-Host "[2/5] Fetching source..." -ForegroundColor Yellow
Set-Location $ScriptDir

if (Test-Path ".git") {
    Write-Host "  Existing repo found, pulling latest..."
    git pull origin main 2>$null
    if ($LASTEXITCODE -ne 0) { git pull origin master 2>$null }
} else {
    Write-Host "  Cloning from GitHub..."
    git clone $GithubUrl $ScriptDir
}

# --- Install dependencies ---
Write-Host ""
Write-Host "[3/5] Installing npm dependencies..." -ForegroundColor Yellow
npm install --production

# --- .env setup ---
Write-Host ""
Write-Host "[4/5] Checking .env..." -ForegroundColor Yellow
if (-not (Test-Path ".env") -and (Test-Path ".env.example")) {
    Copy-Item ".env.example" ".env"
    Write-Host "  Created .env from .env.example — edit it with your settings."
} elseif (-not (Test-Path ".env")) {
    Write-Host "  No .env.example found — skipping .env creation."
} else {
    Write-Host "  .env already exists — skipping."
}

# --- bin/ launcher ---
Write-Host ""
Write-Host "[5/5] Setting up bin/ launcher..." -ForegroundColor Yellow
if (-not (Test-Path "bin")) { New-Item -ItemType Directory -Path "bin" | Out-Null }
$launcherPath = "bin\$BinName.cmd"
if (-not (Test-Path $launcherPath)) {
    $launcherContent = "@echo off`r`ncd /d `"%~dp0..\`"`r`nif exist `.env` (`r`n  for /f `usebackq tokens=1,* delims==`" %%a in (`.env`) do (`r`n    if not `%%a`=="" set `%%a=%%b`r`n  )`r`n)`r`nnode server.js %*`r`n"
    Set-Content -Path $launcherPath -Value $launcherContent -Encoding ASCII
}

# --- Done ---
Write-Host ""
Write-Host "=== $AppName installed successfully ===" -ForegroundColor Green
Write-Host ""
Write-Host "Run: .\bin\$BinName"
Write-Host "Or:  npm start"
Write-Host ""
Write-Host "Developed by nenifix.com"
