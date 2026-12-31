# Compiles and starts both the Java Analytics Service and the Express.js Web Server
$ErrorActionPreference = "Stop"

# Stop any stale listeners on ports 3000 / 8081 so updated API routes always load
foreach ($port in @(3000, 8081)) {
    try {
        $conns = Get-NetTCPConnection -LocalPort $port -State Listen -ErrorAction SilentlyContinue
        foreach ($conn in $conns) {
            if ($conn.OwningProcess -and $conn.OwningProcess -ne $PID) {
                Write-Host "Stopping existing process $($conn.OwningProcess) on port $port..." -ForegroundColor Yellow
                Stop-Process -Id $conn.OwningProcess -Force -ErrorAction SilentlyContinue
            }
        }
    } catch {}
}

Write-Host "Compiling FirstPR Java Utility Modules..." -ForegroundColor Cyan
New-Item -ItemType Directory -Force -Path "$PSScriptRoot\java-service\out" | Out-Null
$javaFiles = Get-ChildItem -Path "$PSScriptRoot\java-service\src\*.java" | ForEach-Object { $_.FullName }
javac -d "$PSScriptRoot\java-service\out" $javaFiles
if ($LASTEXITCODE -ne 0) {
    throw "Java compilation failed with exit code $LASTEXITCODE"
}

Write-Host "Starting Java Analytics Service on port 8081..." -ForegroundColor Green
$javaProc = Start-Process -FilePath "java" -ArgumentList "-cp `"$PSScriptRoot\java-service\out`" FirstPRService" -PassThru -NoNewWindow

try {
    Start-Sleep -Milliseconds 800
    Write-Host "Starting Express.js server on http://localhost:3000..." -ForegroundColor Green
    node "$PSScriptRoot\server\server.js"
} finally {
    if ($javaProc -and !$javaProc.HasExited) {
        Stop-Process -Id $javaProc.Id -Force -ErrorAction SilentlyContinue
        Write-Host "Stopped Java Analytics Service." -ForegroundColor Yellow
    }
}
