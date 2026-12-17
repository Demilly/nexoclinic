import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { RelatoriosClient } from "@/components/relatorios/RelatoriosClient";

export default async function RelatoriosPage() {
  const sessao = await obterSessaoObrigatoria();
  const clinicaId = sessao.clinicaId;

  const podeFinanceiro = temPermissao(sessao.papel, "relatorios:financeiro");
  const isProf = sessao.papel === "PROFISSIONAL";
  const profId = isProf ? sessao.profissionalId : null;
  const profSemVinculo = isProf && !profId;

  const [receitasAgg, totalAtendimentos, totalPacientes, totalProdutos, totalDocs] = await Promise.all([
    podeFinanceiro
      ? prisma.lancamentoFinanceiro.aggregate({
          where: { clinicaId, tipo: "RECEITA", status: "RECEBIDO" },
          _sum: { valorCentavos: true },
        })
      : Promise.resolve({ _sum: { valorCentavos: null } }),
    profSemVinculo
      ? Promise.resolve(0)
      : prisma.agendamento.count({
          where: { clinicaId, ...(profId ? { profissionalId: profId } : {}) },
        }),
    profSemVinculo
      ? Promise.resolve(0)
      : prisma.paciente.count({
          where: { clinicaId, ...(profId ? { profissionalPrincipalId: profId } : {}) },
        }),
    prisma.produto.count({ where: { clinicaId, ativo: true } }),
    podeFinanceiro
      ? prisma.documentoFiscal.count({ where: { clinicaId } })
      : Promise.resolve(0),
  ]);

  return (
    <RelatoriosClient
      podeFinanceiro={podeFinanceiro}
      resumo={{
        faturamentoCentavos: podeFinanceiro ? receitasAgg._sum.valorCentavos ?? 0 : null,
        totalAtendimentos,
        totalPacientes,
        totalProdutos,
        totalDocs: podeFinanceiro ? totalDocs : null,
      }}
    />
  );
}
