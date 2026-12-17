import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { RelatoriosClient } from "@/components/relatorios/RelatoriosClient";

export default async function RelatoriosPage() {
  const sessao = await obterSessaoObrigatoria();
  const clinicaId = sessao.clinicaId;

  const [receitasAgg, totalAtendimentos, totalPacientes, totalProdutos, totalDocs] = await Promise.all([
    prisma.lancamentoFinanceiro.aggregate({
      where: { clinicaId, tipo: "RECEITA", status: "RECEBIDO" },
      _sum: { valorCentavos: true },
    }),
    prisma.agendamento.count({ where: { clinicaId } }),
    prisma.paciente.count({ where: { clinicaId } }),
    prisma.produto.count({ where: { clinicaId, ativo: true } }),
    prisma.documentoFiscal.count({ where: { clinicaId } }),
  ]);

  return (
    <RelatoriosClient
      resumo={{
        faturamentoCentavos: receitasAgg._sum.valorCentavos ?? 0,
        totalAtendimentos,
        totalPacientes,
        totalProdutos,
        totalDocs,
      }}
    />
  );
}
