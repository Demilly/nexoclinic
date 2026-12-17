# NexoClínica — Backup e Restauração do PostgreSQL

## 1. Objetivos de Recuperação (Piloto Controlado)
- **RPO alvo**: 24 horas (backup diário automatizado) ou 6 horas (cron a cada 6h).
- **RTO alvo**: < 30 minutos para restauração completa em banco limpo.
- **Retenção padrão**: 14 dias configurável via `BACKUP_RETENCAO_DIAS`.

## 2. Scripts Disponíveis
- `scripts/backup/backup-postgres.sh`: executa `pg_dump -Fc`, cifra com AES-256-CBC PBKDF2 (`BACKUP_ENCRYPTION_KEY`), gera checksum SHA-256, separa por ambiente (`homologacao` / `producao`) e aplica retenção.
- `scripts/backup/validar-backup.sh`: confere SHA-256, decifra temporariamente e valida o catálogo com `pg_restore --list`.
- `scripts/backup/restore-postgres.sh`: exige confirmação explícita (`CONFIRMAR_RESTORE=SIM`), bloqueia produção sem `FORCAR_PRODUCAO=EU_ASSUMO_O_RISCO` e suporta restauração em banco temporário isolado.

## 3. Execução Local (Homologação)
```bash
export BACKUP_ENCRYPTION_KEY="<segredo-32-bytes>"
export BACKUP_DIR="/var/backups/nexoclinica"
./scripts/backup/backup-postgres.sh
./scripts/backup/validar-backup.sh /var/backups/nexoclinica/homologacao/<arquivo>.dump.enc
CONFIRMAR_RESTORE=SIM ./scripts/backup/restore-postgres.sh <arquivo>.dump.enc nexoclinica_restore_tmp
```

## 4. Armazenamento Externo (Pendente para Produção)
- Em produção, configurar cópia automática dos arquivos `.dump.enc` e `.sha256` para bucket externo (ex.: Cloudflare R2 / S3) com credencial exclusiva de backup (nunca compartilhar chave com o NexoFisc) e agendar teste mensal de restauração em banco temporário.
