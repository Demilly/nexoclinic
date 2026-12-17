import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

const patchSchema = z.object({
  especialidadePrincipal: z.string().trim().min(2),
  especialidadesAtivas: z.array(z.string().trim().min(2)).min(1),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("configuracoes:ler");
    const clinica = await prisma.clinica.findUnique({
      where: { id: sessao.clinicaId },
      select: {
        id: true,
        nome: true,
        cnpj: true,
        telefone: true,
        email: true,
        especialidadePrincipal: true,
        especialidadesAtivas: true,
      },
    });
    return NextResponse.json(clinica);
  });
}

export async function PATCH(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("configuracoes:escrever");
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) throw new ApiError(400, "Dados inválidos.", "VALIDACAO");

    const ativas = Array.from(new Set([...parsed.data.especialidadesAtivas, parsed.data.especialidadePrincipal]));
    const atualizada = await prisma.clinica.update({
      where: { id: sessao.clinicaId },
      data: {
        especialidadePrincipal: parsed.data.especialidadePrincipal,
        especialidadesAtivas: ativas,
      },
      select: { id: true, especialidadePrincipal: true, especialidadesAtivas: true },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "CONFIG_ESPECIALIDADES_ALTERAR",
      entidade: "Clinica",
      entidadeId: sessao.clinicaId,
      ip: ctx.ip,
      detalhes: { principal: atualizada.especialidadePrincipal },
    });

    return NextResponse.json(atualizada);
  });
}
