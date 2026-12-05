#!/bin/sh
set -eu
umask 077
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
[ "$#" -ge 2 ] && [ "$#" -le 3 ] || { echo 'Usage: rehearse-restore timestamp --trusted-own-backup [tmpfs-MiB]' >&2; exit 1; }
stem=$1
[ "$2" = '--trusted-own-backup' ] || { echo 'Only a trusted backup produced by this project may be rehearsed.' >&2; exit 1; }
case "$stem" in
  [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) ;;
  *) echo 'Invalid backup timestamp.' >&2; exit 1 ;;
esac
capacity=${3:-512}
case "$capacity" in [0-9][0-9][0-9]|[0-9][0-9][0-9][0-9]) ;; *) echo 'Invalid temporary capacity.' >&2; exit 1 ;; esac
[ "$capacity" -ge 256 ] && [ "$capacity" -le 8192 ] || { echo 'Temporary capacity must be 256 to 8192 MiB.' >&2; exit 1; }
memory=$((capacity + 256))
command -v timeout >/dev/null 2>&1 || { echo 'GNU timeout is required on the Ubuntu VDS.' >&2; exit 1; }
compose() { docker compose --env-file deploy/.env -f deploy/compose.yml "$@"; }
# Verify source before starting a database. No production secret is mounted.
docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" -w /workspace node:24-bookworm-slim node deploy/backup-verify.mjs verify "$stem" >/dev/null
image=$(compose images -q postgres)
case "$image" in sha256:*) image=${image#sha256:} ;; esac
case "$image" in ''|*[!a-f0-9]*) echo 'The deployed PostgreSQL image must already exist locally.' >&2; exit 1 ;; esac
[ "${#image}" -ge 12 ] && [ "${#image}" -le 64 ] || { echo 'Invalid PostgreSQL image identity.' >&2; exit 1; }
# Match the actual image's postgres uid/gid instead of assuming a distribution uid.
uid=$(docker run --rm --network none --read-only --cap-drop ALL --entrypoint id "$image" -u postgres)
gid=$(docker run --rm --network none --read-only --cap-drop ALL --entrypoint id "$image" -g postgres)
case "$uid:$gid" in *[!0-9:]*) echo 'Invalid database process identity.' >&2; exit 1 ;; esac
[ -n "$uid" ] && [ -n "$gid" ] && [ "$uid" -gt 0 ] && [ "$gid" -gt 0 ] || exit 1
container=''
temporary=$(mktemp -d "${TMPDIR:-/tmp}/cem-restore.XXXXXXXXXXXX")
cleanup() {
  cleanup_failed=0
  rm -f -- "$temporary/metadata.json" || cleanup_failed=1
  rmdir -- "$temporary" || cleanup_failed=1
  if [ -n "$container" ]; then
    docker rm -f -v "$container" >/dev/null 2>&1 || { echo 'Temporary rehearsal container cleanup failed; inspect the reported name.' >&2; echo "$container" >&2; cleanup_failed=1; }
  fi
  return "$cleanup_failed"
}
trap cleanup EXIT
trap 'exit 1' HUP INT TERM
# PostgreSQL18 stores its versioned PGDATA under /var/lib/postgresql.
# Random password is generated inside the temporary container, never a host argument.
candidate="cem-rehearsal-$(basename -- "$temporary")"
if docker container inspect "$candidate" >/dev/null 2>&1; then echo 'Temporary container name collision; existing container preserved.' >&2; exit 1; fi
# Assign before launch so cleanup also handles a lost docker run response.
container=$candidate
docker run -d --name "$container" --network none --read-only --log-driver none --cap-drop ALL --security-opt no-new-privileges --user "$uid:$gid" --pids-limit 256 --cpus 1 --memory "${memory}m" --memory-swap "${memory}m" --tmpfs "/var/lib/postgresql:rw,noexec,nosuid,size=${capacity}m,uid=$uid,gid=$gid" --tmpfs "/var/run/postgresql:rw,noexec,nosuid,size=16m,uid=$uid,gid=$gid" --tmpfs "/tmp:rw,noexec,nosuid,size=32m,uid=$uid,gid=$gid" -e POSTGRES_USER=cem_rehearsal -e POSTGRES_DB=cem_rehearsal -e POSTGRES_PASSWORD_FILE=/tmp/rehearsal-password -e 'POSTGRES_INITDB_ARGS=--auth-local=scram-sha-256 --auth-host=scram-sha-256' --entrypoint sh "$image" -c 'umask 077; head -c 32 /dev/urandom | base64 > /tmp/rehearsal-password; exec docker-entrypoint.sh postgres -c listen_addresses= -c log_min_error_statement=PANIC' >/dev/null
attempt=0
until docker exec "$container" pg_isready -U cem_rehearsal -d cem_rehearsal >/dev/null 2>&1; do
  attempt=$((attempt + 1)); [ "$attempt" -lt 30 ] || { echo 'Temporary database did not become ready; no production service was changed.' >&2; exit 1; }
  sleep 2
done
if ! timeout 600 docker exec -i "$container" sh -c 'export PGPASSWORD="$(cat /tmp/rehearsal-password)"; exec pg_restore --username=cem_rehearsal --dbname=cem_rehearsal --no-owner --no-privileges --single-transaction --exit-on-error' < "deploy/backups/$stem.dump" >/dev/null 2>&1; then
  echo 'Isolated restore failed or exceeded ten minutes. Source backup and production were preserved.' >&2; exit 1
fi
# This query revokes access only in the disposable copy and exports UUID/hash/byte metadata.
# The comparator checks format2, so old backups cannot be reported as a full rehearsal.
# A private bounded temporary file preserves the producer exit status without
# unbounded shell command substitution or relying on a POSIX pipeline status.
(ulimit -f 65536; timeout 120 docker exec -i "$container" sh -c 'export PGPASSWORD="$(cat /tmp/rehearsal-password)"; exec psql --username=cem_rehearsal --dbname=cem_rehearsal -X -qAt -v ON_ERROR_STOP=1' < deploy/rehearsal.sql > "$temporary/metadata.json" 2>/dev/null) || { echo 'Rehearsal schema or access-invalidation check failed.' >&2; exit 1; }
docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" -w /workspace node:24-bookworm-slim node deploy/restore-compare.mjs "$stem" < "$temporary/metadata.json"
trap - EXIT HUP INT TERM
cleanup || exit 1
echo 'Isolated DB/data/file rehearsal passed and temporary container removed. This is not a production restore or application login test.'
