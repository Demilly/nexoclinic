-- CreateEnum
CREATE TYPE "StatusChamada" AS ENUM ('AGUARDANDO', 'CHAMADO', 'RECHAMADO', 'EM_DESLOCAMENTO', 'ATENDIDO', 'AUSENTE', 'CANCELADO');

-- CreateEnum
CREATE TYPE "PrioridadeChamada" AS ENUM ('NORMAL', 'PREFERENCIAL', 'URGENTE');

-- CreateEnum
CREATE TYPE "ModoIdentificacaoPublica" AS ENUM ('PRIMEIRO_NOME_INICIAL', 'SENHA');

-- DropForeignKey
ALTER TABLE "AuditoriaAcesso" DROP CONSTRAINT "AuditoriaAcesso_clinicaId_fkey";

-- AlterTable
ALTER TABLE "Clinica" ADD COLUMN     "ativo" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "desativadaEm" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "PainelChamadaConfig" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "nome" TEXT NOT NULL,
    "slugPublico" TEXT NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "modoIdentificacao" "ModoIdentificacaoPublica" NOT NULL DEFAULT 'PRIMEIRO_NOME_INICIAL',
    "audioAtivo" BOOLEAN NOT NULL DEFAULT true,
    "volume" DOUBLE PRECISION NOT NULL DEFAULT 0.9,
    "velocidadeVoz" DOUBLE PRECISION NOT NULL DEFAULT 1.0,
    "vozPreferida" TEXT,
    "tempoPermanenciaMinutos" INTEGER NOT NULL DEFAULT 30,
    "salasIdsJson" JSONB NOT NULL DEFAULT '[]',
    "profissionaisIdsJson" JSONB NOT NULL DEFAULT '[]',
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PainelChamadaConfig_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChamadaPaciente" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "unidadeId" TEXT NOT NULL,
    "agendamentoId" TEXT NOT NULL,
    "pacienteId" TEXT NOT NULL,
    "profissionalId" TEXT NOT NULL,
    "salaId" TEXT,
    "senha" TEXT NOT NULL,
    "identificacaoPublica" TEXT NOT NULL,
    "status" "StatusChamada" NOT NULL DEFAULT 'AGUARDANDO',
    "prioridade" "PrioridadeChamada" NOT NULL DEFAULT 'NORMAL',
    "chamadoEm" TIMESTAMP(3),
    "atendidoEm" TIMESTAMP(3),
    "ausenteEm" TIMESTAMP(3),
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizadoEm" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ChamadaPaciente_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ChamadaEvento" (
    "id" TEXT NOT NULL,
    "clinicaId" TEXT NOT NULL,
    "chamadaId" TEXT NOT NULL,
    "tipoEvento" TEXT NOT NULL,
    "usuarioId" TEXT,
    "salaId" TEXT,
    "metadadosJson" JSONB,
    "criadoEm" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ChamadaEvento_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "PainelChamadaConfig_slugPublico_key" ON "PainelChamadaConfig"("slugPublico");

-- CreateIndex
CREATE INDEX "PainelChamadaConfig_clinicaId_unidadeId_idx" ON "PainelChamadaConfig"("clinicaId", "unidadeId");

-- CreateIndex
CREATE INDEX "ChamadaPaciente_clinicaId_unidadeId_status_idx" ON "ChamadaPaciente"("clinicaId", "unidadeId", "status");

-- CreateIndex
CREATE INDEX "ChamadaPaciente_clinicaId_profissionalId_status_idx" ON "ChamadaPaciente"("clinicaId", "profissionalId", "status");

-- CreateIndex
CREATE INDEX "ChamadaPaciente_agendamentoId_idx" ON "ChamadaPaciente"("agendamentoId");

-- CreateIndex
CREATE INDEX "ChamadaEvento_clinicaId_criadoEm_idx" ON "ChamadaEvento"("clinicaId", "criadoEm");

-- CreateIndex
CREATE INDEX "ChamadaEvento_chamadaId_criadoEm_idx" ON "ChamadaEvento"("chamadaId", "criadoEm");

-- AddForeignKey
ALTER TABLE "AuditoriaAcesso" ADD CONSTRAINT "AuditoriaAcesso_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PainelChamadaConfig" ADD CONSTRAINT "PainelChamadaConfig_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "PainelChamadaConfig" ADD CONSTRAINT "PainelChamadaConfig_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_unidadeId_fkey" FOREIGN KEY ("unidadeId") REFERENCES "Unidade"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_agendamentoId_fkey" FOREIGN KEY ("agendamentoId") REFERENCES "Agendamento"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_pacienteId_fkey" FOREIGN KEY ("pacienteId") REFERENCES "Paciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_profissionalId_fkey" FOREIGN KEY ("profissionalId") REFERENCES "Profissional"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaPaciente" ADD CONSTRAINT "ChamadaPaciente_salaId_fkey" FOREIGN KEY ("salaId") REFERENCES "Sala"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaEvento" ADD CONSTRAINT "ChamadaEvento_clinicaId_fkey" FOREIGN KEY ("clinicaId") REFERENCES "Clinica"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ChamadaEvento" ADD CONSTRAINT "ChamadaEvento_chamadaId_fkey" FOREIGN KEY ("chamadaId") REFERENCES "ChamadaPaciente"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Índice único parcial: garante no máximo 1 check-in/chamada ativa por agendamento sob concorrência
CREATE UNIQUE INDEX "ChamadaPaciente_agendamento_ativa_uniq" ON "ChamadaPaciente"("agendamentoId") WHERE "status" IN ('AGUARDANDO', 'CHAMADO', 'RECHAMADO', 'EM_DESLOCAMENTO');
