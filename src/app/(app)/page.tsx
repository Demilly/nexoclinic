import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { temPermissao } from "@/lib/autorizacao";
import { formatarMoeda } from "@/lib/format";
import { EmptyState, KpiCard, PageHeader, StatusBadge } from "@/components/ui/primitives";

export default async function VisaoGeralPage() {
  const sessao = await obterSessaoObrigatoria();
  const clinicaId = sessao.clinicaId;

  const podeFinanceiro = temPermissao(sessao.papel, "financeiro:ler");
  const podeFiscal = temPermissao(sessao.papel, "fiscal:ler");
  const podeAgenda = temPermissao(sessao.papel, "agenda:ler");
  const isProfissional = sessao.papel === "PROFISSIONAL";
  const profId = isProfissional ? sessao.profissionalId : null;
  const profSemVinculo = isProfissional && !profId;

  const [totalPacientes, agendamentos, lancamentos, produtos, profissionais, docsRejeitados] =
    await Promise.all([
      profSemVinculo
        ? Promise.resolve(0)
        : prisma.paciente.count({
            where: {
              clinicaId,
              situacao: { not: "INATIVO" },
              ...(profId ? { profissionalPrincipalId: profId } : {}),
            },
          }),
      !podeAgenda || profSemVinculo
        ? Promise.resolve([])
        : prisma.agendamento.findMany({
            where: {
              clinicaId,
              ...(profId ? { profissionalId: profId } : {}),
            },
            include: { paciente: true, profissional: true, sala: true },
            orderBy: { dataHoraInicio: "asc" },
          }),
      podeFinanceiro
        ? prisma.lancamentoFinanceiro.findMany({
            where: { clinicaId },
            orderBy: { criadoEm: "desc" },
            take: 20,
          })
        : Promise.resolve([]),
      prisma.produto.findMany({ where: { clinicaId, ativo: true } }),
      prisma.profissional.findMany({
        where: { clinicaId, ativo: true, ...(profId ? { id: profId } : {}) },
        include: { _count: { select: { agendamentos: true } } },
        orderBy: { nome: "asc" },
      }),
      podeFiscal
        ? prisma.documentoFiscal.count({ where: { clinicaId, status: "REJEITADA" } })
        : Promise.resolve(0),
    ]);

  const receitasCentavos = podeFinanceiro
    ? lancamentos
        .filter((l) => l.tipo === "RECEITA" && l.status === "RECEBIDO")
        .reduce((acc, l) => acc + l.valorCentavos, 0)
    : 0;
  const despesasCentavos = podeFinanceiro
    ? lancamentos
        .filter((l) => l.tipo === "DESPESA" && l.status === "PAGO")
        .reduce((acc, l) => acc + l.valorCentavos, 0)
    : 0;
  const pendentesCentavos = podeFinanceiro
    ? lancamentos
        .filter((l) => l.status === "A_RECEBER" || l.status === "VENCIDO")
        .reduce((acc, l) => acc + l.valorCentavos, 0)
    : 0;
  const vencidosCount = podeFinanceiro
    ? lancamentos.filter((l) => l.status === "VENCIDO").length
    : 0;

  const concluidos = agendamentos.filter((a) => a.status === "CONCLUIDO").length;
  const faltas = agendamentos.filter((a) => a.status === "FALTA").length;
  const estoqueBaixo = produtos.filter((p) => p.estoqueAtual <= p.estoqueMinimo);
  const maxAtendProf = Math.max(1, ...profissionais.map((p) => p._count.agendamentos));

  return (
    <div>
      <PageHeader
        titulo={`Bom dia, ${sessao.nome.split(" ")[0]}`}
        subtitulo="Indicadores em tempo real conforme seu perfil de acesso"
        acao={
          <div className="flex flex-wrap gap-2">
            {temPermissao(sessao.papel, "agenda:escrever") && (
              <Link
                href="/agenda"
                className="inline-flex items-center rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
              >
                + Novo agendamento
              </Link>
            )}
            {temPermissao(sessao.papel, "atendimentos:operar") && (
              <Link
                href="/atendimentos"
                className="inline-flex items-center rounded-lg border border-[#DCE3E0] bg-white px-3.5 py-2 text-sm font-medium text-[#11231E] hover:bg-[#F3F6F5]"
              >
                Atendimentos
              </Link>
            )}
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard titulo="Pacientes ativos" valor={totalPacientes} subtitulo="Base ativa" destaque="green" />
        {podeAgenda && (
          <KpiCard
            titulo="Agendamentos"
            valor={agendamentos.length}
            subtitulo={`${concluidos} concluídos · ${faltas} falta(s)`}
          />
        )}
        {podeFinanceiro && (
          <>
            <KpiCard
              titulo="Receitas recebidas"
              valor={formatarMoeda(receitasCentavos)}
              subtitulo={`Saldo: ${formatarMoeda(receitasCentavos - despesasCentavos)}`}
              destaque="green"
            />
            <KpiCard
              titulo="Valores a receber"
              valor={formatarMoeda(pendentesCentavos)}
              subtitulo={vencidosCount > 0 ? `${vencidosCount} vencido(s)` : "Sem atrasos"}
              destaque={vencidosCount > 0 ? "orange" : "muted"}
            />
          </>
        )}
        <KpiCard
          titulo="Estoque baixo"
          valor={estoqueBaixo.length}
          subtitulo={estoqueBaixo[0]?.nome ?? "Estoque regular"}
          destaque={estoqueBaixo.length > 0 ? "orange" : "muted"}
        />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-3">
        {podeAgenda && (
          <section className="rounded-xl border border-[#E5EAE8] bg-white p-5 lg:col-span-2">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#11231E]">Próximos atendimentos</h2>
              <Link href="/agenda" className="text-xs font-medium text-[#0F7659] hover:underline">
                Abrir agenda
              </Link>
            </div>
            {agendamentos.length === 0 ? (
              <EmptyState titulo="Nenhum agendamento cadastrado" descricao="Crie o primeiro horário na Agenda." />
            ) : (
              <div className="divide-y divide-[#EFF3F1]">
                {agendamentos.slice(0, 6).map((a) => (
                  <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                    <div>
                      <p className="text-sm font-medium text-[#11231E]">
                        <span className="mr-2 tabular-nums text-[#0F7659]">
                          {a.dataHoraInicio.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
                        </span>
                        {a.paciente.nome}
                      </p>
                      <p className="text-xs text-[#5C706A]">
                        {a.servicoNome} · {a.profissional.nome}
                        {a.sala ? ` · ${a.sala.nome}` : ""}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <StatusBadge
                        label={a.status}
                        tone={a.status === "CONFIRMADO" || a.status === "CONCLUIDO" ? "green" : a.status === "FALTA" ? "orange" : "blue"}
                      />
                      <Link
                        href="/atendimentos"
                        className="rounded-md border border-[#DCE3E0] px-2.5 py-1 text-xs font-medium text-[#11231E] hover:bg-[#F3F6F5]"
                      >
                        Operar
                      </Link>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        )}

        <div className="space-y-6">
          <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#11231E]">Produtividade por profissional</h2>
            <div className="space-y-3">
              {profissionais.map((p) => {
                const pct = Math.round((p._count.agendamentos / maxAtendProf) * 100);
                return (
                  <div key={p.id}>
                    <div className="flex justify-between text-xs">
                      <span className="font-medium text-[#11231E]">
                        {p.nome} · <span className="text-[#5C706A]">{p.especialidade}</span>
                      </span>
                      <span className="font-semibold tabular-nums text-[#11231E]">{p._count.agendamentos}</span>
                    </div>
                    <div className="mt-1 h-2 overflow-hidden rounded-full bg-[#EFF3F1]">
                      <div className="h-full rounded-full bg-[#0F7659]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
            <h2 className="mb-3 text-sm font-semibold text-[#11231E]">Alertas importantes</h2>
            <div className="space-y-2 text-xs">
              {podeFinanceiro && vencidosCount > 0 && (
                <Link href="/financeiro" className="block rounded-lg bg-[#FFF1E6] p-3 text-[#B34E08]">
                  <p className="font-semibold">{vencidosCount} cobrança(s) vencida(s)</p>
                  <p className="mt-0.5">Acessar Financeiro para regularização</p>
                </Link>
              )}
              {estoqueBaixo.map((p) => (
                <Link key={p.id} href="/produtos" className="block rounded-lg bg-[#F6F8F7] p-3 text-[#11231E]">
                  <p className="font-semibold">Estoque baixo: {p.nome}</p>
                  <p className="mt-0.5 text-[#5C706A]">
                    {p.estoqueAtual} un. (mínimo {p.estoqueMinimo})
                  </p>
                </Link>
              ))}
              {podeFiscal && docsRejeitados > 0 && (
                <Link href="/fiscal" className="block rounded-lg bg-[#FEECEC] p-3 text-[#C62828]">
                  <p className="font-semibold">{docsRejeitados} documento(s) fiscal(is) rejeitado(s)</p>
                  <p className="mt-0.5">Revisar na Central Fiscal</p>
                </Link>
              )}
              {(!podeFinanceiro || vencidosCount === 0) &&
                estoqueBaixo.length === 0 &&
                (!podeFiscal || docsRejeitados === 0) && (
                  <p className="text-[#5C706A]">Nenhum alerta crítico no momento.</p>
                )}
            </div>
          </section>
        </div>
      </div>

      {podeFinanceiro && (
        <section className="mt-6 rounded-xl border border-[#E5EAE8] bg-white p-5">
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#11231E]">Últimas movimentações financeiras</h2>
            <Link href="/financeiro" className="text-xs font-medium text-[#0F7659] hover:underline">
              Ver financeiro
            </Link>
          </div>
          {lancamentos.length === 0 ? (
            <EmptyState titulo="Nenhuma movimentação registrada" />
          ) : (
            <div className="divide-y divide-[#EFF3F1]">
              {lancamentos.slice(0, 5).map((l) => (
                <div key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
                  <div>
                    <p className="text-sm font-medium text-[#11231E]">{l.descricao}</p>
                    <p className="text-xs text-[#5C706A]">{l.formaPagamento}</p>
                  </div>
                  <div className="text-right">
                    <p
                      className={`text-sm font-semibold tabular-nums ${
                        l.tipo === "RECEITA" ? "text-[#0F7659]" : "text-[#C62828]"
                      }`}
                    >
                      {l.tipo === "RECEITA" ? "+" : "−"} {formatarMoeda(l.valorCentavos)}
                    </p>
                    <StatusBadge
                      label={l.tipo === "RECEITA" ? "Receita" : "Despesa"}
                      tone={l.tipo === "RECEITA" ? "green" : "red"}
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
