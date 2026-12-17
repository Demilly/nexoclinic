"use client";

import { useState, type FormEvent } from "react";
import { Plus, Search, X } from "lucide-react";
import { PageHeader, StatusBadge, type BadgeTone } from "@/components/ui/primitives";
import { iniciaisNome } from "@/lib/format";

type Situacao = "EM_TRATAMENTO" | "ATIVO" | "ALTA" | "INATIVO";

interface PacienteRow {
  id: string;
  nome: string;
  cpf: string | null;
  telefone: string | null;
  email: string | null;
  tratamentoResumo: string | null;
  situacao: Situacao;
  profissionalPrincipal: { id: string; nome: string } | null;
  pacotes: { sessoesContratadas: number; sessoesRealizadas: number }[];
}

const SITUACAO_LABEL: Record<Situacao, { label: string; tone: BadgeTone }> = {
  EM_TRATAMENTO: { label: "Em tratamento", tone: "green" },
  ATIVO: { label: "Ativo", tone: "blue" },
  ALTA: { label: "Alta", tone: "purple" },
  INATIVO: { label: "Inativo", tone: "gray" },
};

export function PacientesClient({
  pacientesIniciais,
  profissionais,
}: {
  pacientesIniciais: PacienteRow[];
  profissionais: { id: string; nome: string }[];
}) {
  const [pacientes, setPacientes] = useState(pacientesIniciais);
  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<"TODOS" | Situacao>("TODOS");
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [form, setForm] = useState({
    nome: "",
    cpf: "",
    telefone: "",
    tratamentoResumo: "",
    profissionalPrincipalId: profissionais[0]?.id ?? "",
    situacao: "EM_TRATAMENTO" as Situacao,
  });

  const filtrados = pacientes.filter((p) => {
    if (filtro !== "TODOS" && p.situacao !== filtro) return false;
    if (!busca.trim()) return true;
    const termo = busca.toLowerCase();
    return (
      p.nome.toLowerCase().includes(termo) ||
      (p.cpf ?? "").toLowerCase().includes(termo) ||
      (p.telefone ?? "").toLowerCase().includes(termo)
    );
  });

  async function criarPaciente(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro(null);
    try {
      const res = await fetch("/api/pacientes", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Erro ao cadastrar paciente");
        return;
      }
      setPacientes((prev) => [...prev, data].sort((a, b) => a.nome.localeCompare(b.nome)));
      setModalAberto(false);
      setForm({
        nome: "",
        cpf: "",
        telefone: "",
        tratamentoResumo: "",
        profissionalPrincipalId: profissionais[0]?.id ?? "",
        situacao: "EM_TRATAMENTO",
      });
    } finally {
      setSalvando(false);
    }
  }

  const contagens = {
    TODOS: pacientes.length,
    EM_TRATAMENTO: pacientes.filter((p) => p.situacao === "EM_TRATAMENTO").length,
    ATIVO: pacientes.filter((p) => p.situacao === "ATIVO").length,
    ALTA: pacientes.filter((p) => p.situacao === "ALTA").length,
    INATIVO: pacientes.filter((p) => p.situacao === "INATIVO").length,
  };

  return (
    <div>
      <PageHeader
        titulo="Pacientes"
        subtitulo="Cadastro, busca e ficha completa dos pacientes"
        acao={
          <button
            type="button"
            onClick={() => setModalAberto(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo paciente
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E928C]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou CPF"
            className="w-full rounded-lg border border-[#DCE3E0] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm focus:border-[#0F7659] focus:bg-white focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {(["TODOS", "EM_TRATAMENTO", "ATIVO", "ALTA", "INATIVO"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFiltro(st)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors ${
                filtro === st
                  ? "bg-[#0B241E] text-white"
                  : "bg-[#F3F6F5] text-[#425851] hover:bg-[#E5ECE9]"
              }`}
            >
              {st === "TODOS" ? "Todos" : SITUACAO_LABEL[st].label} {contagens[st]}
            </button>
          ))}
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
        <table className="w-full text-left text-sm">
          <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
            <tr>
              <th className="px-4 py-3 font-medium">Paciente</th>
              <th className="px-4 py-3 font-medium">CPF</th>
              <th className="px-4 py-3 font-medium">Telefone</th>
              <th className="px-4 py-3 font-medium">Tratamento</th>
              <th className="px-4 py-3 font-medium">Sessões</th>
              <th className="px-4 py-3 font-medium">Situação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFF3F1]">
            {filtrados.map((p) => {
              const pac = p.pacotes[0];
              const badge = SITUACAO_LABEL[p.situacao];
              return (
                <tr key={p.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E6F6EF] text-xs font-semibold text-[#0F7659]">
                        {iniciaisNome(p.nome)}
                      </div>
                      <div>
                        <p className="font-medium text-[#11231E]">{p.nome}</p>
                        <p className="text-xs text-[#5C706A]">
                          {p.profissionalPrincipal?.nome ?? "Sem profissional"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#425851]">{p.cpf ?? "—"}</td>
                  <td className="px-4 py-3 text-[#425851]">{p.telefone ?? "—"}</td>
                  <td className="px-4 py-3 text-[#11231E]">{p.tratamentoResumo ?? "—"}</td>
                  <td className="px-4 py-3 text-[#425851]">
                    {pac ? `${pac.sessoesRealizadas} de ${pac.sessoesContratadas} sessões` : "Avulso"}
                  </td>
                  <td className="px-4 py-3">
                    <StatusBadge label={badge.label} tone={badge.tone} />
                  </td>
                </tr>
              );
            })}
            {filtrados.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-sm text-[#5C706A]">
                  Nenhum paciente encontrado.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={criarPaciente} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#11231E]">Novo paciente</h3>
              <button type="button" onClick={() => setModalAberto(false)} className="text-[#5C706A]">
                <X className="h-5 w-5" />
              </button>
            </div>

            {erro && <p className="mt-3 rounded-lg bg-[#FEECEC] p-2.5 text-xs text-[#C62828]">{erro}</p>}

            <div className="mt-4 space-y-3">
              <input
                required
                placeholder="Nome completo"
                value={form.nome}
                onChange={(e) => setForm({ ...form, nome: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <input
                  placeholder="CPF"
                  value={form.cpf}
                  onChange={(e) => setForm({ ...form, cpf: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  placeholder="Telefone"
                  value={form.telefone}
                  onChange={(e) => setForm({ ...form, telefone: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
              </div>
              <input
                placeholder="Tratamento principal (ex.: Fisioterapia ortopédica)"
                value={form.tratamentoResumo}
                onChange={(e) => setForm({ ...form, tratamentoResumo: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.profissionalPrincipalId}
                  onChange={(e) => setForm({ ...form, profissionalPrincipalId: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="">Sem profissional</option>
                  {profissionais.map((pr) => (
                    <option key={pr.id} value={pr.id}>
                      {pr.nome}
                    </option>
                  ))}
                </select>
                <select
                  value={form.situacao}
                  onChange={(e) => setForm({ ...form, situacao: e.target.value as Situacao })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="EM_TRATAMENTO">Em tratamento</option>
                  <option value="ATIVO">Ativo</option>
                  <option value="ALTA">Alta</option>
                  <option value="INATIVO">Inativo</option>
                </select>
              </div>
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setModalAberto(false)}
                className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm text-[#425851]"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={salvando}
                className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
              >
                {salvando ? "Salvando..." : "Salvar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
