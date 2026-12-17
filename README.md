# NexoClínica

Gestão inteligente de clínicas e atendimentos — Next.js 15 (App Router), TypeScript, Prisma, PostgreSQL 16 e Tailwind CSS.

## Módulos incluídos
- Autenticação (JWT HttpOnly + bcryptjs) e isolamento multi-tenant (`clinicaId`)
- Visão geral, Agenda, Atendimentos (Check-in → Concluído), Pacientes e Profissionais
- Prontuário eletrônico multi-especialidade (`JSONB`), Tratamentos e Pacotes
- Financeiro (receitas, despesas, baixas) e Produtos/Estoque
- Central Fiscal preparada para integração via API com o NexoFisc
- Relatórios com exportação CSV e Configurações de Especialidades

## Como rodar localmente

```bash
cp .env.example .env
docker compose up -d --wait
npm install
npm run db:push && npm run db:seed
npm run dev
```

Acesse `http://localhost:3001/login` (`renata@clinica.com.br` / `123456`).
