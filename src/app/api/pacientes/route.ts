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

const criarPacienteSchema = z.object({
  nome: z.string().trim().min(2, "Nome obrigatório").max(160),
  cpf: z.string().trim().max(18).optional().nullable(),
  telefone: z.string().trim().max(30).optional().nullable(),
  email: z.string().trim().email("E-mail inválido").optional().or(z.literal("")).nullable(),
  tratamentoResumo: z.string().trim().max(180).optional().nullable(),
  profissionalPrincipalId: z.string().optional().nullable(),
  situacao: z.enum(["EM_TRATAMENTO", "ATIVO", "ALTA", "INATIVO"]).optional(),
  observacoes: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("pacientes:ler");
    if (sessao.papel === "PROFISSIONAL" && !sessao.profissionalId) {
      throw new ApiError(403, "Usuário profissional sem vínculo clínico.", "VINCULO_PROFISSIONAL_AUSENTE");
    }
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() ?? "";
    const situacao = searchParams.get("situacao") ?? "";

    const pacientes = await prisma.paciente.findMany({
      where: {
        clinicaId: sessao.clinicaId,
        ...(sessao.papel === "PROFISSIONAL"
          ? {
              OR: [
                { profissionalPrincipalId: sessao.profissionalId! },
                { agendamentos: { some: { profissionalId: sessao.profissionalId! } } },
              ],
            }
          : {}),
        ...(situacao && situacao !== "TODOS"
          ? { situacao: situacao as "EM_TRATAMENTO" | "ATIVO" | "ALTA" | "INATIVO" }
          : {}),
        ...(q
          ? {
              OR: [
                { nome: { contains: q, mode: "insensitive" } },
                { cpf: { contains: q, mode: "insensitive" } },
                { telefone: { contains: q, mode: "insensitive" } },
              ],
            }
          : {}),
      },
      include: {
        profissionalPrincipal: { select: { id: true, nome: true } },
        pacotes: {
          where: { status: "ATIVO" },
          select: { sessoesContratadas: true, sessoesRealizadas: true },
          take: 1,
        },
      },
      orderBy: { nome: "asc" },
    });

    return NextResponse.json(pacientes);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("pacientes:escrever");
    const body = await req.json();
    const parsed = criarPacienteSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    const profId = parsed.data.profissionalPrincipalId?.trim() || null;
    await validarPertenceClinica(sessao.clinicaId, { profissionalId: profId });

    const cpfLimpo = parsed.data.cpf?.trim() || null;
    if (cpfLimpo) {
      const duplicado = await prisma.paciente.findFirst({
        where: { clinicaId: sessao.clinicaId, cpf: cpfLimpo },
        select: { id: true },
      });
      if (duplicado) {
        throw new ApiError(409, "Já existe um paciente cadastrado com este CPF nesta clínica.", "CPF_DUPLICADO");
      }
    }

    const criado = await prisma.paciente.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        nome: parsed.data.nome,
        cpf: cpfLimpo,
        telefone: parsed.data.telefone || null,
        email: parsed.data.email || null,
        tratamentoResumo: parsed.data.tratamentoResumo || null,
        profissionalPrincipalId: profId,
        situacao: parsed.data.situacao ?? "ATIVO",
        observacoes: parsed.data.observacoes || null,
      },
      include: {
        profissionalPrincipal: { select: { id: true, nome: true } },
        pacotes: { where: { status: "ATIVO" }, select: { sessoesContratadas: true, sessoesRealizadas: true }, take: 1 },
      },
    });

    return NextResponse.json(criado, { status: 201 });
  });
}
