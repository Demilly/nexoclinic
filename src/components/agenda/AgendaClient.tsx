"use client";

import { useState, type FormEvent } from "react";
import { Plus } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  ModalDialog,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";

type Status = "AGENDADO" | "CONFIRMADO" | "EM_ATENDIMENTO" | "CONCLUIDO" | "CANCELADO" | "FALTA";

interface AgItem {
  id: string;
  servicoNome: string;
  dataHoraInicio: string;
  dataHoraFim: string;
  status: Status;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string };
  sala: { id: string; nome: string } | null;
}

const STATUS_META: Record<Status, { label: string; tone: BadgeTone; card: string }> = {
  AGENDADO: { label: "Agendado", tone: "blue", card: "bg-[#E8F1FD] border-[#C5DCFA]" },
  CONFIRMADO: { label: "Confirmado", tone: "green", card: "bg-[#E6F6EF] border-[#BCEAD5]" },
  EM_ATENDIMENTO: { label: "Em atendimento", tone: "purple", card: "bg-[#F1EAFF] border-[#D8C5FF]" },
  CONCLUIDO: { label: "Concluído", tone: "gray", card: "bg-[#F1F4F3] border-[#DCE3E0]" },
  CANCELADO: { label: "Cancelado", tone: "gray", card: "bg-[#F5F5F5] border-[#E0E0E0] opacity-70" },
  FALTA: { label: "Falta", tone: "orange", card: "bg-[#FFF1E6] border-[#FAD5B8]" },
};

export function AgendaClient({
  iniciais,
  pacientes,
  profissionais,
  salas,
  horarioAbertura,
  horarioFechamento,
}: {
  iniciais: AgItem[];
  pacientes: { id: string; nome: string }[];
  profissionais: { id: string; nome: string }[];
  salas: { id: string; nome: string }[];
  horarioAbertura: string;
  horarioFechamento: string;
}) {
  const [itens, setItens] = useState(iniciais);
  const [visao, setVisao] = useState<"DIA" | "SEMANA" | "MES">("DIA");
  const [profFiltro, setProfFiltro] = useState("TODOS");
  const [modalNovo, setModalNovo] = useState(false);
  const [detalhe, setDetalhe] = useState<AgItem | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const hojeIso = new Date().toISOString().slice(0, 10);
  const [dataRef, setDataRef] = useState(hojeIso);
  const [form, setForm] = useState({
    pacienteId: pacientes[0]?.id ?? "",
    profissionalId: profissionais[0]?.id ?? "",
    salaId: salas[0]?.id ?? "",
    servicoNome: "Fisioterapia ortopédica",
    data: hojeIso,
    hora: "10:00",
    duracaoMinutos: 60,
  });

  const horaIni = Math.max(5, Number(horarioAbertura.split(":")[0]) || 7);
  const horaFim = Math.min(23, Number(horarioFechamento.split(":")[0]) || 20);
  const horas = Array.from({ length: Math.max(1, horaFim - horaIni + 1) }, (_, idx) => horaIni + idx);

  const filtrados = itens.filter((i) => {
    if (profFiltro !== "TODOS" && i.profissional.id !== profFiltro) return false;
    const diaItem = i.dataHoraInicio.slice(0, 10);
    if (visao === "DIA") return diaItem === dataRef;
    if (visao === "MES") return diaItem.slice(0, 7) === dataRef.slice(0, 7);
    const refTime = new Date(`${dataRef}T12:00:00`).getTime();
    const itemTime = new Date(`${diaItem}T12:00:00`).getTime();
    return Math.abs(itemTime - refTime) <= 3 * 86_400_000;
  });

  async function criar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/agendamentos", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pacienteId: form.pacienteId,
          profissionalId: form.profissionalId,
          salaId: form.salaId || null,
          servicoNome: form.servicoNome,
          dataHoraInicio: `${form.data}T${form.hora}:00`,
          duracaoMinutos: Number(form.duracaoMinutos),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar agendamento." });
        return;
      }
      setItens((prev) => [...prev, data].sort((a, b) => a.dataHoraInicio.localeCompare(b.dataHoraInicio)));
      setModalNovo(false);
      setFeedback({ tipo: "sucesso", texto: "Agendamento criado com sucesso." });
    } catch {
      setFeedback({ tipo: "erro", texto: "Falha de comunicação com o servidor." });
    } finally {
      setSalvando(false);
    }
  }

  async function atualizarStatus(id: string, status: Status) {
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/agendamentos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao atualizar agendamento." });
        return;
      }
      setItens((prev) => prev.map((x) => (x.id === id ? data : x)));
      setDetalhe(data);
      setFeedback({ tipo: "sucesso", texto: `Status atualizado para ${STATUS_META[status].label}.` });
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de rede ao atualizar agendamento." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Agenda"
        subtitulo={`Horários configurados: ${horarioAbertura} às ${horarioFechamento}`}
        acao={
          <button
            type="button"
            onClick={() => setModalNovo(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo agendamento
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <div className="flex flex-wrap items-center gap-2">
          {(["DIA", "SEMANA", "MES"] as const).map((v) => (
            <button
              key={v}
              type="button"
              onClick={() => setVisao(v)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium ${
                visao === v ? "bg-[#0B241E] text-white" : "bg-[#F3F6F5] text-[#425851]"
              }`}
            >
              {v === "DIA" ? "Dia" : v === "SEMANA" ? "Semana" : "Mês"}
            </button>
          ))}
          <input
            type="date"
            value={dataRef}
            onChange={(e) => setDataRef(e.target.value)}
            aria-label="Data de referência"
            className="rounded-lg border border-[#DCE3E0] px-2.5 py-1.5 text-xs tabular-nums"
          />
        </div>

        <select
          value={profFiltro}
          onChange={(e) => setProfFiltro(e.target.value)}
          aria-label="Filtrar por profissional"
          className="rounded-lg border border-[#DCE3E0] px-3 py-1.5 text-xs text-[#11231E]"
        >
          <option value="TODOS">Todos os profissionais</option>
          {profissionais.map((p) => (
            <option key={p.id} value={p.id}>
              {p.nome}
            </option>
          ))}
        </select>
      </div>

      {visao === "DIA" ? (
        <div className="rounded-xl border border-[#E5EAE8] bg-white">
          {horas.map((h) => {
            const doHorario = filtrados.filter((i) => new Date(i.dataHoraInicio).getHours() === h);
            return (
              <div key={h} className="grid grid-cols-[68px_1fr] border-b border-[#EFF3F1] last:border-none">
                <div className="border-r border-[#EFF3F1] p-3 text-xs font-medium tabular-nums text-[#5C706A]">
                  {String(h).padStart(2, "0")}:00
                </div>
                <div className="flex flex-wrap gap-2 p-2.5">
                  {doHorario.map((a) => {
                    const meta = STATUS_META[a.status];
                    const horaFmt = new Date(a.dataHoraInicio).toLocaleTimeString("pt-BR", {
                      hour: "2-digit",
                      minute: "2-digit",
                    });
                    return (
                      <button
                        key={a.id}
                        type="button"
                        onClick={() => setDetalhe(a)}
                        className={`rounded-lg border px-3 py-2 text-left text-xs transition-shadow hover:shadow-sm ${meta.card}`}
                      >
                        <p className="font-semibold text-[#11231E]">
                          <span className="tabular-nums">{horaFmt}</span> · {a.paciente.nome}
                        </p>
                        <p className="text-[#425851]">
                          {a.servicoNome} · {a.profissional.nome}
                          {a.sala ? ` · ${a.sala.nome}` : ""}
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      ) : filtrados.length === 0 ? (
        <EmptyState titulo="Nenhum agendamento no período" descricao="Selecione outra data ou crie um novo agendamento." />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {filtrados.map((a) => {
            const meta = STATUS_META[a.status];
            return (
              <button
                key={a.id}
                type="button"
                onClick={() => setDetalhe(a)}
                className={`rounded-xl border p-4 text-left text-xs ${meta.card}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold tabular-nums text-[#11231E]">
                    {new Date(a.dataHoraInicio).toLocaleString("pt-BR", {
                      day: "2-digit",
                      month: "2-digit",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                  <StatusBadge label={meta.label} tone={meta.tone} />
                </div>
                <p className="mt-1.5 text-sm font-semibold text-[#11231E]">{a.paciente.nome}</p>
                <p className="text-[#425851]">
                  {a.servicoNome} · {a.profissional.nome}
                </p>
              </button>
            );
          })}
        </div>
      )}

      <ModalDialog aberto={modalNovo} titulo="Novo agendamento" onFechar={() => setModalNovo(false)}>
        <form onSubmit={criar} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Paciente *</label>
            <select
              required
              value={form.pacienteId}
              onChange={(e) => setForm({ ...form, pacienteId: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            >
              {pacientes.map((p) => (
                <option key={p.id} value={p.id}>{p.nome}</option>
              ))}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Profissional *</label>
              <select
                required
                value={form.profissionalId}
                onChange={(e) => setForm({ ...form, profissionalId: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              >
                {profissionais.map((p) => (
                  <option key={p.id} value={p.id}>{p.nome}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Sala</label>
              <select
                value={form.salaId}
                onChange={(e) => setForm({ ...form, salaId: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              >
                <option value="">Sem sala</option>
                {salas.map((s) => (
                  <option key={s.id} value={s.id}>{s.nome}</option>
                ))}
              </select>
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Serviço / Tratamento *</label>
            <input
              required
              value={form.servicoNome}
              onChange={(e) => setForm({ ...form, servicoNome: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Data *</label>
              <input
                type="date"
                required
                value={form.data}
                onChange={(e) => setForm({ ...form, data: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Hora *</label>
              <input
                type="time"
                required
                value={form.hora}
                onChange={(e) => setForm({ ...form, hora: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Duração (min)</label>
              <input
                type="number"
                min={15}
                max={240}
                value={form.duracaoMinutos}
                onChange={(e) => setForm({ ...form, duracaoMinutos: Number(e.target.value) })}
                className="w-full rounded-lg border border-[#D4DDD9] px-2.5 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalNovo(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">
              Cancelar
            </button>
            <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
              {salvando ? "Agendando..." : "Agendar"}
            </button>
          </div>
        </form>
      </ModalDialog>

      <ModalDialog aberto={Boolean(detalhe)} titulo="Detalhes do agendamento" onFechar={() => setDetalhe(null)}>
        {detalhe && (
          <div className="space-y-4 text-sm">
            <div>
              <p className="text-base font-semibold text-[#11231E]">{detalhe.paciente.nome}</p>
              <p className="text-xs text-[#5C706A]">
                {detalhe.servicoNome} · {detalhe.profissional.nome}
                {detalhe.sala ? ` · ${detalhe.sala.nome}` : ""}
              </p>
              <p className="mt-1 text-xs tabular-nums text-[#425851]">
                {new Date(detalhe.dataHoraInicio).toLocaleString("pt-BR")}
              </p>
            </div>
            <StatusBadge label={STATUS_META[detalhe.status].label} tone={STATUS_META[detalhe.status].tone} />
            <div className="flex flex-wrap gap-2 pt-2">
              {detalhe.status === "AGENDADO" && (
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => atualizarStatus(detalhe.id, "CONFIRMADO")}
                  className="rounded-lg bg-[#0F7659] px-3 py-2 text-xs font-medium text-white"
                >
                  Confirmar
                </button>
              )}
              {(detalhe.status === "AGENDADO" || detalhe.status === "CONFIRMADO") && (
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => atualizarStatus(detalhe.id, "EM_ATENDIMENTO")}
                  className="rounded-lg bg-[#0B241E] px-3 py-2 text-xs font-medium text-white"
                >
                  Check-in
                </button>
              )}
              {detalhe.status !== "CONCLUIDO" && detalhe.status !== "CANCELADO" && (
                <button
                  type="button"
                  disabled={salvando}
                  onClick={() => atualizarStatus(detalhe.id, "CANCELADO")}
                  className="rounded-lg border border-[#F7C7C7] bg-[#FEECEC] px-3 py-2 text-xs font-medium text-[#C62828]"
                >
                  Cancelar agendamento
                </button>
              )}
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
