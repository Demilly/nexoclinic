import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, validarPertenceClinica } from "@/lib/autorizacao";

const atualizarSchema = z.object({
  nome: z.string().trim().min(2, "Nome obrigatório").max(160).optional(),
  cpf: z.string().trim().max(18).optional().nullable(),
  telefone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")).nullable(),
  tratamentoResumo: z.string().trim().max(180).optional().nullable(),
  profissionalPrincipalId: z.string().optional().nullable(),
  situacao: z.enum(["EM_TRATAMENTO", "ATIVO", "ALTA", "INATIVO"]).optional(),
  observacoes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("pacientes:ler");
    const { id } = await params;

    const paciente = await prisma.paciente.findFirst({
      where: {
        id,
        clinicaId: sessao.clinicaId,
        ...(sessao.papel === "PROFISSIONAL" && sessao.profissionalId
          ? { profissionalPrincipalId: sessao.profissionalId }
          : {}),
      },
      include: {
        profissionalPrincipal: { select: { id: true, nome: true } },
        pacotes: { orderBy: { criadoEm: "desc" }, take: 5 },
        agendamentos: {
          orderBy: { dataHoraInicio: "desc" },
          take: 5,
          include: { profissional: { select: { nome: true } } },
        },
      },
    });

    if (!paciente) throw new ApiError(404, "Paciente não encontrado.", "RECURSO_NAO_ENCONTRADO");
    return NextResponse.json(paciente);
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("pacientes:escrever");
    const { id } = await params;

    const existente = await prisma.paciente.findFirst({
      where: { id, clinicaId: sessao.clinicaId },
      select: { id: true },
    });
    if (!existente) throw new ApiError(404, "Paciente não encontrado.", "RECURSO_NAO_ENCONTRADO");

    const body = await req.json();
    const parsed = atualizarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const profId =
      parsed.data.profissionalPrincipalId !== undefined
        ? parsed.data.profissionalPrincipalId?.trim() || null
        : undefined;
    if (profId) {
      await validarPertenceClinica(sessao.clinicaId, { profissionalId: profId });
    }

    const cpfLimpo = parsed.data.cpf !== undefined ? parsed.data.cpf?.trim() || null : undefined;
    if (cpfLimpo) {
      const duplicado = await prisma.paciente.findFirst({
        where: { clinicaId: sessao.clinicaId, cpf: cpfLimpo, id: { not: id } },
        select: { id: true },
      });
      if (duplicado) {
        throw new ApiError(409, "Já existe outro paciente com este CPF nesta clínica.", "CPF_DUPLICADO");
      }
    }

    const atualizado = await prisma.paciente.update({
      where: { id },
      data: {
        ...(parsed.data.nome !== undefined ? { nome: parsed.data.nome } : {}),
        ...(cpfLimpo !== undefined ? { cpf: cpfLimpo } : {}),
        ...(parsed.data.telefone !== undefined ? { telefone: parsed.data.telefone || null } : {}),
        ...(parsed.data.email !== undefined ? { email: parsed.data.email || null } : {}),
        ...(parsed.data.tratamentoResumo !== undefined ? { tratamentoResumo: parsed.data.tratamentoResumo || null } : {}),
        ...(profId !== undefined ? { profissionalPrincipalId: profId } : {}),
        ...(parsed.data.situacao !== undefined ? { situacao: parsed.data.situacao } : {}),
        ...(parsed.data.observacoes !== undefined ? { observacoes: parsed.data.observacoes || null } : {}),
      },
      include: {
        profissionalPrincipal: { select: { id: true, nome: true } },
        pacotes: { where: { status: "ATIVO" }, select: { sessoesContratadas: true, sessoesRealizadas: true }, take: 1 },
      },
    });

    return NextResponse.json(atualizado);
  });
}
