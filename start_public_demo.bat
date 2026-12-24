@echo off
setlocal
cd /d "%~dp0"

echo ==============================================================
echo  CyberRescue Public HTTPS Demo (Tunnel + Sentinel Engine)
echo ==============================================================
echo.

if not exist "dist\index.html" (
    echo [1/3] Building production frontend bundle...
    call npm.cmd run build
    if errorlevel 1 (
        echo [ERROR] Frontend build failed.
        pause
        exit /b 1
    )
)

echo [2/3] Checking CyberRescue Server on port 3000...
powershell -NoProfile -Command "try { Invoke-WebRequest -UseBasicParsing http://127.0.0.1:3000/api/analyze-risk/health -TimeoutSec 2 | Out-Null; exit 0 } catch { exit 1 }"
if errorlevel 1 (
    echo Starting CyberRescue Production Server + Sentinel Deepfake Engine...
    start "CyberRescue Server + Sentinel" cmd /k "cd /d ""%~dp0"" && set NODE_ENV=production && npm.cmd run start"
    echo Waiting for server to boot...
    timeout /t 5 /nobreak >nul
) else (
    echo CyberRescue Server is already running on http://127.0.0.1:3000
)

echo.
echo [3/3] Opening Public HTTPS Tunnel...
echo  - Copy the https:// URL printed below to open on any phone or PC.
echo  - Keep BOTH windows open while demoing. Press Ctrl+C to close the public URL.
echo.

set "CF_EXE=D:\sentinel_cache\tools\cloudflared.exe"
if exist "%CF_EXE%" (
    "%CF_EXE%" tunnel --url http://127.0.0.1:3000 --no-autoupdate
    goto :done
)
where cloudflared >nul 2>&1
if not errorlevel 1 (
    cloudflared tunnel --url http://127.0.0.1:3000 --no-autoupdate
    goto :done
)

set "PINGGY_KEY=D:\sentinel_cache\tools\pinggy_ed25519"
if not exist "%PINGGY_KEY%" (
    if not exist "D:\sentinel_cache\tools" mkdir "D:\sentinel_cache\tools"
    ssh-keygen.exe -t ed25519 -N "" -f "%PINGGY_KEY%" -q
)
echo Connecting to Pinggy Public HTTPS Tunnel (Singapore server)...
echo Note: Free Pinggy URL stays active for 60 minutes; restart this script anytime for a fresh link.
echo.
ssh.exe -i "%PINGGY_KEY%" -p 443 -T -o StrictHostKeyChecking=accept-new -o TCPKeepAlive=yes -o ServerAliveInterval=15 -o ServerAliveCountMax=6 -R0:127.0.0.1:3000 free.pinggy.io

:done
pause
