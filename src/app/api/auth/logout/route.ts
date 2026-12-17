import { NextResponse } from "next/server";
import { encerrarSessaoCookie, obterSessao } from "@/lib/auth";
import { comSegurancaApi } from "@/lib/api-handler";
import { registrarAuditoria } from "@/lib/auditoria";

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await obterSessao();
    await encerrarSessaoCookie();
    if (sessao) {
      await registrarAuditoria({
        clinicaId: sessao.clinicaId,
        unidadeId: sessao.unidadeId,
        usuarioId: sessao.usuarioId,
        operacao: "LOGOUT",
        entidade: "Sessao",
        entidadeId: sessao.sessaoId,
        ip: ctx.ip,
        resultado: "SUCESSO",
      });
    }
    return NextResponse.json({ ok: true });
  });
}
