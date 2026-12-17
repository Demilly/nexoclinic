#!/usr/bin/env bash
set -euo pipefail

# Backup consistente e cifrado do PostgreSQL NexoClínica (pg_dump -Fc + AES-256-CBC PBKDF2)
AMBIENTE="${BACKUP_AMBIENTE:-homologacao}"
DESTINO_BASE="${BACKUP_DIR:-/tmp/nexoclinica-backups}"
RETENCAO_DIAS="${BACKUP_RETENCAO_DIAS:-14}"
PG_SERVICE="${PG_COMPOSE_SERVICE:-postgres}"
PG_USER="${POSTGRES_USER:-nexoclinica}"
PG_DB="${POSTGRES_DB:-nexoclinica}"

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERRO: defina BACKUP_ENCRYPTION_KEY no ambiente (nunca hardcoded)." >&2
  exit 1
fi

DIR_SAIDA="${DESTINO_BASE}/${AMBIENTE}"
mkdir -p "${DIR_SAIDA}"
chmod 700 "${DIR_SAIDA}"

TS="$(date -u +%Y%m%dT%H%M%SZ)"
ARQ_TMP="$(mktemp "${DIR_SAIDA}/.dump_${TS}_XXXXXX.dump")"
ARQ_FINAL="${DIR_SAIDA}/nexoclinica_${AMBIENTE}_${TS}.dump.enc"
ARQ_SHA="${ARQ_FINAL}.sha256"

trap 'rm -f "${ARQ_TMP}"' EXIT

INICIO_SEG="$(date +%s)"
docker compose exec -T "${PG_SERVICE}" pg_dump -U "${PG_USER}" -d "${PG_DB}" -Fc --no-owner --no-acl > "${ARQ_TMP}"

openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt \
  -in "${ARQ_TMP}" \
  -out "${ARQ_FINAL}" \
  -pass env:BACKUP_ENCRYPTION_KEY

chmod 600 "${ARQ_FINAL}"
shasum -a 256 "${ARQ_FINAL}" > "${ARQ_SHA}"
rm -f "${ARQ_TMP}"

# Retenção configurável
find "${DIR_SAIDA}" -type f -name "nexoclinica_${AMBIENTE}_*.dump.enc*" -mtime "+${RETENCAO_DIAS}" -delete 2>/dev/null || true

FIM_SEG="$(date +%s)"
DURACAO="$((FIM_SEG - INICIO_SEG))"
TAMANHO_BYTES="$(wc -c < "${ARQ_FINAL}" | tr -d ' ')"

echo "{\"evento\":\"backup_postgres_ok\",\"ambiente\":\"${AMBIENTE}\",\"arquivo\":\"${ARQ_FINAL}\",\"tamanhoBytes\":${TAMANHO_BYTES},\"duracaoSeg\":${DURACAO},\"dataUtc\":\"${TS}\"}"
