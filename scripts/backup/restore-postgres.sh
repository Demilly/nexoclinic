#!/usr/bin/env bash
set -euo pipefail

# Restauração controlada e segura do PostgreSQL NexoClínica
ARQUIVO="${1:-}"
DESTINO_DB="${2:-}"
AMBIENTE="${BACKUP_AMBIENTE:-homologacao}"
PG_SERVICE="${PG_COMPOSE_SERVICE:-postgres}"
PG_USER="${POSTGRES_USER:-nexoclinica}"

if [[ -z "${ARQUIVO}" || -z "${DESTINO_DB}" || ! -f "${ARQUIVO}" ]]; then
  echo "Uso: BACKUP_ENCRYPTION_KEY=... CONFIRMAR_RESTORE=SIM $0 <arquivo.dump.enc> <banco_destino>" >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERRO: defina BACKUP_ENCRYPTION_KEY no ambiente." >&2
  exit 1
fi

if [[ "${AMBIENTE}" == "producao" && "${FORCAR_PRODUCAO:-}" != "EU_ASSUMO_O_RISCO" ]]; then
  echo "BLOQUEADO: restauração em produção exige FORCAR_PRODUCAO=EU_ASSUMO_O_RISCO." >&2
  exit 1
fi

echo "Banco de destino: ${DESTINO_DB} (ambiente=${AMBIENTE})"
if [[ "${CONFIRMAR_RESTORE:-}" != "SIM" ]]; then
  read -r -p "Digite 'RESTAURAR ${DESTINO_DB}' para confirmar: " RESP
  if [[ "${RESP}" != "RESTAURAR ${DESTINO_DB}" ]]; then
    echo "Restauração cancelada pelo operador." >&2
    exit 1
  fi
fi

if [[ -f "${ARQUIVO}.sha256" ]]; then
  shasum -a 256 -c "${ARQUIVO}.sha256" >/dev/null
fi

TMP_DUMP="$(mktemp /tmp/nexoclinica_restore_XXXXXX.dump)"
trap 'rm -f "${TMP_DUMP}"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "${ARQUIVO}" \
  -out "${TMP_DUMP}" \
  -pass env:BACKUP_ENCRYPTION_KEY

docker compose exec -T "${PG_SERVICE}" psql -U "${PG_USER}" -d postgres -c "CREATE DATABASE \"${DESTINO_DB}\";" 2>/dev/null || true
docker compose exec -T "${PG_SERVICE}" pg_restore -U "${PG_USER}" -d "${DESTINO_DB}" --clean --if-exists --no-owner --no-acl < "${TMP_DUMP}"

TABELAS="$(docker compose exec -T "${PG_SERVICE}" psql -U "${PG_USER}" -d "${DESTINO_DB}" -tAc "SELECT count(*) FROM pg_tables WHERE schemaname='public';")"
echo "{\"evento\":\"restore_postgres_ok\",\"bancoDestino\":\"${DESTINO_DB}\",\"tabelasRestauradas\":${TABELAS}}"
