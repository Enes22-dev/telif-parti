#!/bin/sh
set -eu
umask 077
root=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
cd "$root"
command -v docker >/dev/null 2>&1 || { echo 'Install Docker Engine and Compose first.' >&2; exit 1; }
docker compose version >/dev/null
compose() { docker compose --env-file deploy/.env -f deploy/compose.yml "$@"; }
case "${1:-}" in
  init)
    [ "$#" -ge 4 ] && [ "$#" -le 5 ] || { echo 'Usage: sh deploy/vds.sh init public.domain admin.domain acme@email [--preview]' >&2; exit 1; }
    shift
    docker run --rm --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace" -w /workspace node:24-bookworm-slim node deploy/init.mjs "$@"
    ;;
  check)
    compose config --quiet
    docker info >/dev/null
    docker run --rm --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" -w /workspace node:24-bookworm-slim node deploy/province-config.mjs
    for key in db_owner db_app totp_key participation_key redis_password proxy_key audit_key social_key social_db; do
      [ -f "deploy/secrets/$key" ] || { echo "Missing secret file: $key" >&2; exit 1; }
    done
    echo 'Configuration and Docker checks passed. DNS/TLS/application readiness not yet verified.'
    ;;
  up)
    sh deploy/vds.sh check
    compose pull postgres redis proxy
    compose --profile tools build --pull web admin migrate
    compose up -d --wait postgres redis
    compose run --rm migrate
    compose run --rm -T migrate node deploy/container.mjs operator check-schema
    compose exec -T postgres psql -v ON_ERROR_STOP=1 -U cem_migrator -d cem < deploy/grants.sql
    compose up -d --wait web admin proxy
    echo 'Containers started. Verify the two HTTPS domains and the remaining product readiness checks.'
    ;;
  check-schema)
    [ "$#" -eq 1 ] || { echo 'Usage: sh deploy/vds.sh check-schema (no arguments).' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator check-schema
    ;;
  status) compose ps ;;
  check-public)
    [ "$#" -eq 1 ] || { echo 'Usage: sh deploy/vds.sh check-public (no arguments).' >&2; exit 1; }
    compose run --rm -T --no-deps --read-only --entrypoint node web check-public.mjs
    ;;
  check-admin)
    [ "$#" -eq 1 ] || { echo 'Usage: sh deploy/vds.sh check-admin (no account or secret arguments).' >&2; exit 1; }
    compose run --rm -T --no-deps check-admin
    ;;
  configure-mail)
    [ "$#" -eq 1 ] || { echo 'Supply SMTP configuration JSON through stdin, not command arguments.' >&2; exit 1; }
    docker run --rm -i --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" --mount "type=bind,src=$root/deploy/secrets,dst=/workspace/deploy/secrets" -w /workspace node:24-bookworm-slim node deploy/configure-mail.mjs
    ;;
  invite-admin)
    [ "$#" -eq 1 ] || { echo 'Supply the pending administrator email through stdin.' >&2; exit 1; }
    compose run --rm -T --no-deps invite-admin
    ;;
  province-readiness)
    [ "$#" -eq 1 ] || { echo 'Supply readiness JSON through stdin.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator province-readiness
    ;;
  seed-provinces) compose run --rm -T migrate node deploy/container.mjs operator seed-provinces ;;
  bootstrap-admin)
    [ "$#" -eq 1 ] || { echo 'Supply the administrator email through stdin, not command arguments.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator bootstrap-admin
    ;;
  change-grants)
    [ "$#" -eq 1 ] || { echo 'Supply explicit grant JSON through stdin.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator change-grants
    ;;
  create-admin)
    [ "$#" -eq 1 ] || { echo 'Supply administrator JSON with explicit scopes and permissions through stdin.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator create-admin
    ;;
  disable-admin)
    [ "$#" -eq 1 ] || { echo 'Supply the departing administrator email through stdin.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator disable-admin
    ;;
  restart-enrollment)
    [ "$#" -eq 1 ] || { echo 'Supply the unfinished administrator email through stdin.' >&2; exit 1; }
    compose run --rm -T migrate node deploy/container.mjs operator restart-enrollment
    ;;
  backup)
    [ "$#" -eq 1 ] || { echo 'Usage: sh deploy/vds.sh backup (no arguments).' >&2; exit 1; }
    mkdir -p deploy/backups
    [ ! -L deploy/backups ] || { echo 'Backup directory must not be a symlink.' >&2; exit 1; }
    mkdir deploy/backups/.backup-lock 2>/dev/null || { echo 'Another backup is running or its lock needs operator inspection.' >&2; exit 1; }
    trap 'rmdir deploy/backups/.backup-lock' EXIT
    timestamp=$(date -u +%Y%m%dT%H%M%SZ)
    for extension in dump media.tar documents.tar manifest.json dump.partial media.tar.partial documents.tar.partial; do
      [ ! -e "deploy/backups/$timestamp.$extension" ] && [ ! -L "deploy/backups/$timestamp.$extension" ] || { echo 'Backup timestamp already exists.' >&2; exit 1; }
    done
    temporary="deploy/backups/$timestamp.dump.partial"
    media_temporary="deploy/backups/$timestamp.media.tar.partial"
    documents_temporary="deploy/backups/$timestamp.documents.tar.partial"
    admin_state=$(compose ps --all --format '{{.State}}' admin)
    case "$admin_state" in
      running|created|exited|'') ;;
      *) echo 'Admin state is ambiguous or transitional. Inspect it before backup.' >&2; exit 1 ;;
    esac
    restore_backup_admin() {
      if [ "$admin_state" = running ]; then compose start admin >/dev/null; fi
    }
    cleanup_backup() {
      backup_status=$?
      trap - EXIT HUP INT TERM
      rm -f -- "$temporary" "$media_temporary" "$documents_temporary" || backup_status=1
      restore_backup_admin || { echo 'Admin could not be restarted. Operator intervention required.' >&2; backup_status=1; }
      rmdir deploy/backups/.backup-lock || backup_status=1
      exit "$backup_status"
    }
    # Pause writes so DB references and disk files belong to the same backup window.
    trap cleanup_backup EXIT
    trap 'exit 1' HUP INT TERM
    if [ "$admin_state" = running ]; then compose stop admin; fi
    compose exec -T postgres pg_dump -U cem_migrator -d cem -Fc > "$temporary"
    compose run --rm --no-deps -T --entrypoint tar admin --format=ustar -C /app/media -cf - . > "$media_temporary"
    compose run --rm --no-deps -T --entrypoint tar admin --format=ustar -C /app/documents -cf - . > "$documents_temporary"
    mv -- "$media_temporary" "deploy/backups/$timestamp.media.tar"
    mv -- "$documents_temporary" "deploy/backups/$timestamp.documents.tar"
    mv -- "$temporary" "deploy/backups/$timestamp.dump"
    # Restore once; a failed restart must not be silently retried by the exit trap.
    trap 'rmdir deploy/backups/.backup-lock' EXIT
    restore_backup_admin || { echo 'Admin could not be restarted. Operator intervention required.' >&2; exit 1; }
    trap 'rmdir deploy/backups/.backup-lock' EXIT
    trap - HUP INT TERM
    compose exec -T postgres pg_restore --list < "deploy/backups/$timestamp.dump" >/dev/null
    docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" --mount "type=bind,src=$root/deploy/backups,dst=/workspace/deploy/backups" -w /workspace node:24-bookworm-slim node deploy/backup-verify.mjs create "$timestamp"
    echo "Database, media, documents and integrity manifest created: deploy/backups/$timestamp.*. Keep all four together and copy securely off the VDS. Restore has not been tested."
    ;;
  verify-backup)
    [ "$#" -eq 2 ] || { echo 'Usage: sh deploy/vds.sh verify-backup YYYYMMDDTHHMMSSZ' >&2; exit 1; }
    case "$2" in
      [0-9][0-9][0-9][0-9][0-9][0-9][0-9][0-9]T[0-9][0-9][0-9][0-9][0-9][0-9]Z) ;;
      *) echo 'Invalid backup timestamp. Use YYYYMMDDTHHMMSSZ.' >&2; exit 1 ;;
    esac
    docker run --rm --network none --read-only --cap-drop ALL --security-opt no-new-privileges --user "$(id -u):$(id -g)" --mount "type=bind,src=$root,dst=/workspace,readonly" -w /workspace node:24-bookworm-slim node deploy/backup-verify.mjs verify "$2"
    compose exec -T postgres pg_restore --list < "deploy/backups/$2.dump" >/dev/null
    echo 'PostgreSQL archive inventory is readable. A full restore rehearsal is still required.'
    ;;
  rehearse-restore)
    [ "$#" -ge 3 ] && [ "$#" -le 4 ] || { echo 'Usage: sh deploy/vds.sh rehearse-restore timestamp --trusted-own-backup [tmpfs-MiB]' >&2; exit 1; }
    shift
    sh deploy/rehearse-restore.sh "$@"
    ;;
  *) echo 'Commands: init, check, check-schema, check-public, check-admin, up, status, backup, verify-backup, rehearse-restore, seed-provinces, bootstrap-admin, create-admin, disable-admin, configure-mail, invite-admin, restart-enrollment, change-grants, province-readiness' >&2; exit 1 ;;
esac
