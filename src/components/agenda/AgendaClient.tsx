"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { PageHeader, StatusBadge, type BadgeTone } from "@/components/ui/primitives";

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
  CANCELADO: { label: "Cancelado", tone: "gray", card: "bg-[#F5F5F5] border-[#E0E0E0]" },
  FALTA: { label: "Falta", tone: "orange", card: "bg-[#FFF1E6] border-[#FAD5B8]" },
};

const HORAS = [8, 9, 10, 11, 13, 14, 15, 16, 17];

export function AgendaClient({
  iniciais,
  pacientes,
  profissionais,
  salas,
}: {
  iniciais: AgItem[];
  pacientes: { id: string; nome: string }[];
  profissionais: { id: string; nome: string }[];
  salas: { id: string; nome: string }[];
}) {
  const [itens, setItens] = useState(iniciais);
  const [profFiltro, setProfFiltro] = useState("TODOS");
  const [modalAberto, setModalAberto] = useState(false);
  const [salvando, setSalvando] = useState(false);

  const hojeIso = new Date().toISOString().slice(0, 10);
  const [form, setForm] = useState({
    pacienteId: pacientes[0]?.id ?? "",
    profissionalId: profissionais[0]?.id ?? "",
    salaId: salas[0]?.id ?? "",
    servicoNome: "Fisioterapia ortopédica",
    data: hojeIso,
    hora: "10:00",
  });

  const filtrados = itens.filter((i) => (profFiltro === "TODOS" ? true : i.profissional.id === profFiltro));

  async function criar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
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
          duracaoMinutos: 60,
        }),
      });
      if (!res.ok) return;
      const criado: AgItem = await res.json();
      setItens((prev) => [...prev, criado].sort((a, b) => a.dataHoraInicio.localeCompare(b.dataHoraInicio)));
      setModalAberto(false);
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Agenda"
        subtitulo="Horários por profissional e sala"
        acao={
          <button
            type="button"
            onClick={() => setModalAberto(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo agendamento
          </button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <div className="flex flex-wrap gap-2">
          {(["AGENDADO", "CONFIRMADO", "EM_ATENDIMENTO", "CONCLUIDO", "FALTA"] as Status[]).map((st) => (
            <StatusBadge key={st} label={STATUS_META[st].label} tone={STATUS_META[st].tone} />
          ))}
        </div>

        <select
          value={profFiltro}
          onChange={(e) => setProfFiltro(e.target.value)}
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

      <div className="rounded-xl border border-[#E5EAE8] bg-white">
        {HORAS.map((h) => {
          const doHorario = filtrados.filter((i) => new Date(i.dataHoraInicio).getHours() === h);
          return (
            <div key={h} className="grid grid-cols-[72px_1fr] border-b border-[#EFF3F1] last:border-none">
              <div className="border-r border-[#EFF3F1] p-3 text-xs font-medium text-[#5C706A]">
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
                    <div key={a.id} className={`rounded-lg border px-3 py-2 text-xs ${meta.card}`}>
                      <p className="font-semibold text-[#11231E]">
                        {horaFmt} · {a.paciente.nome}
                      </p>
                      <p className="text-[#425851]">
                        {a.servicoNome} · {a.profissional.nome}
                        {a.sala ? ` · ${a.sala.nome}` : ""}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {modalAberto && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={criar} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#11231E]">Novo agendamento</h3>
              <button type="button" onClick={() => setModalAberto(false)} className="text-[#5C706A]">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 space-y-3">
              <select
                required
                value={form.pacienteId}
                onChange={(e) => setForm({ ...form, pacienteId: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              >
                {pacientes.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nome}
                  </option>
                ))}
              </select>

              <div className="grid grid-cols-2 gap-3">
                <select
                  required
                  value={form.profissionalId}
                  onChange={(e) => setForm({ ...form, profissionalId: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  {profissionais.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.nome}
                    </option>
                  ))}
                </select>
                <select
                  value={form.salaId}
                  onChange={(e) => setForm({ ...form, salaId: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  <option value="">Sem sala</option>
                  {salas.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.nome}
                    </option>
                  ))}
                </select>
              </div>

              <input
                required
                placeholder="Serviço / Tratamento"
                value={form.servicoNome}
                onChange={(e) => setForm({ ...form, servicoNome: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />

              <div className="grid grid-cols-2 gap-3">
                <input
                  type="date"
                  required
                  value={form.data}
                  onChange={(e) => setForm({ ...form, data: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
                <input
                  type="time"
                  required
                  value={form.hora}
                  onChange={(e) => setForm({ ...form, hora: e.target.value })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                />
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
                {salvando ? "Agendando..." : "Agendar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
