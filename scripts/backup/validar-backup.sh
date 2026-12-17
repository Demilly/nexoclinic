#!/usr/bin/env bash
set -euo pipefail

# Valida integridade SHA-256 e estrutura pg_restore --list de um backup cifrado
ARQUIVO="${1:-}"
PG_SERVICE="${PG_COMPOSE_SERVICE:-postgres}"

if [[ -z "${ARQUIVO}" || ! -f "${ARQUIVO}" ]]; then
  echo "Uso: BACKUP_ENCRYPTION_KEY=... $0 <arquivo.dump.enc>" >&2
  exit 1
fi

if [[ -z "${BACKUP_ENCRYPTION_KEY:-}" ]]; then
  echo "ERRO: defina BACKUP_ENCRYPTION_KEY no ambiente." >&2
  exit 1
fi

if [[ -f "${ARQUIVO}.sha256" ]]; then
  shasum -a 256 -c "${ARQUIVO}.sha256" >/dev/null
fi

TMP_DUMP="$(mktemp /tmp/nexoclinica_validar_XXXXXX.dump)"
trap 'rm -f "${TMP_DUMP}"' EXIT

openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 \
  -in "${ARQUIVO}" \
  -out "${TMP_DUMP}" \
  -pass env:BACKUP_ENCRYPTION_KEY

LINHAS="$(docker compose exec -T "${PG_SERVICE}" pg_restore --list < "${TMP_DUMP}" | wc -l | tr -d ' ')"
if [[ "${LINHAS}" -lt 5 ]]; then
  echo "ERRO: arquivo de backup inválido ou vazio." >&2
  exit 1
fi

echo "{\"evento\":\"backup_validado_ok\",\"arquivo\":\"${ARQUIVO}\",\"objetosListados\":${LINHAS}}"
