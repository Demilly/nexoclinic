import crypto from "crypto";
import { EventEmitter } from "events";
import type { ModoIdentificacaoPublica, StatusChamada } from "@prisma/client";
import { prisma } from "@/lib/prisma";

const globalForBus = globalThis as unknown as { __nexoChamadasBus?: EventEmitter };
export const chamadasBus = globalForBus.__nexoChamadasBus ?? new EventEmitter();
chamadasBus.setMaxListeners(200);
globalForBus.__nexoChamadasBus = chamadasBus;

export function notificarPainelClinica(clinicaId: string) {
  chamadasBus.emit(`painel:${clinicaId}`, { ts: Date.now() });
}

export function gerarSlugPublico(): string {
  return crypto.randomBytes(12).toString("hex");
}

export function formatarIdentificacaoPublica(
  nomeCompleto: string,
  modo: ModoIdentificacaoPublica,
  senha: string
): string {
  if (modo === "SENHA") return senha;
  const partes = nomeCompleto.trim().split(/\s+/).filter(Boolean);
  if (partes.length === 0) return senha;
  if (partes.length === 1) return partes[0];
  return `${partes[0]} ${partes[partes.length - 1][0].toUpperCase()}.`;
}

export const TRANSICOES_CHAMADA: Record<StatusChamada, StatusChamada[]> = {
  AGUARDANDO: ["CHAMADO", "AUSENTE", "CANCELADO"],
  CHAMADO: ["RECHAMADO", "EM_DESLOCAMENTO", "ATENDIDO", "AUSENTE", "CANCELADO"],
  RECHAMADO: ["RECHAMADO", "EM_DESLOCAMENTO", "ATENDIDO", "AUSENTE", "CANCELADO"],
  EM_DESLOCAMENTO: ["RECHAMADO", "ATENDIDO", "AUSENTE", "CANCELADO"],
  AUSENTE: ["RECHAMADO", "CANCELADO"],
  ATENDIDO: [],
  CANCELADO: [],
};

export async function carregarEstadoPublicoPainel(slug: string) {
  const painel = await prisma.painelChamadaConfig.findUnique({
    where: { slugPublico: slug },
    include: {
      clinica: { select: { nome: true, ativo: true } },
      unidade: { select: { nome: true } },
    },
  });

  if (!painel || !painel.ativo || !painel.clinica.ativo) {
    return null;
  }

  const limitePermanencia = new Date(Date.now() - Math.max(5, painel.tempoPermanenciaMinutos) * 60_000);
  const salasFiltro = Array.isArray(painel.salasIdsJson) ? (painel.salasIdsJson as string[]) : [];
  const profsFiltro = Array.isArray(painel.profissionaisIdsJson) ? (painel.profissionaisIdsJson as string[]) : [];

  const chamadas = await prisma.chamadaPaciente.findMany({
    where: {
      clinicaId: painel.clinicaId,
      unidadeId: painel.unidadeId,
      status: { in: ["CHAMADO", "RECHAMADO", "EM_DESLOCAMENTO"] },
      chamadoEm: { gte: limitePermanencia },
      ...(salasFiltro.length > 0 ? { salaId: { in: salasFiltro } } : {}),
      ...(profsFiltro.length > 0 ? { profissionalId: { in: profsFiltro } } : {}),
    },
    select: {
      id: true,
      senha: true,
      identificacaoPublica: true,
      status: true,
      prioridade: true,
      chamadoEm: true,
      atualizadoEm: true,
      sala: { select: { nome: true } },
      eventos: {
        where: { tipoEvento: { in: ["CHAMAR", "RECHAMAR"] } },
        orderBy: { criadoEm: "desc" },
        take: 1,
        select: { id: true, criadoEm: true },
      },
    },
    orderBy: [{ chamadoEm: "desc" }, { atualizadoEm: "desc" }],
    take: 8,
  });

  const formatadas = chamadas.map((c) => {
    const ultimoEvento = c.eventos[0];
    // Identificador persistente baseado no ID único do ChamadaEvento (imune a colisão de timestamp)
    const versaoAnuncio = ultimoEvento
      ? `ev:${ultimoEvento.id}`
      : `ch:${c.id}:${(c.chamadoEm ?? c.atualizadoEm).toISOString()}`;

    return {
      id: c.id,
      senha: c.senha,
      exibicao: painel.modoIdentificacao === "SENHA" ? c.senha : c.identificacaoPublica,
      sala: c.sala?.nome ?? "Recepção",
      status: c.status,
      prioridade: c.prioridade,
      chamadoEm: (c.chamadoEm ?? c.atualizadoEm).toISOString(),
      versaoAnuncio,
    };
  });

  return {
    painel: {
      nome: painel.nome,
      clinicaNome: painel.clinica.nome,
      unidadeNome: painel.unidade.nome,
      modoIdentificacao: painel.modoIdentificacao,
      audioAtivo: painel.audioAtivo,
      volume: painel.volume,
      velocidadeVoz: painel.velocidadeVoz,
      vozPreferida: painel.vozPreferida,
    },
    atual: formatadas[0] ?? null,
    ultimas: formatadas.slice(1, 6),
    atualizadoEm: new Date().toISOString(),
  };
}
