import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { exigirSessao, temPermissao } from "@/lib/autorizacao";

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirSessao();
    const clinicaId = sessao.clinicaId;
    const alertas: { id: string; nivel: "orange" | "red" | "blue"; titulo: string; detalhe: string; href: string }[] = [];

    if (temPermissao(sessao.papel, "financeiro:ler")) {
      const vencidos = await prisma.lancamentoFinanceiro.count({
        where: { clinicaId, status: "VENCIDO" },
      });
      if (vencidos > 0) {
        alertas.push({
          id: "fin-vencidos",
          nivel: "red",
          titulo: `${vencidos} cobrança(s) vencida(s)`,
          detalhe: "Verifique lançamentos em aberto no Financeiro",
          href: "/financeiro",
        });
      }
    }

    if (temPermissao(sessao.papel, "produtos:ler")) {
      const produtos = await prisma.produto.findMany({
        where: { clinicaId, ativo: true },
        select: { id: true, nome: true, estoqueAtual: true, estoqueMinimo: true },
      });
      for (const p of produtos.filter((x) => x.estoqueAtual <= x.estoqueMinimo).slice(0, 3)) {
        alertas.push({
          id: `est-${p.id}`,
          nivel: "orange",
          titulo: `Estoque baixo: ${p.nome}`,
          detalhe: `${p.estoqueAtual} un. (mínimo ${p.estoqueMinimo})`,
          href: "/produtos",
        });
      }
    }

    if (temPermissao(sessao.papel, "fiscal:ler")) {
      const rejeitadas = await prisma.documentoFiscal.count({
        where: { clinicaId, status: "REJEITADA" },
      });
      if (rejeitadas > 0) {
        alertas.push({
          id: "fisc-rej",
          nivel: "red",
          titulo: `${rejeitadas} documento(s) fiscal(is) rejeitado(s)`,
          detalhe: "Corrija e reenvie na Central Fiscal",
          href: "/fiscal",
        });
      }
    }

    return NextResponse.json({ alertas });
  });
}
