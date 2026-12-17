"use client";

import { useState } from "react";
import { Download } from "lucide-react";
import { PageHeader } from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface Resumo {
  faturamentoCentavos: number | null;
  totalAtendimentos: number;
  totalPacientes: number;
  totalProdutos: number;
  totalDocs: number | null;
}

const CARDS = [
  { key: "faturamento", titulo: "Faturamento", desc: "Receitas por período, serviço e forma de pagamento", financeiro: true },
  { key: "atendimentos", titulo: "Atendimentos", desc: "Realizados, cancelados e faltas", financeiro: false },
  { key: "pacientes", titulo: "Pacientes", desc: "Novos, ativos, altas e inativos", financeiro: false },
  { key: "estoque", titulo: "Estoque", desc: "Giro, produtos abaixo do mínimo e valor parado", financeiro: false },
  { key: "fiscal", titulo: "Documentos fiscais", desc: "NFS-e, NF-e e NFC-e por situação", financeiro: true },
] as const;

export function RelatoriosClient({
  resumo,
  podeFinanceiro,
}: {
  resumo: Resumo;
  podeFinanceiro: boolean;
}) {
  const visiveis = CARDS.filter((c) => !c.financeiro || podeFinanceiro);
  const [ativo, setAtivo] = useState<(typeof CARDS)[number]["key"]>(visiveis[0]?.key ?? "atendimentos");

  const valorDestaque =
    ativo === "faturamento" && resumo.faturamentoCentavos !== null
      ? formatarMoeda(resumo.faturamentoCentavos)
      : ativo === "atendimentos"
        ? `${resumo.totalAtendimentos} agendamentos`
        : ativo === "pacientes"
          ? `${resumo.totalPacientes} pacientes`
          : ativo === "estoque"
            ? `${resumo.totalProdutos} produtos`
            : `${resumo.totalDocs ?? 0} documentos`;

  return (
    <div>
      <PageHeader
        titulo="Relatórios"
        subtitulo="Indicadores em tempo real do PostgreSQL com exportação de planilha CSV"
      />

      <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {visiveis.map((c) => (
            <button
              key={c.key}
              type="button"
              onClick={() => setAtivo(c.key)}
              className={`rounded-xl border p-5 text-left transition-colors ${
                ativo === c.key
                  ? "border-[#0F7659] bg-[#F3FAF7]"
                  : "border-[#E5EAE8] bg-white hover:border-[#BFD4CC]"
              }`}
            >
              <p className="text-sm font-semibold text-[#11231E]">{c.titulo}</p>
              <p className="mt-1.5 text-xs leading-relaxed text-[#5C706A]">{c.desc}</p>
            </button>
          ))}
        </div>

        <aside className="h-fit rounded-xl border border-[#E5EAE8] bg-white p-5">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-[#5C706A]">
            Prévia do relatório
          </p>
          <h3 className="mt-1 text-lg font-semibold text-[#11231E]">
            {visiveis.find((c) => c.key === ativo)?.titulo}
          </h3>
          <p className="mt-3 text-3xl font-semibold tabular-nums text-[#11231E]">{valorDestaque}</p>
          <p className="mt-1 text-xs text-[#5C706A]">Dados consolidados da clínica no PostgreSQL.</p>

          <div className="mt-6 flex flex-col gap-2">
            <a
              href={`/api/relatorios/csv?tipo=${ativo}`}
              className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0F7659] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46]"
            >
              <Download className="h-4 w-4" />
              Exportar planilha (CSV)
            </a>
          </div>
        </aside>
      </div>
    </div>
  );
}
