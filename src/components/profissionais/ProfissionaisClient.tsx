"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  KpiCard,
  ModalDialog,
  PageHeader,
  StatusBadge,
} from "@/components/ui/primitives";
import { formatarMoeda, iniciaisNome } from "@/lib/format";

type Horarios = Record<"manha" | "tarde", Record<"seg" | "ter" | "qua" | "qui" | "sex" | "sab", boolean>>;

interface ProfRow {
  id: string;
  nome: string;
  especialidade: string;
  registroConselho: string | null;
  comissaoPercentual: number;
  disponivelAgendamento: boolean;
  horariosJson: unknown;
  unidade: { nome: string };
  _count: { agendamentos: number };
}

const DIAS: { key: keyof Horarios["manha"]; label: string }[] = [
  { key: "seg", label: "SEG" },
  { key: "ter", label: "TER" },
  { key: "qua", label: "QUA" },
  { key: "qui", label: "QUI" },
  { key: "sex", label: "SEX" },
  { key: "sab", label: "SÁB" },
];

const HORARIO_DEFAULT: Horarios = {
  manha: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: true },
  tarde: { seg: true, ter: true, qua: true, qui: true, sex: true, sab: false },
};

function lerHorarios(raw: unknown): Horarios {
  if (raw && typeof raw === "object" && "manha" in raw && "tarde" in raw) return raw as Horarios;
  return HORARIO_DEFAULT;
}

export function ProfissionaisClient({ iniciais }: { iniciais: ProfRow[] }) {
  const [lista, setLista] = useState(iniciais);
  const [selecionadoId, setSelecionadoId] = useState(iniciais[0]?.id ?? "");
  const [modalAberto, setModalAberto] = useState(false);
  const [form, setForm] = useState({ nome: "", especialidade: "Fisioterapia", registroConselho: "", comissaoPercentual: 40 });
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const ativo = lista.find((p) => p.id === selecionadoId) ?? lista[0];

  async function atualizarProf(id: string, patch: Record<string, unknown>) {
    setFeedback(null);
    try {
      const res = await fetch(`/api/profissionais/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(patch),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao atualizar profissional." });
        return;
      }
      setLista((prev) => prev.map((p) => (p.id === id ? data : p)));
      setFeedback({ tipo: "sucesso", texto: "Alteração salva." });
    } catch {
      setFeedback({ tipo: "erro", texto: "Falha de conexão." });
    }
  }

  async function alternarTurno(turno: "manha" | "tarde", dia: keyof Horarios["manha"]) {
    if (!ativo) return;
    const atual = lerHorarios(ativo.horariosJson);
    const novo: Horarios = { ...atual, [turno]: { ...atual[turno], [dia]: !atual[turno][dia] } };
    await atualizarProf(ativo.id, { horariosJson: novo });
  }

  async function criarProfissional(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/profissionais", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, comissaoPercentual: Number(form.comissaoPercentual) }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao cadastrar profissional." });
        return;
      }
      setLista((prev) => [...prev, data].sort((a, b) => a.nome.localeCompare(b.nome)));
      setSelecionadoId(data.id);
      setModalAberto(false);
      setForm({ nome: "", especialidade: "Fisioterapia", registroConselho: "", comissaoPercentual: 40 });
      setFeedback({ tipo: "sucesso", texto: "Profissional cadastrado com sucesso." });
    } finally {
      setSalvando(false);
    }
  }

  const horarios = ativo ? lerHorarios(ativo.horariosJson) : HORARIO_DEFAULT;
  const comissaoPrevista = ativo ? Math.round(ativo._count.agendamentos * 18000 * (ativo.comissaoPercentual / 100)) : 0;

  return (
    <div>
      <PageHeader
        titulo="Profissionais"
        subtitulo="Equipe, registros, horários e comissões"
        acao={
          <button
            type="button"
            onClick={() => setModalAberto(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo profissional
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      {lista.length === 0 ? (
        <EmptyState titulo="Nenhum profissional cadastrado" />
      ) : (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            {lista.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelecionadoId(p.id)}
                className={`flex items-center justify-between rounded-xl border p-4 text-left transition-colors ${
                  ativo?.id === p.id
                    ? "border-[#0F7659] bg-[#F3FAF7]"
                    : "border-[#E5EAE8] bg-white hover:border-[#BFD4CC]"
                }`}
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#0F7659] text-sm font-semibold text-white">
                    {iniciaisNome(p.nome)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-[#11231E]">{p.nome}</p>
                    <p className="text-xs text-[#5C706A]">
                      {p.especialidade} · {p._count.agendamentos} atend.
                    </p>
                  </div>
                </div>
                <StatusBadge label={p.disponivelAgendamento ? "Ativo(a)" : "Pausado"} tone={p.disponivelAgendamento ? "green" : "gray"} />
              </button>
            ))}
          </div>

          {ativo && (
            <div className="mt-5 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#E5EAE8] bg-white p-5">
                <div className="flex items-center gap-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-full bg-[#0F7659] text-base font-semibold text-white">
                    {iniciaisNome(ativo.nome)}
                  </div>
                  <div>
                    <h2 className="text-lg font-semibold text-[#11231E]">{ativo.nome}</h2>
                    <p className="text-xs text-[#5C706A]">
                      {ativo.especialidade} · {ativo.registroConselho ?? "Sem registro"} · {ativo.unidade.nome}
                    </p>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-sm text-[#11231E]">
                  <input
                    type="checkbox"
                    checked={ativo.disponivelAgendamento}
                    onChange={(e) => atualizarProf(ativo.id, { disponivelAgendamento: e.target.checked })}
                    className="h-4 w-4 accent-[#0F7659]"
                  />
                  Disponível para agendamento
                </label>
              </div>

              <div className="grid gap-4 sm:grid-cols-3">
                <KpiCard titulo="Atendimentos registrados" valor={ativo._count.agendamentos} />
                <KpiCard titulo="Comissão por sessão" valor={`${ativo.comissaoPercentual}%`} />
                <KpiCard titulo="Comissão estimada" valor={formatarMoeda(comissaoPrevista)} destaque="green" />
              </div>

              <div className="rounded-xl border border-[#E5EAE8] bg-white p-5">
                <h3 className="text-sm font-semibold text-[#11231E]">Horários disponíveis</h3>
                <p className="mt-0.5 text-xs text-[#5C706A]">Clique para abrir ou fechar um turno na agenda.</p>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-center text-xs">
                    <thead>
                      <tr className="text-[#5C706A]">
                        <th className="pb-2 text-left font-medium">TURNO</th>
                        {DIAS.map((d) => (<th key={d.key} className="pb-2 font-medium">{d.label}</th>))}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EFF3F1]">
                      {(
                        [
                          { key: "manha", label: "MANHÃ · 07–12H" },
                          { key: "tarde", label: "TARDE · 13–18H" },
                        ] as const
                      ).map((turno) => (
                        <tr key={turno.key}>
                          <td className="py-2.5 text-left font-medium text-[#425851]">{turno.label}</td>
                          {DIAS.map((d) => {
                            const aberto = horarios[turno.key][d.key];
                            return (
                              <td key={d.key} className="py-2.5">
                                <button
                                  type="button"
                                  onClick={() => alternarTurno(turno.key, d.key)}
                                  className={`rounded-lg px-3 py-1.5 font-medium transition-colors ${
                                    aberto
                                      ? "bg-[#E6F6EF] text-[#0F7659] hover:bg-[#D1EFE2]"
                                      : "bg-[#F1F4F3] text-[#5C706A] hover:bg-[#E2E8E6]"
                                  }`}
                                >
                                  {aberto ? "Aberto" : "Fechado"}
                                </button>
                              </td>
                            );
                          })}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </>
      )}

      <ModalDialog aberto={modalAberto} titulo="Novo profissional" onFechar={() => setModalAberto(false)}>
        <form onSubmit={criarProfissional} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Nome completo *</label>
            <input required value={form.nome} onChange={(e) => setForm({ ...form, nome: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Especialidade *</label>
            <input required value={form.especialidade} onChange={(e) => setForm({ ...form, especialidade: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Registro conselho</label>
              <input value={form.registroConselho} onChange={(e) => setForm({ ...form, registroConselho: e.target.value })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm" />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Comissão (%)</label>
              <input type="number" min={0} max={100} value={form.comissaoPercentual} onChange={(e) => setForm({ ...form, comissaoPercentual: Number(e.target.value) })} className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums" />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalAberto(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">Cancelar</button>
            <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
              {salvando ? "Salvando..." : "Salvar"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
