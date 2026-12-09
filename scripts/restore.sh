
#!/usr/bin/env bash
set -Eeuo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

if [[ $# -ne 1 ]]; then
  echo "Usage: ./scripts/restore.sh backups/TIMESTAMP"
  exit 1
fi

BACKUP_DIR="$1"

# Allow relative paths from the project root
if [[ "$BACKUP_DIR" != /* ]]; then
  BACKUP_DIR="$ROOT_DIR/$BACKUP_DIR"
fi

# Validate backup files
for FILE in database.dump uploads.tar.gz .env; do
  if [[ ! -s "$BACKUP_DIR/$FILE" ]]; then
    echo "ERROR: Missing or empty backup file: $FILE"
    exit 1
  fi
done

echo "SelfPublish restore"
echo "Backup directory: $BACKUP_DIR"
echo ""

# Check backup integrity
if [[ -f "$BACKUP_DIR/SHA256SUMS" ]]; then
  echo "Checking backup integrity..."
  (
    cd "$BACKUP_DIR"
    sha256sum -c SHA256SUMS
  )
fi

echo ""
echo "WARNING: This will replace the configured PostgreSQL database."
echo "Existing files in the uploads volume will also be removed."
echo ""

read -r -p "Type RESTORE to continue: " CONFIRM

if [[ "$CONFIRM" != "RESTORE" ]]; then
  echo "Restore cancelled."
  exit 0
fi

# Restore environment file if needed
if [[ ! -f .env ]]; then
  cp "$BACKUP_DIR/.env" .env
  chmod 600 .env
  echo "Environment file restored."
else
  echo "Using existing .env file."
fi

# Start PostgreSQL
echo "Starting PostgreSQL..."
docker compose up -d database

# Wait for PostgreSQL
for i in {1..60}; do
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

# Drop and recreate the application database
echo "Recreating PostgreSQL database..."

docker compose exec -T database sh -c '
  dropdb --if-exists --force -U "$POSTGRES_USER" "$POSTGRES_DB"
  createdb -U "$POSTGRES_USER" "$POSTGRES_DB"
'

# Restore PostgreSQL
echo "Restoring PostgreSQL..."

docker compose exec -T database sh -c \
  'pg_restore -U "$POSTGRES_USER" -d "$POSTGRES_DB" --no-owner --no-privileges --exit-on-error' \
  < "$BACKUP_DIR/database.dump"

# Build backend image
docker compose build backend

# Restore uploads
echo "Restoring uploaded files..."

docker compose run --rm --no-deps -T \
  --entrypoint sh backend \
  -c 'find /app/uploads -mindepth 1 -maxdepth 1 -exec rm -rf -- {} + && tar xzf - -C /app/uploads' \
  < "$BACKUP_DIR/uploads.tar.gz"

# Start all services
echo "Starting all application services..."

docker compose up -d --build

echo ""
echo "=================================="
echo "RESTORE COMPLETED SUCCESSFULLY"
echo "=================================="

docker compose ps

echo ""
echo "Application logs:"
echo "docker compose logs -f"

