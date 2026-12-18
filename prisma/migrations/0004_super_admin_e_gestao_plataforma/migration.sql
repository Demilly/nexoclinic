-- Migration aditiva 0004: Administração Global da Plataforma (SUPER_ADMIN), gestão de clínicas, planos e identidade visual

-- 1. Novo papel global SUPER_ADMIN
ALTER TYPE "PapelUsuario" ADD VALUE IF NOT EXISTS 'SUPER_ADMIN';

-- 2. Enums de situação da clínica e planos
DO $$ BEGIN
  CREATE TYPE "SituacaoClinica" AS ENUM ('ATIVA', 'TRIAL', 'SUSPENSA', 'INADIMPLENTE', 'CANCELADA');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  CREATE TYPE "CodigoPlano" AS ENUM ('ESSENCIAL', 'PROFISSIONAL', 'CLINICA_PLUS', 'ENTERPRISE');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

-- 3. Campos institucionais, identidade visual, endereço, responsável e plano na tabela Clinica
ALTER TABLE "Clinica"
  ADD COLUMN IF NOT EXISTS "razaoSocial" TEXT,
  ADD COLUMN IF NOT EXISTS "inscricaoMunicipal" TEXT,
  ADD COLUMN IF NOT EXISTS "tipoEstabelecimento" TEXT NOT NULL DEFAULT 'Clínica',
  ADD COLUMN IF NOT EXISTS "whatsapp" TEXT,
  ADD COLUMN IF NOT EXISTS "site" TEXT,
  ADD COLUMN IF NOT EXISTS "cep" TEXT,
  ADD COLUMN IF NOT EXISTS "endereco" TEXT,
  ADD COLUMN IF NOT EXISTS "numero" TEXT,
  ADD COLUMN IF NOT EXISTS "complemento" TEXT,
  ADD COLUMN IF NOT EXISTS "bairro" TEXT,
  ADD COLUMN IF NOT EXISTS "cidade" TEXT,
  ADD COLUMN IF NOT EXISTS "uf" TEXT,
  ADD COLUMN IF NOT EXISTS "responsavelNome" TEXT,
  ADD COLUMN IF NOT EXISTS "responsavelCpf" TEXT,
  ADD COLUMN IF NOT EXISTS "responsavelEmail" TEXT,
  ADD COLUMN IF NOT EXISTS "responsavelTelefone" TEXT,
  ADD COLUMN IF NOT EXISTS "responsavelCargo" TEXT,
  ADD COLUMN IF NOT EXISTS "logoUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "logoEscuraUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "faviconUrl" TEXT,
  ADD COLUMN IF NOT EXISTS "corPrimaria" TEXT NOT NULL DEFAULT '#0F7659',
  ADD COLUMN IF NOT EXISTS "corSecundaria" TEXT NOT NULL DEFAULT '#0B241E',
  ADD COLUMN IF NOT EXISTS "planoCodigo" "CodigoPlano" NOT NULL DEFAULT 'PROFISSIONAL',
  ADD COLUMN IF NOT EXISTS "planoInicioEm" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "planoVencimentoEm" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "limiteUsuarios" INTEGER NOT NULL DEFAULT 10,
  ADD COLUMN IF NOT EXISTS "limiteUnidades" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN IF NOT EXISTS "observacoesAdmin" TEXT,
  ADD COLUMN IF NOT EXISTS "situacao" "SituacaoClinica" NOT NULL DEFAULT 'ATIVA',
  ADD COLUMN IF NOT EXISTS "motivoSuspensao" TEXT,
  ADD COLUMN IF NOT EXISTS "suspensaEm" TIMESTAMP(3);

-- Normaliza CNPJs vazios para NULL antes de aplicar unicidade
UPDATE "Clinica" SET "cnpj" = NULL WHERE "cnpj" IS NOT NULL AND TRIM("cnpj") = '';

CREATE UNIQUE INDEX IF NOT EXISTS "Clinica_cnpj_key" ON "Clinica"("cnpj");

-- 4. Campos de segurança e vínculo opcional de clínica em Usuario, Sessao e AuditoriaAcesso
ALTER TABLE "Usuario"
  ALTER COLUMN "clinicaId" DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS "trocarSenhaObrigatorio" BOOLEAN NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS "ultimoAcessoEm" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "conviteEnviadoEm" TIMESTAMP(3),
  ADD COLUMN IF NOT EXISTS "senhaAlteradaEm" TIMESTAMP(3);

CREATE INDEX IF NOT EXISTS "Usuario_papel_idx" ON "Usuario"("papel");

ALTER TABLE "Sessao"
  ALTER COLUMN "clinicaId" DROP NOT NULL;

ALTER TABLE "AuditoriaAcesso"
  ALTER COLUMN "clinicaId" DROP NOT NULL;

CREATE INDEX IF NOT EXISTS "AuditoriaAcesso_operacao_criadoEm_idx" ON "AuditoriaAcesso"("operacao", "criadoEm");

-- 5. Catálogo de Planos da Plataforma
CREATE TABLE IF NOT EXISTS "PlanoPlataforma" (
  "id" TEXT NOT NULL,
  "codigo" "CodigoPlano" NOT NULL,
  "nome" TEXT NOT NULL,
  "descricao" TEXT,
  "valorMensalCentavos" INTEGER NOT NULL DEFAULT 0,
  "limiteUsuariosPadrao" INTEGER NOT NULL DEFAULT 10,
  "limiteUnidadesPadrao" INTEGER NOT NULL DEFAULT 3,
  "recursosJson" JSONB NOT NULL DEFAULT '[]',
  "ativo" BOOLEAN NOT NULL DEFAULT true,
  "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "PlanoPlataforma_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "PlanoPlataforma_codigo_key" ON "PlanoPlataforma"("codigo");

-- 6. Configurações Globais da Plataforma
CREATE TABLE IF NOT EXISTS "ConfiguracaoPlataforma" (
  "id" TEXT NOT NULL DEFAULT 'global',
  "nomePlataforma" TEXT NOT NULL DEFAULT 'NexoClínica',
  "suporteEmail" TEXT,
  "suporteWhatsapp" TEXT,
  "politicaSenhaMinima" INTEGER NOT NULL DEFAULT 8,
  "permitirAutoCadastro" BOOLEAN NOT NULL DEFAULT false,
  "armazenamentoModo" TEXT NOT NULL DEFAULT 'LOCAL',
  "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "ConfiguracaoPlataforma_pkey" PRIMARY KEY ("id")
);

-- Seed aditivo dos planos padrão e configuração global (idempotente)
INSERT INTO "PlanoPlataforma" ("id", "codigo", "nome", "descricao", "valorMensalCentavos", "limiteUsuariosPadrao", "limiteUnidadesPadrao", "recursosJson")
VALUES
  ('plano_essencial', 'ESSENCIAL', 'Essencial', 'Clínicas em início de operação com 1 unidade.', 19900, 5, 1, '["Agenda e Pacientes","Prontuário Eletrônico","Financeiro Básico"]'::jsonb),
  ('plano_profissional', 'PROFISSIONAL', 'Profissional', 'Clínicas em crescimento com pacotes, estoque e painel de chamadas.', 39900, 15, 3, '["Agenda e Pacientes","Prontuário e LGPD","Pacotes e Financeiro","Painel de Chamadas TV","Relatórios CSV"]'::jsonb),
  ('plano_clinica_plus', 'CLINICA_PLUS', 'Clínica Plus', 'Operação multi-unidade com integração fiscal NexoFisc.', 69900, 40, 10, '["Tudo do Profissional","Integração Fiscal NexoFisc","Múltiplas Unidades","Identidade Visual Personalizada"]'::jsonb),
  ('plano_enterprise', 'ENTERPRISE', 'Enterprise', 'Redes de clínicas com limites personalizados e suporte dedicado.', 129900, 200, 50, '["Tudo do Clínica Plus","Limites Sob Demanda","SLA Dedicado"]'::jsonb)
ON CONFLICT ("codigo") DO NOTHING;

INSERT INTO "ConfiguracaoPlataforma" ("id", "nomePlataforma", "suporteEmail", "politicaSenhaMinima", "permitirAutoCadastro", "armazenamentoModo")
VALUES ('global', 'NexoClínica', 'suporte@nexoclinica.com.br', 8, false, 'LOCAL')
ON CONFLICT ("id") DO NOTHING;
