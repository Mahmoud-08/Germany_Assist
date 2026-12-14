# GM-67: backs up the stored university pages (tables page, page_version, page_link) as a data-only
# dump into _inbox\pages-YYYY-MM-DD.dump. Run it after each fetch run, then upload the file to the
# team's Google Drive folder by hand. NEVER commit it: the pages are copyrighted (_inbox is ignored).
# Run from the repo root: .\scripts\backup-pages.ps1
#
# Restore on another machine (database running, migrations applied, page tables empty):
#   docker cp _inbox\pages-YYYY-MM-DD.dump germany-assist-db:/tmp/pages.dump
#   docker exec germany-assist-db pg_restore -U germany_assist -d germany_assist --data-only --disable-triggers --single-transaction /tmp/pages.dump
$ErrorActionPreference = "Stop"

$container = "germany-assist-db"
$name = "pages-$(Get-Date -Format 'yyyy-MM-dd').dump"
$target = Join-Path "_inbox" $name

if (Test-Path $target) {
  Write-Host "$target exists already; rename or move it first."
  exit 1
}

# -Fc: compressed custom format (what pg_restore reads). Only these three tables, only rows.
docker exec $container pg_dump -U germany_assist -d germany_assist --data-only -Fc `
  -t page -t page_version -t page_link -f /tmp/pages-backup.dump
if ($LASTEXITCODE -ne 0) { throw "pg_dump failed" }
docker cp "${container}:/tmp/pages-backup.dump" $target
if ($LASTEXITCODE -ne 0) { throw "copying the dump out of the container failed" }
docker exec $container rm /tmp/pages-backup.dump

$size = [math]::Round((Get-Item $target).Length / 1MB)
Write-Host "Backup written: $target ($size MB). Upload it to Google Drive; never commit it."
