-- CreateEnum
CREATE TYPE "AmbienteFiscal" AS ENUM ('HOMOLOGACAO', 'PRODUCAO');

-- AlterTable
ALTER TABLE "Clinica" ADD COLUMN     "formasPagamentoAtivas" JSONB NOT NULL DEFAULT '["PIX","CARTAO_CREDITO","CARTAO_DEBITO","BOLETO","DINHEIRO"]',
ADD COLUMN     "horarioAbertura" TEXT NOT NULL DEFAULT '07:00',
ADD COLUMN     "horarioFechamento" TEXT NOT NULL DEFAULT '20:00',
ADD COLUMN     "permiteEstoqueNegativo" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "DocumentoFiscal" ADD COLUMN     "ambiente" "AmbienteFiscal" NOT NULL DEFAULT 'HOMOLOGACAO',
ADD COLUMN     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "autorizadoEm" TIMESTAMP(3),
ADD COLUMN     "codigoStatus" TEXT,
ADD COLUMN     "criadoPorId" TEXT,
ADD COLUMN     "motivoRejeicao" TEXT,
ADD COLUMN     "operacaoId" TEXT,
ADD COLUMN     "protocolo" TEXT,
ADD COLUMN     "tentativas" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "ultimaTentativaEm" TIMESTAMP(3),
ADD COLUMN     "xmlReferencia" TEXT;

-- AlterTable
ALTER TABLE "EstoqueMovimentacao" ADD COLUMN     "operacaoChave" TEXT,
ADD COLUMN     "usuarioId" TEXT;

-- AlterTable
ALTER TABLE "LancamentoFinanceiro" ADD COLUMN     "operacaoChave" TEXT;

-- AlterTable
ALTER TABLE "ProntuarioRegistro" ADD COLUMN     "atualizadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ADD COLUMN     "excluidoEm" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Usuario" ADD COLUMN     "profissionalId" TEXT;

-- CreateTable
CREATE TABLE "Sessao" (
    "id" TEXT NOT NULL,
    "usuarioId" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "dispositivo" TEXT,
    "ip" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3) NOT NULL,
    "revogadaEm" TIMESTAMP(3),
    "ultimoAcessoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Sessao_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditoriaAcesso" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "unidadeId" TEXT,
    "usuarioId" TEXT,
    "operacao" TEXT NOT NULL,
    "entidade" TEXT NOT NULL,
    "entidadeId" TEXT,
    "ip" TEXT,
    "resultado" TEXT NOT NULL DEFAULT 'SUCESSO',
    "detalhesJson" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditoriaAcesso_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "RateLimitBucket" (
    "chave" TEXT NOT NULL,
    "contagem" INTEGER NOT NULL DEFAULT 0,
    "janelaInicio" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "expiraEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "RateLimitBucket_pkey" PRIMARY KEY ("chave")
);

-- CreateTable
CREATE TABLE "CredencialFiscal" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "unidadeId" TEXT,
    "ambiente" "AmbienteFiscal" NOT NULL DEFAULT 'HOMOLOGACAO',
    "apiUrl" TEXT NOT NULL,
    "apiKeyCifrada" TEXT NOT NULL,
    "apiKeyMascara" TEXT NOT NULL,
    "webhookSecretCifrado" TEXT,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "atualizadoPorId" TEXT,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "CredencialFiscal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WebhookFiscalEvento" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "eventoId" TEXT NOT NULL,
    "documentoId" TEXT,
    "tipoEvento" TEXT NOT NULL,
    "payloadHash" TEXT NOT NULL,
    "processado" BOOLEAN NOT NULL DEFAULT false,
    "erro" TEXT,
    "recebidoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processadoEm" TIMESTAMP(3),

    CONSTRAINT "WebhookFiscalEvento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Sessao_usuarioId_revogadaEm_idx" ON "Sessao"("usuarioId", "revogadaEm");

-- CreateIndex
CREATE INDEX "Sessao_clinicaId_idx" ON "Sessao"("clinicaId");

-- CreateIndex
CREATE INDEX "Sessao_expiraEm_idx" ON "Sessao"("expiraEm");

-- CreateIndex
CREATE INDEX "AuditoriaAcesso_clinicaId_criadoEm_idx" ON "AuditoriaAcesso"("clinicaId", "criadoEm");

-- CreateIndex
CREATE INDEX "AuditoriaAcesso_clinicaId_entidade_entidadeId_idx" ON "AuditoriaAcesso"("clinicaId", "entidade", "entidadeId");

-- CreateIndex
CREATE INDEX "RateLimitBucket_expiraEm_idx" ON "RateLimitBucket"("expiraEm");

-- CreateIndex
CREATE INDEX "CredencialFiscal_clinicaId_idx" ON "CredencialFiscal"("clinicaId");

-- CreateIndex
CREATE UNIQUE INDEX "CredencialFiscal_clinicaId_ambiente_key" ON "CredencialFiscal"("clinicaId", "ambiente");

-- CreateIndex
CREATE UNIQUE INDEX "WebhookFiscalEvento_eventoId_key" ON "WebhookFiscalEvento"("eventoId");

-- CreateIndex
CREATE INDEX "WebhookFiscalEvento_clinicaId_recebidoEm_idx" ON "WebhookFiscalEvento"("clinicaId", "recebidoEm");

-- CreateIndex
CREATE INDEX "Agendamento_clinicaId_salaId_dataHoraInicio_idx" ON "Agendamento"("clinicaId", "salaId", "dataHoraInicio");

-- CreateIndex
CREATE INDEX "DocumentoFiscal_clinicaId_operacaoId_idx" ON "DocumentoFiscal"("clinicaId", "operacaoId");

-- CreateIndex
CREATE UNIQUE INDEX "EstoqueMovimentacao_operacaoChave_key" ON "EstoqueMovimentacao"("operacaoChave");

-- CreateIndex
CREATE UNIQUE INDEX "LancamentoFinanceiro_operacaoChave_key" ON "LancamentoFinanceiro"("operacaoChave");

-- AddForeignKey
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_usuarioId_fkey" FOREIGN KEY ("usuarioId") REFERENCES "Usuario"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Sessao" ADD CONSTRAINT "Sessao_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AuditoriaAcesso" ADD CONSTRAINT "AuditoriaAcesso_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "CredencialFiscal" ADD CONSTRAINT "CredencialFiscal_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WebhookFiscalEvento" ADD CONSTRAINT "WebhookFiscalEvento_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

