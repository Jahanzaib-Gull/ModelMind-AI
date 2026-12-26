# ModelMind AI - Citus Cluster Startup Script
# Run this after Docker Desktop is running

Write-Host "=== ModelMind AI - Citus Cluster Startup ===`n" -ForegroundColor Cyan

# Check Docker is running
Write-Host "1. Checking Docker..." -ForegroundColor Yellow
$dockerRunning = docker info 2>&1
if ($LASTEXITCODE -ne 0) {
    Write-Host "ERROR: Docker is not running!" -ForegroundColor Red
    Write-Host "Please start Docker Desktop first." -ForegroundColor Red
    exit 1
}
Write-Host "   ✓ Docker engine is running`n" -ForegroundColor Green

# Set environment variables
Write-Host "2. Loading environment..." -ForegroundColor Yellow
if (-not (Test-Path ".env.citus")) {
    Write-Host "ERROR: .env.citus is missing!" -ForegroundColor Red
    Write-Host "Copy .env.citus.example to .env.citus and choose a strong password." -ForegroundColor Yellow
    exit 1
}
Write-Host "   ✓ Environment loaded from .env.citus`n" -ForegroundColor Green

# Start cluster
Write-Host "3. Starting Citus cluster..." -ForegroundColor Yellow
Write-Host "   (First run will download ~500 MB image, may take 5-10 minutes)`n" -ForegroundColor Gray

cd "e:\ModelMind AI"
docker compose -f docker-compose.citus.yml --env-file .env.citus up -d

if ($LASTEXITCODE -ne 0) {
    Write-Host "`nERROR: Failed to start cluster!" -ForegroundColor Red
    Write-Host "Check Docker Desktop GUI for errors." -ForegroundColor Red
    exit 1
}

Write-Host "`n4. Waiting for containers to initialize (60 seconds)..." -ForegroundColor Yellow
Write-Host "   You can check progress: docker compose -f docker-compose.citus.yml ps`n" -ForegroundColor Gray

for ($i = 60; $i -gt 0; $i--) {
    Write-Host -NoNewline "`r   Waiting: $i seconds remaining  "
    Start-Sleep -Seconds 1
}

Write-Host "`n`n5. Checking cluster status..." -ForegroundColor Yellow
docker ps --format "table {{.Names}}\t{{.Status}}\t{{.Ports}}"

$containers = docker ps --filter "name=modelmind_citus" --format "{{.Names}}"
$count = ($containers | Measure-Object).Count

Write-Host "`n=== RESULT ===" -ForegroundColor Cyan
if ($count -ge 3) {
    Write-Host "✓ SUCCESS: Citus cluster is running!" -ForegroundColor Green
    Write-Host "`nNext steps:" -ForegroundColor Yellow
    Write-Host "1. Edit backend\.env and change PGPORT=5433"
    Write-Host "2. Restart backend: .\.venv\Scripts\uvicorn.exe app.main:app --reload --port 8000"
    Write-Host "3. Test: Invoke-WebRequest http://localhost:8000/api/health"
    Write-Host "   Should return: {`"status`":`"ready`",`"citus`":true}`n"
    
    Write-Host "Verify cluster:" -ForegroundColor Yellow
    Write-Host '  docker exec -it modelmind_citus_coordinator psql -U postgres -d modelmind -c "SELECT citus_version()"'
    Write-Host '  docker exec -it modelmind_citus_coordinator psql -U postgres -d modelmind -c "SELECT * FROM pg_dist_node"'
} else {
    Write-Host "⚠ WARNING: Only $count containers running (expected 3+)" -ForegroundColor Yellow
    Write-Host "`nTroubleshooting:" -ForegroundColor Yellow
    Write-Host "1. Check logs: docker logs modelmind_citus_coordinator"
    Write-Host "2. Check all logs: docker compose -f docker-compose.citus.yml logs"
    Write-Host "3. Restart: docker compose -f docker-compose.citus.yml restart"
    Write-Host "4. Full reset: docker compose -f docker-compose.citus.yml down -v"
    Write-Host "   Then run this script again.`n"
}

Write-Host "`nTo stop cluster later:" -ForegroundColor Gray
Write-Host "  docker compose -f docker-compose.citus.yml stop`n"
