# NexoClínica — Mapa de Contexto (leitura rápida para economia de tokens)

## Stack
- **Framework**: Next.js 15 (App Router) + React 19 + TypeScript strict
- **Banco**: PostgreSQL 16 (porta local `5434`, Docker) + Prisma 6 (`prisma/schema.prisma`)
- **Estilo**: Tailwind CSS v4 + `lucide-react` (arquivos pequenos, 100–250 linhas por componente/tela)
- **Auth**: Cookie HttpOnly assinado com JWT (`jose`) + `bcryptjs` (`src/lib/auth.ts`)
- **Porta dev**: `http://localhost:3001`

## Identidade Visual (Protótipo NexoClínica)
- Sidebar escura: `#0B241E` (item ativo `#144437`, texto `#E6F2EE`)
- Primária (botões/ações): `#0F7659` (hover `#0B5E46`)
- Fundo da área principal: `#F6F8F7`
- Cards: `#FFFFFF`, borda `#E5EAE8`, raio `12px`
- Badges semânticos: verde (`#E6F6EF`/`#0F7659`), azul (`#E8F1FD`/`#1D5FD1`), roxo (`#F1EAFF`/`#6D3BD1`), laranja (`#FFF1E6`/`#C2590A`), vermelho (`#FEECEC`/`#C62828`), cinza (`#F1F4F3`/`#52635D`)

## Regras Arquiteturais
1. **Multi-tenant estrito**: toda query no Prisma filtra por `clinicaId` obtido de `obterSessaoObrigatoria()`.
2. **Sem arquivos gigantes**: máximo ~250 linhas por arquivo; reutilizar `src/components/ui/*` (`KpiCard`, `StatusBadge`, `PageHeader`, `DataTable`).
3. **Prontuário multi-especialidade**: dados clínicos específicos ficam em `ProntuarioRegistro.dadosClinicos` (`Json`).
4. **Valores monetários**: sempre armazenados em **centavos (`Int`)** no Postgres e formatados via `formatarMoeda()` (`src/lib/format.ts`).
5. **Integração Fiscal**: tabela `DocumentoFiscal` espelha documentos emitidos via API do **NexoFisc**.

## Blocos de Desenvolvimento (100% Concluídos)
- **Bloco 1 (Concluído)**: Docker/Postgres + Schema completo (14 modelos) + Seed + Auth JWT + Layout base + Configurações/Especialidades + Visão Geral
- **Bloco 2 (Concluído)**: Pacientes + Profissionais (horários interativos e comissões)
- **Bloco 3 (Concluído)**: Agenda + Atendimentos (fluxo Check-in → Concluído / Falta com baixa automática de sessão no pacote)
- **Bloco 4 (Concluído)**: Prontuários (`JSONB` por especialidade) + Tratamentos/Pacotes (grade de sessões)
- **Bloco 5 (Concluído)**: Financeiro (receitas, despesas, baixas) + Produtos e Estoque (alertas mínimo + movimentação transacional)
- **Bloco 6 (Concluído)**: Central Fiscal (integração API NexoFisc) + Relatórios (exportação CSV real do Postgres)
