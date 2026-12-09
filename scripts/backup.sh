#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

TIMESTAMP="$(date +%Y%m%d_%H%M%S)"
BACKUP_DIR="$ROOT_DIR/backups/$TIMESTAMP"

mkdir -p "$BACKUP_DIR"
chmod 700 "$BACKUP_DIR"

echo "Starting SelfPublish backup..."

# Check Docker Compose
docker compose version >/dev/null

# Check environment configuration
if [[ ! -f .env ]]; then
  echo "ERROR: .env file not found"
  exit 1
fi

# Save environment configuration securely
cp .env "$BACKUP_DIR/.env"
chmod 600 "$BACKUP_DIR/.env"

# Start PostgreSQL
echo "Starting PostgreSQL..."
docker compose up -d database

# Wait for PostgreSQL health
echo "Waiting for PostgreSQL..."

for i in {1..60}; do
  STATUS="$(docker compose ps --format json database 2>/dev/null || true)"

  if docker compose exec -T database sh -c \
    'pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB"' \
    >/dev/null 2>&1; then
    break
  fi

  if [[ "$i" -eq 60 ]]; then
    echo "ERROR: PostgreSQL did not become ready"
    exit 1
  fi

  sleep 2
done

# Backup PostgreSQL
echo "Backing up PostgreSQL..."

docker compose exec -T database sh -c \
  'pg_dump -U "$POSTGRES_USER" -d "$POSTGRES_DB" -Fc' \
  > "$BACKUP_DIR/database.dump"

# Verify backup
if [[ ! -s "$BACKUP_DIR/database.dump" ]]; then
  echo "ERROR: Database backup is empty"
  exit 1
fi

# Build backend image for temporary volume access
docker compose build backend

# Backup uploaded files from book_uploads volume
echo "Backing up uploaded files..."

docker compose run --rm --no-deps -T \
  --entrypoint sh backend \
  -c 'tar czf - -C /app/uploads .' \
  > "$BACKUP_DIR/uploads.tar.gz"

if [[ ! -s "$BACKUP_DIR/uploads.tar.gz" ]]; then
  echo "ERROR: Upload backup is empty"
  exit 1
fi

# Create checksums
(
  cd "$BACKUP_DIR"
  sha256sum database.dump uploads.tar.gz > SHA256SUMS
)

echo ""
echo "=================================="
echo "BACKUP COMPLETED SUCCESSFULLY"
echo "=================================="
echo "Location: $BACKUP_DIR"
echo ""
ls -lh "$BACKUP_DIR"
