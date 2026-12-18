#!/usr/bin/env bash
# Test only on a temporary directory with fake dump clients. No database or real config access.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
base=$(mktemp -d); trap 'rm -rf -- "$base"' EXIT
export HOME="$base/home"; mkdir -m 700 "$HOME" "$base/bin"
export PATH="$base/bin:$PATH"
printf '[client]\nuser=fake\npassword=fake\n' > "$HOME/.viratask-db.cnf"; chmod 600 "$HOME/.viratask-db.cnf"
cat > "$base/bin/mariadb-dump" <<'DUMP'
#!/usr/bin/env bash
[[ $1 == --defaults-extra-file=* ]] || exit 4
[[ ${!#} == test_database ]] || exit 5
[[ ${FAKE_FAIL:-0} == 0 ]] || { echo 'bad partial'; exit 3; }
if [[ ${FAKE_EMPTY:-0} == 1 ]]; then exit 0; fi
printf 'CREATE TABLE `users` (\n  `id` int\n);\nINSERT INTO `users` VALUES (1);\n'
DUMP
chmod 700 "$base/bin/mariadb-dump"
bash "$root/tools/backup-database.sh" test_database
cd "$HOME/.viratask-backups"
[[ $(find . -name '*.sql.gz'|wc -l) == 1 ]]
[[ $(find . -name '*.sha256'|wc -l) == 1 ]]
sha256sum -c ./*.sha256
gzip -t ./*.sql.gz
[[ $(stat -c '%a' ./*.sql.gz) == 600 ]]
[[ $(stat -c '%a' ./*.sha256) == 600 ]]
if FAKE_FAIL=1 bash "$root/tools/backup-database.sh" test_database; then echo 'Failed dump unexpectedly succeeded' >&2; exit 1; fi
if FAKE_EMPTY=1 bash "$root/tools/backup-database.sh" test_database; then echo 'Empty dump unexpectedly succeeded' >&2; exit 1; fi
[[ $(find . -name '*.sql.gz'|wc -l) == 1 ]]
[[ $(find . -name '.dump.*' -o -name '.sha.*'|wc -l) == 0 ]]
chmod 644 "$HOME/.viratask-db.cnf"
if bash "$root/tools/backup-database.sh" test_database; then echo 'Unsafe permissions accepted' >&2; exit 1; fi
printf 'Backup automation tests passed (checksum, private permissions, failure cleanup, empty dump rejection).\n'
