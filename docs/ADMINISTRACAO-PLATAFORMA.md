# Administração da Plataforma — NexoClínica (`SUPER_ADMIN`)

Este guia descreve como iniciar o projeto, provisionar a conta inicial do proprietário (`SUPER_ADMIN`), realizar o primeiro acesso com troca obrigatória de senha, cadastrar clínicas com identidade visual e gerenciar usuários e segurança da plataforma.

> **Segurança:** Nenhuma senha real ou provisória é armazenada no código-fonte, em migrations, em `.env` ou nesta documentação.

---

## 1. Como iniciar o projeto

1. Certifique-se de que o PostgreSQL está ativo (`docker compose up -d` ou instância configurada em `DATABASE_URL` no `.env`).
2. Aplique as migrations versionadas:
   ```bash
   npx prisma migrate deploy
   ```
3. Inicie a aplicação:
   - Desenvolvimento: `npm run dev` (porta `3001`)
   - Produção local: `npm run build && npm run start` (porta `3001`)

---

## 2. Como executar o bootstrap do `SUPER_ADMIN`

O provisionamento do proprietário ocorre exclusivamente via CLI local controlada (nunca por rota HTTP pública):

```bash
npm run admin:bootstrap
```

O comando:
1. Verifica se já existe um `SUPER_ADMIN` cadastrado (bloqueia duplicação).
2. Verifica se o e-mail `demilly_@hotmail.com` já existe (não altera papéis silenciosamente).
3. Solicita a **senha provisória** de forma oculta no terminal (mínimo 8 caracteres) e pede confirmação.
4. Cria a conta global (`papel: SUPER_ADMIN`, `clinicaId: null`, `trocarSenhaObrigatorio: true`) com hash `bcryptjs`.
5. Registra o evento `SUPER_ADMIN_PROVISIONADO` em `AuditoriaAcesso` sem gravar credenciais.

---

## 3. Primeiro login e troca obrigatória de senha

1. Acesse o endereço de login:
   - **Local:** `http://localhost:3001/login`
2. Informe o e-mail `demilly_@hotmail.com` e a senha provisória definida no bootstrap.
3. O servidor redirecionará automaticamente para `/trocar-senha`.
4. Enquanto a senha provisória não for alterada, **todas as telas e APIs administrativas permanecem bloqueadas** (`403 TROCA_SENHA_OBRIGATORIA`).
5. Informe a senha provisória atual e defina uma nova senha definitiva (mínimo 8 caracteres com letras e números).
6. Ao salvar:
   - A senha provisória é invalidada.
   - Todas as sessões anteriores são revogadas.
   - Você é redirecionado automaticamente para `/super-admin`.

---

## 4. Endereço do painel administrativo

- **Painel central:** `http://localhost:3001/super-admin`
- Áreas disponíveis no menu lateral:
  - `/super-admin` — Visão geral e indicadores globais
  - `/super-admin/empresas` — Cadastro e gestão de clínicas
  - `/super-admin/empresas/[id]` — Detalhes da clínica (6 abas)
  - `/super-admin/usuarios` — Gestão global de usuários e sessões
  - `/super-admin/planos` — Catálogo de planos e limites padrão
  - `/super-admin/configuracoes` — Configurações institucionais da plataforma
  - `/super-admin/auditoria` — Trilha imutável de auditoria
  - `/super-admin/seguranca` — Sessões ativas e revogação imediata

---

## 5. Como cadastrar a primeira clínica e enviar a logo

1. Acesse `/super-admin/empresas` e clique em **Cadastrar clínica**.
2. Preencha as 6 etapas do assistente:
   - **Etapa 1 — Identificação:** Razão social, nome fantasia, CNPJ (único na plataforma), inscrição municipal, especialidade principal e tipo de estabelecimento.
   - **Etapa 2 — Identidade visual:** Cor primária, cor secundária e seleção dos arquivos de **Logo principal**, **Logo fundo escuro** e **Favicon** (PNG, JPG, WEBP ou SVG sanitizado, até 5 MB).
   - **Etapa 3 — Contato:** E-mail institucional, telefone, WhatsApp, site e endereço completo.
   - **Etapa 4 — Responsável:** Dados do responsável legal/administrativo.
   - **Etapa 5 — Plano:** Plano contratado, datas, limite de usuários/unidades, situação e observações (sem cobrança automática).
   - **Etapa 6 — Primeiro administrador:** Nome e e-mail do administrador da clínica (`GESTOR`, vinculado exclusivamente à clínica recém-criada). Se a senha temporária ficar em branco, uma senha forte será gerada e exibida uma única vez após concluir.
3. Para substituir a logo posteriormente, abra `/super-admin/empresas/[id]`, vá na aba **Identidade visual** e envie o novo arquivo.
4. Os arquivos são validados por magic bytes reais (e sanitização de SVG) e armazenados fora do banco em `storage/uploads/clinicas/<clinicaId>/`, servidos com isolamento por tenant em `/api/arquivos/clinicas/<clinicaId>/<arquivo>`.

---

## 6. Como suspender e reativar uma clínica

- Em `/super-admin/empresas` ou em `/super-admin/empresas/[id]`, clique em **Suspender** e confirme o motivo.
- A clínica muda para `SUSPENSA` (`ativo: false`), todas as sessões operacionais ativas dessa clínica são revogadas imediatamente e novos logins da clínica são bloqueados (`403`).
- **Nenhum dado da clínica é apagado** e o `SUPER_ADMIN` continua com acesso administrativo completo.
- Para liberar novamente o acesso, clique em **Reativar**.

---

## 7. Como recuperar acesso administrativo (`SUPER_ADMIN`)

Se o proprietário perder a senha do `SUPER_ADMIN`, execute localmente no servidor com acesso controlado ao banco:

```bash
npm run admin:reset-password
```

O comando solicita uma nova senha provisória de forma oculta, revoga todas as sessões ativas do `SUPER_ADMIN`, ativa `trocarSenhaObrigatorio: true` e grava `SUPER_ADMIN_SENHA_REDEFINIDA_CLI` na auditoria.
