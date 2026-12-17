import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import {
  ApiError,
  exigirPermissao,
  resolverUnidadeClinica,
  validarPertenceClinica,
} from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

const criarSchema = z.object({
  pacienteId: z.string().min(1, "Paciente obrigatório"),
  profissionalId: z.string().optional(),
  agendamentoId: z.string().optional().nullable(),
  especialidade: z.string().trim().min(2).max(80),
  tipo: z.enum(["AVALIACAO_INICIAL", "EVOLUCAO", "PROCEDIMENTO", "DOCUMENTO", "ALTA"]),
  titulo: z.string().trim().min(2, "Título obrigatório").max(160),
  dadosClinicos: z.record(z.string(), z.unknown()),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("prontuarios:ler");
    const { searchParams } = new URL(req.url);
    const pacienteId = searchParams.get("pacienteId")?.trim() || undefined;

    if (sessao.papel === "PROFISSIONAL" && !sessao.profissionalId) {
      throw new ApiError(
        403,
        "Seu usuário profissional não possui vínculo clínico configurado.",
        "VINCULO_PROFISSIONAL_AUSENTE"
      );
    }

    if (pacienteId) {
      await validarPertenceClinica(sessao.clinicaId, { pacienteId });
      if (sessao.papel === "PROFISSIONAL" && sessao.profissionalId) {
        const autorizado = await prisma.paciente.findFirst({
          where: {
            id: pacienteId,
            clinicaId: sessao.clinicaId,
            OR: [
              { profissionalPrincipalId: sessao.profissionalId },
              { agendamentos: { some: { profissionalId: sessao.profissionalId } } },
            ],
          },
          select: { id: true },
        });
        if (!autorizado) {
          throw new ApiError(403, "Sem acesso clínico autorizado a este paciente.", "ACESSO_NEGADO");
        }
      }
    }

    const registros = await prisma.prontuarioRegistro.findMany({
      where: {
        clinicaId: sessao.clinicaId,
        excluidoEm: null,
        ...(pacienteId ? { pacienteId } : {}),
        ...(sessao.papel === "PROFISSIONAL"
          ? {
              OR: [
                { profissionalId: sessao.profissionalId! },
                { paciente: { profissionalPrincipalId: sessao.profissionalId! } },
              ],
            }
          : {}),
      },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true, registroConselho: true } },
      },
      orderBy: { criadoEm: "desc" },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PRONTUARIO_VISUALIZAR",
      entidade: "ProntuarioRegistro",
      entidadeId: pacienteId ?? null,
      ip: ctx.ip,
      detalhes: { quantidadeRetornada: registros.length },
    });

    return NextResponse.json(registros);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("prontuarios:escrever");
    const body = await req.json();
    const parsed = criarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    let profissionalIdEfetivo = parsed.data.profissionalId?.trim() || "";
    if (sessao.papel === "PROFISSIONAL") {
      if (!sessao.profissionalId) {
        throw new ApiError(403, "Usuário profissional sem vínculo clínico.", "VINCULO_PROFISSIONAL_AUSENTE");
      }
      // Nunca aceita profissionalId de terceiros quando o autor é PROFISSIONAL
      profissionalIdEfetivo = sessao.profissionalId;
    }

    if (!profissionalIdEfetivo) {
      throw new ApiError(400, "Profissional responsável obrigatório.", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    await validarPertenceClinica(sessao.clinicaId, {
      pacienteId: parsed.data.pacienteId,
      profissionalId: profissionalIdEfetivo,
      agendamentoId: parsed.data.agendamentoId || null,
    });

    if (sessao.papel === "PROFISSIONAL") {
      const temVinculoPaciente = await prisma.paciente.findFirst({
        where: {
          id: parsed.data.pacienteId,
          clinicaId: sessao.clinicaId,
          OR: [
            { profissionalPrincipalId: profissionalIdEfetivo },
            { agendamentos: { some: { profissionalId: profissionalIdEfetivo } } },
          ],
        },
        select: { id: true },
      });
      if (!temVinculoPaciente) {
        throw new ApiError(403, "Você não possui vínculo clínico com este paciente.", "ACESSO_NEGADO");
      }
    }

    const criado = await prisma.prontuarioRegistro.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        pacienteId: parsed.data.pacienteId,
        profissionalId: profissionalIdEfetivo,
        agendamentoId: parsed.data.agendamentoId || null,
        especialidade: parsed.data.especialidade,
        tipo: parsed.data.tipo,
        titulo: parsed.data.titulo,
        dadosClinicos: parsed.data.dadosClinicos as object,
        assinadoEm: new Date(),
      },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true, registroConselho: true } },
      },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "PRONTUARIO_CRIAR",
      entidade: "ProntuarioRegistro",
      entidadeId: criado.id,
      ip: ctx.ip,
      detalhes: { tipo: criado.tipo, especialidade: criado.especialidade },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
