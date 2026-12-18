#!/usr/bin/env bash
# Run from CLI/cron only. The client option file and dumps live outside the web root.
# Usage: bash tools/backup-database.sh DATABASE_NAME
set -euo pipefail
umask 077
if [[ $# != 1 || ! "$1" =~ ^[A-Za-z0-9_]+$ ]]; then
  echo 'Usage: backup-database.sh DATABASE_NAME' >&2; exit 2
fi
database=$1
: "${HOME:?HOME must point to the hosting account home directory}"
home=$(realpath -e -- "$HOME")
[[ -d "$home" && "$home" != / ]] || { echo 'Invalid account home' >&2; exit 2; }
credentials="$home/.viratask-db.cnf"
backup_dir="$home/.viratask-backups"
# Do not follow symlinks that could expose credentials or put a dump in public_html.
[[ -f "$credentials" && ! -L "$credentials" && -O "$credentials" ]] || { echo 'Private database option file is missing or unsafe' >&2; exit 2; }
[[ $(stat -c '%a' -- "$credentials") == 600 ]] || { echo 'Database option file must have mode 600' >&2; exit 2; }
[[ ! -L "$backup_dir" ]] || { echo 'Backup directory must not be a symlink' >&2; exit 2; }
mkdir -p -m 700 -- "$backup_dir"
[[ -d "$backup_dir" && -O "$backup_dir" && $(stat -c '%a' -- "$backup_dir") == 700 ]] || { echo 'Backup directory must be owned by this account with mode 700' >&2; exit 2; }
if command -v mariadb-dump >/dev/null; then dump=$(command -v mariadb-dump)
elif command -v mysqldump >/dev/null; then dump=$(command -v mysqldump)
else echo 'No MariaDB/MySQL dump client is available' >&2; exit 2; fi
command -v flock >/dev/null || { echo 'flock is required' >&2; exit 2; }
exec 9>"$backup_dir/.backup.lock"
flock -n 9 || { echo 'Another backup is running; skipped' >&2; exit 1; }
# Use a unique filename and a hidden temporary file. The database password is never an argument.
name="${database}-$(date -u +%Y%m%dT%H%M%SZ)-$$.sql.gz"
partial=$(mktemp -- "$backup_dir/.dump.XXXXXXXX")
checksum=$(mktemp -- "$backup_dir/.sha.XXXXXXXX")
trap 'rm -f -- "$partial" "$checksum"' EXIT
# A successful dump, complete gzip stream and checksum are required before publication.
# --skip-add-drop-table makes accidental restore less destructive; restore only to a fresh test DB.
"$dump" --defaults-extra-file="$credentials" --single-transaction --quick --skip-lock-tables --no-tablespaces --skip-add-drop-table --default-character-set=utf8mb4 "$database" | gzip -c > "$partial"
[[ -s "$partial" ]] || { echo 'Empty backup' >&2; exit 1; }
gzip -t -- "$partial"
# Reject a successful but empty/non-SQL stream: this application must have the users table.
# Reading the entire stream avoids SIGPIPE and verifies the gzip stream under pipefail.
gzip -dc -- "$partial" | awk '/^CREATE TABLE (`users`|users)[[:space:]]*\(/ { found=1 } END { exit !found }'
hash=$(sha256sum -- "$partial" | awk '{print $1}')
printf '%s  %s\n' "$hash" "$name" > "$checksum"
chmod 600 -- "$partial" "$checksum"
mv -- "$partial" "$backup_dir/$name"
mv -- "$checksum" "$backup_dir/$name.sha256"
# Deliberately never delete older backups. Configure retention only after restore testing.
printf 'Backup completed: %s (%s bytes)\n' "$name" "$(stat -c '%s' -- "$backup_dir/$name")"
