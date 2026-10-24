# Wipes the local database and starts a fresh empty one.
# Run from the repo root: .\scripts\db-reset.ps1
$ErrorActionPreference = "Stop"

# "down -v" removes the container AND the data volume (this deletes all data)
docker compose down -v
docker compose up -d --wait

Write-Host "Fresh database is up."
