"use client";

import { useState } from "react";
import { FeedbackBanner, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { formatarMoeda } from "@/lib/format";

interface PlanoItem {
  id: string;
  codigo: string;
  nome: string;
  descricao: string | null;
  valorMensalCentavos: number;
  limiteUsuariosPadrao: number;
  limiteUnidadesPadrao: number;
  ativo: boolean;
  clinicasVinculadas: number;
}

export function PlanosClient({ planosIniciais }: { planosIniciais: PlanoItem[] }) {
  const [planos, setPlanos] = useState(planosIniciais);
  const [salvandoId, setSalvandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  async function salvarPlano(p: PlanoItem) {
    setSalvandoId(p.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/planos", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          id: p.id,
          nome: p.nome,
          descricao: p.descricao,
          valorMensalCentavos: p.valorMensalCentavos,
          limiteUsuariosPadrao: p.limiteUsuariosPadrao,
          limiteUnidadesPadrao: p.limiteUnidadesPadrao,
          ativo: p.ativo,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao atualizar plano." });
        return;
      }
      setFeedback({ tipo: "sucesso", texto: `Plano "${p.nome}" atualizado (sem cobrança automática).` });
    } finally {
      setSalvandoId(null);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Planos e Assinaturas"
        subtitulo="Catálogo de planos da plataforma — valores de referência e limites padrão (sem cobrança real ativa)"
      />
      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="grid gap-4 md:grid-cols-2">
        {planos.map((p) => (
          <div key={p.id} className="rounded-xl border border-[#E5EAE8] bg-white p-5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-base font-semibold text-[#11231E]">{p.nome}</p>
                <p className="font-mono text-[11px] text-[#5C706A]">{p.codigo}</p>
              </div>
              <StatusBadge label={`${p.clinicasVinculadas} clínica(s)`} tone="green" />
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Mensalidade (centavos)</label>
                <input
                  type="number"
                  min={0}
                  value={p.valorMensalCentavos}
                  onChange={(e) =>
                    setPlanos((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, valorMensalCentavos: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-1.5 text-sm tabular-nums"
                />
                <p className="mt-0.5 text-[11px] text-[#0F7659]">{formatarMoeda(p.valorMensalCentavos)}/mês</p>
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Usuários padrão</label>
                <input
                  type="number"
                  min={1}
                  value={p.limiteUsuariosPadrao}
                  onChange={(e) =>
                    setPlanos((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, limiteUsuariosPadrao: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="mb-1 block font-medium text-[#2A3E38]">Unidades padrão</label>
                <input
                  type="number"
                  min={1}
                  value={p.limiteUnidadesPadrao}
                  onChange={(e) =>
                    setPlanos((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, limiteUnidadesPadrao: Number(e.target.value) } : x))
                    )
                  }
                  className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-1.5 text-sm tabular-nums"
                />
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between border-t border-[#EFF3F1] pt-3">
              <label className="flex items-center gap-2">
                <input
                  type="checkbox"
                  checked={p.ativo}
                  onChange={(e) =>
                    setPlanos((prev) => prev.map((x) => (x.id === p.id ? { ...x, ativo: e.target.checked } : x)))
                  }
                  className="accent-[#0F7659]"
                />
                Plano ativo para novas clínicas
              </label>
              <button
                type="button"
                disabled={salvandoId === p.id}
                onClick={() => salvarPlano(p)}
                className="rounded-lg bg-[#0F7659] px-3.5 py-1.5 font-medium text-white hover:bg-[#0B5E46]"
              >
                {salvandoId === p.id ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
