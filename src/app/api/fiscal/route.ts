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

const TERMOS_CLINICOS_PROIBIDOS = /\b(cid[\s-]*\d+|diagn[oó]stico|prontu[aá]rio|anamnese|escala de dor)\b/i;

const criarDocSchema = z.object({
  pacienteId: z.string().optional().nullable(),
  tipo: z.enum(["NFSE", "NFE", "NFCE"]).default("NFSE"),
  ambiente: z.enum(["HOMOLOGACAO", "PRODUCAO"]).default("HOMOLOGACAO"),
  tomadorNome: z.string().trim().min(2, "Informe o tomador").max(160),
  descricaoServico: z.string().trim().min(5, "Descreva o serviço/produto").max(300),
  valorCentavos: z.number().int().min(100, "Valor mínimo de R$ 1,00"),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("fiscal:ler");
    const documentos = await prisma.documentoFiscal.findMany({
      where: { clinicaId: sessao.clinicaId },
      orderBy: { emitidoEm: "desc" },
    });
    return NextResponse.json(documentos);
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("fiscal:escrever");
    const body = await req.json();
    const parsed = criarDocSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    if (TERMOS_CLINICOS_PROIBIDOS.test(parsed.data.descricaoServico)) {
      throw new ApiError(
        400,
        "A descrição fiscal não pode conter informações clínicas sigilosas (CID, diagnóstico ou prontuário).",
        "SIGILO_CLINICO_FISCAL"
      );
    }

    const unidadeId = await resolverUnidadeClinica(sessao);
    await validarPertenceClinica(sessao.clinicaId, { pacienteId: parsed.data.pacienteId || null });

    const seq = await prisma.documentoFiscal.count({ where: { clinicaId: sessao.clinicaId } });
    const numero = `DOC-${String(seq + 1).padStart(4, "0")}`;

    const doc = await prisma.documentoFiscal.create({
      data: {
        clinicaId: sessao.clinicaId,
        unidadeId,
        pacienteId: parsed.data.pacienteId || null,
        tipo: parsed.data.tipo,
        ambiente: parsed.data.ambiente,
        numero,
        tomadorNome: parsed.data.tomadorNome,
        descricaoServico: parsed.data.descricaoServico,
        valorCentavos: parsed.data.valorCentavos,
        status: "PENDENTE",
        criadoPorId: sessao.usuarioId,
      },
    });

    return NextResponse.json(doc, { status: 201 });
  });
}
