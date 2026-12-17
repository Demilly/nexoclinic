# NexoClínica — Segurança, LGPD, Rotação de Segredos e Implantação

## 1. Variáveis de Ambiente Obrigatórias
- `DATABASE_URL`: string de conexão PostgreSQL 16.
- `SESSION_SECRET`: mínimo 32 caracteres (`openssl rand -base64 48`). Sem fallback em produção; a chave legada comprometida é bloqueada no código.
- `FISCAL_ENCRYPTION_KEY`: exatamente 32 bytes em base64 (`openssl rand -base64 32`) para AES-256-GCM das credenciais fiscais por clínica.
- `BACKUP_ENCRYPTION_KEY`: segredo independente para criptografia AES-256-CBC PBKDF2 dos backups `pg_dump`.
- `NODE_ENV=production`: ativa `Secure` nos cookies HttpOnly.

## 2. Isolamento Multi-Tenant e RBAC
- Todas as 34 APIs e páginas SSR validam `sessao.clinicaId` e ownership de FKs (`validarPertenceClinica`).
- Matriz RBAC: `GESTOR`, `PROFISSIONAL` (vínculo obrigatório com `profissionalId`, sem fallback aberto), `RECEPCAO`, `FINANCEIRO`.
- Dados financeiros não são consultados nem serializados no SSR de `/` e `/relatorios` para papéis sem `financeiro:ler` / `relatorios:financeiro`.

## 3. Auditoria LGPD e Retenção
- Prontuários são carregados **sob demanda** via `GET /api/prontuarios?pacienteId=...`, gravando `PRONTUARIO_VISUALIZAR` em `AuditoriaAcesso` no servidor (zero prontuário no payload inicial SSR).
- `AuditoriaAcesso` possui `onDelete: Restrict` na relação com `Clinica`, impedindo deleção em cascata.
- Expurgo operacional em lotes: `node scripts/manutencao/expurgo-operacional.mjs` remove apenas `Sessao` expirada/revogada (>30 dias) e `RateLimitBucket` vencidos, **nunca** `AuditoriaAcesso` ou prontuários.

## 4. Implantação de Migrations (Produção)
Nunca use `prisma db push` em ambientes com dados reais:
```bash
npx prisma migrate deploy
npx prisma generate
npm run build
```

## 5. Homologação Fiscal NexoFisc
1. Acesse `Configurações → Integrações (NexoFisc)` como `GESTOR`.
2. Cadastre a URL de homologação, a API Key (`nfx_...`) e o Segredo HMAC de webhook (cifrados via AES-256-GCM).
3. Envie um documento de teste na Central Fiscal e valide consulta de status (`/api/fiscal/[id]/status`) e webhook (`/api/webhooks/nexofisc`).
