import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { FinanceiroClient } from "@/components/financeiro/FinanceiroClient";

export default async function FinanceiroPage() {
  const sessao = await obterSessaoObrigatoria();
  if (!temPermissao(sessao.papel, "financeiro:ler")) redirect("/");

  const lancamentos = await prisma.lancamentoFinanceiro.findMany({
    where: { clinicaId: sessao.clinicaId },
    orderBy: { dataVencimento: "desc" },
  });

  const serializados = lancamentos.map((l) => ({
    ...l,
    dataVencimento: l.dataVencimento.toISOString(),
    dataPagamento: l.dataPagamento?.toISOString() ?? null,
    criadoEm: l.criadoEm.toISOString(),
  }));

  return <FinanceiroClient iniciais={serializados} />;
}
