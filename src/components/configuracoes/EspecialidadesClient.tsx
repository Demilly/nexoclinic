"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Check } from "lucide-react";
import { CATALOGO_ESPECIALIDADES } from "@/lib/especialidades";
import { StatusBadge } from "@/components/ui/primitives";

interface Props {
  principalInicial: string;
  ativasInicial: string[];
}

export function EspecialidadesClient({ principalInicial, ativasInicial }: Props) {
  const router = useRouter();
  const [principal, setPrincipal] = useState(principalInicial);
  const [ativas, setAtivas] = useState<string[]>(ativasInicial);
  const [selecionada, setSelecionada] = useState(principalInicial);
  const [salvando, setSalvando] = useState(false);
  const [mensagem, setMensagem] = useState<string | null>(null);

  const defSelecionada =
    CATALOGO_ESPECIALIDADES.find((e) => e.nome === selecionada) ?? CATALOGO_ESPECIALIDADES[0];
  const estaAtiva = ativas.includes(defSelecionada.nome);

  function alternarAtiva(nome: string) {
    if (ativas.includes(nome)) {
      if (ativas.length === 1) return;
      const proximas = ativas.filter((a) => a !== nome);
      setAtivas(proximas);
      if (principal === nome) setPrincipal(proximas[0]);
    } else {
      setAtivas([...ativas, nome]);
    }
  }

  async function salvar() {
    setSalvando(true);
    setMensagem(null);
    try {
      const res = await fetch("/api/configuracoes/especialidades", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          especialidadePrincipal: principal,
          especialidadesAtivas: ativas,
        }),
      });
      if (!res.ok) {
        setMensagem("Erro ao salvar alterações.");
        return;
      }
      setMensagem("Especialidades salvas no PostgreSQL.");
      router.refresh();
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div className="rounded-xl border border-[#E5EAE8] bg-white p-6">
      <h2 className="text-lg font-semibold text-[#11231E]">Especialidades</h2>
      <p className="mt-1 text-sm text-[#5C706A]">
        Escolha as especialidades da clínica. Cada uma adapta os recursos clínicos (prontuário,
        avaliações e evolução). Cadastro, agenda, financeiro, estoque e fiscal continuam iguais.
      </p>

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {CATALOGO_ESPECIALIDADES.map((esp) => {
          const ativa = ativas.includes(esp.nome);
          const isPrincipal = principal === esp.nome;
          const isSel = selecionada === esp.nome;

          return (
            <button
              key={esp.nome}
              type="button"
              onClick={() => setSelecionada(esp.nome)}
              className={`rounded-xl border p-4 text-left transition-colors ${
                isSel
                  ? "border-[#0F7659] bg-[#F3FAF7]"
                  : "border-[#E5EAE8] bg-white hover:border-[#BFD4CC]"
              }`}
            >
              <p className="text-sm font-semibold text-[#11231E]">{esp.nome}</p>
              <div className="mt-2">
                {isPrincipal ? (
                  <StatusBadge label="Ativa · principal" tone="green" />
                ) : ativa ? (
                  <StatusBadge label="Ativa" tone="green" />
                ) : (
                  <StatusBadge label="Disponível" tone="gray" />
                )}
              </div>
            </button>
          );
        })}
      </div>

      <div className="mt-5 grid gap-6 rounded-xl border border-[#D8EAE2] bg-[#F5FBF8] p-5 md:grid-cols-2">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5C706A]">
            Recursos clínicos
          </p>
          <p className="mt-1 text-base font-semibold text-[#11231E]">{defSelecionada.nome}</p>
          <ul className="mt-3 space-y-1.5 text-sm text-[#2A3E38]">
            {defSelecionada.recursosClinicos.map((item) => (
              <li key={item} className="flex items-center gap-2">
                <Check className="h-4 w-4 text-[#0F7659]" />
                <span>{item}</span>
              </li>
            ))}
          </ul>

          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => alternarAtiva(defSelecionada.nome)}
              className="rounded-lg border border-[#C9D9D3] bg-white px-3 py-1.5 text-xs font-medium text-[#11231E] hover:bg-[#EFF5F3]"
            >
              {estaAtiva ? `Desativar ${defSelecionada.nome}` : `Ativar ${defSelecionada.nome}`}
            </button>

            {estaAtiva && principal !== defSelecionada.nome && (
              <button
                type="button"
                onClick={() => setPrincipal(defSelecionada.nome)}
                className="rounded-lg border border-[#0F7659] bg-white px-3 py-1.5 text-xs font-medium text-[#0F7659] hover:bg-[#E6F6EF]"
              >
                Definir como principal
              </button>
            )}
          </div>
        </div>

        <div>
          <p className="text-xs font-semibold uppercase tracking-wide text-[#5C706A]">
            Núcleo administrativo
          </p>
          <p className="mt-2 text-sm text-[#2A3E38]">
            Agenda · Pacientes · Atendimentos · Financeiro · Produtos e estoque · Fiscal · Relatórios
          </p>
          <p className="mt-1 text-xs text-[#5C706A]">Igual em todas as especialidades.</p>
        </div>
      </div>

      <div className="mt-5 flex items-center justify-between">
        <p className="text-xs font-medium text-[#0F7659]">{mensagem ?? ""}</p>
        <button
          type="button"
          onClick={salvar}
          disabled={salvando}
          className="rounded-lg bg-[#0F7659] px-5 py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46] disabled:opacity-60"
        >
          {salvando ? "Salvando..." : "Salvar alterações"}
        </button>
      </div>
    </div>
  );
}
