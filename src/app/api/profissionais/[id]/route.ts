import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";

const patchSchema = z.object({
  disponivelAgendamento: z.boolean().optional(),
  comissaoPercentual: z.number().int().min(0).max(100).optional(),
  horariosJson: z.record(z.string(), z.record(z.string(), z.boolean())).optional(),
});

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("profissionais:escrever");
    const { id } = await params;

    const existente = await prisma.profissional.findFirst({
      where: { id, clinicaId: sessao.clinicaId },
      select: { id: true },
    });
    if (!existente) throw new ApiError(404, "Profissional não encontrado.", "RECURSO_NAO_ENCONTRADO");

    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.", "VALIDACAO");

    const atualizado = await prisma.profissional.update({
      where: { id },
      data: parsed.data,
      include: {
        unidade: { select: { nome: true } },
        _count: { select: { agendamentos: true } },
      },
    });

    return NextResponse.json(atualizado);
  });
}
