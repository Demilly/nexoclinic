import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { formatarMoeda } from "@/lib/format";
import { KpiCard, PageHeader, StatusBadge } from "@/components/ui/primitives";

export default async function VisaoGeralPage() {
  const sessao = await obterSessaoObrigatoria();
  const clinicaId = sessao.clinicaId;

  const [totalPacientes, agendamentosHoje, lancamentos, produtosBaixos] = await Promise.all([
    prisma.paciente.count({ where: { clinicaId, situacao: { not: "INATIVO" } } }),
    prisma.agendamento.findMany({
      where: { clinicaId },
      include: { paciente: true, profissional: true },
      orderBy: { dataHoraInicio: "asc" },
      take: 6,
    }),
    prisma.lancamentoFinanceiro.findMany({
      where: { clinicaId },
      orderBy: { criadoEm: "desc" },
      take: 5,
    }),
    prisma.produto.findMany({ where: { clinicaId, ativo: true } }),
  ]);

  const receitasCentavos = lancamentos
    .filter((l) => l.tipo === "RECEITA" && l.status === "RECEBIDO")
    .reduce((acc, l) => acc + l.valorCentavos, 0);

  const estoqueBaixo = produtosBaixos.filter((p) => p.estoqueAtual <= p.estoqueMinimo);

  return (
    <div>
      <PageHeader
        titulo={`Bom dia, ${sessao.nome.split(" ")[0]}`}
        subtitulo="Visão geral em tempo real conectada ao PostgreSQL"
        acao={
          <Link
            href="/configuracoes"
            className="inline-flex items-center rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            Configurar especialidades
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard titulo="Pacientes ativos" valor={totalPacientes} subtitulo="Base ativa da clínica" destaque="green" />
        <KpiCard titulo="Atendimentos agendados" valor={agendamentosHoje.length} subtitulo="Próximos horários" />
        <KpiCard
          titulo="Receitas recebidas"
          valor={formatarMoeda(receitasCentavos)}
          subtitulo="Lançamentos confirmados"
          destaque="green"
        />
        <KpiCard
          titulo="Itens abaixo do mínimo"
          valor={estoqueBaixo.length}
          subtitulo={estoqueBaixo[0] ? `${estoqueBaixo[0].nome}` : "Estoque regular"}
          destaque={estoqueBaixo.length > 0 ? "orange" : "muted"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#11231E]">Próximos atendimentos</h2>
            <span className="text-xs text-[#5C706A]">Bloco 3 habilitará agenda completa</span>
          </div>
          <div className="divide-y divide-[#EFF3F1]">
            {agendamentosHoje.map((a) => (
              <div key={a.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-[#11231E]">{a.paciente.nome}</p>
                  <p className="text-xs text-[#5C706A]">
                    {a.servicoNome} · {a.profissional.nome}
                  </p>
                </div>
                <StatusBadge
                  label={a.status === "CONFIRMADO" ? "Confirmado" : "Agendado"}
                  tone={a.status === "CONFIRMADO" ? "green" : "blue"}
                />
              </div>
            ))}
          </div>
        </section>

        <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
          <h2 className="mb-4 text-sm font-semibold text-[#11231E]">Últimas movimentações</h2>
          <div className="divide-y divide-[#EFF3F1]">
            {lancamentos.map((l) => (
              <div key={l.id} className="flex items-center justify-between py-3">
                <div>
                  <p className="text-sm font-medium text-[#11231E]">{l.descricao}</p>
                  <p className="text-xs text-[#5C706A]">{l.formaPagamento}</p>
                </div>
                <div className="text-right">
                  <p
                    className={`text-sm font-semibold ${
                      l.tipo === "RECEITA" ? "text-[#0F7659]" : "text-[#C62828]"
                    }`}
                  >
                    {l.tipo === "RECEITA" ? "+" : "−"} {formatarMoeda(l.valorCentavos)}
                  </p>
                  <StatusBadge label={l.tipo === "RECEITA" ? "Receita" : "Despesa"} tone={l.tipo === "RECEITA" ? "green" : "red"} />
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
