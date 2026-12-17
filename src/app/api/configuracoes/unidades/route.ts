import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao, validarPertenceClinica } from "@/lib/autorizacao";

const unidadeSchema = z.object({
  tipo: z.literal("UNIDADE"),
  nome: z.string().trim().min(2).max(120),
  endereco: z.string().trim().max(240).optional(),
  telefone: z.string().trim().max(30).optional(),
});

const salaSchema = z.object({
  tipo: z.literal("SALA"),
  unidadeId: z.string().min(1),
  nome: z.string().trim().min(2).max(80),
});

export async function POST(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("configuracoes:escrever");
    const body = await req.json();

    if (body?.tipo === "SALA") {
      const parsed = salaSchema.safeParse(body);
      if (!parsed.success) throw new ApiError(400, "Dados da sala inválidos.", "VALIDACAO");
      await validarPertenceClinica(sessao.clinicaId, { unidadeId: parsed.data.unidadeId });
      const sala = await prisma.sala.create({
        data: { unidadeId: parsed.data.unidadeId, nome: parsed.data.nome },
      });
      return NextResponse.json(sala, { status: 201 });
    }

    const parsed = unidadeSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados da unidade inválidos.", "VALIDACAO");
    const unidade = await prisma.unidade.create({
      data: {
        clinicaId: sessao.clinicaId,
        nome: parsed.data.nome,
        endereco: parsed.data.endereco || null,
        telefone: parsed.data.telefone || null,
      },
      include: { salas: true },
    });
    return NextResponse.json(unidade, { status: 201 });
  });
}
