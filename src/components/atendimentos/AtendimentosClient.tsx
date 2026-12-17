"use client";

import { useState } from "react";
import {
  EmptyState,
  FeedbackBanner,
  KpiCard,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";

type Status = "AGENDADO" | "CONFIRMADO" | "EM_ATENDIMENTO" | "CONCLUIDO" | "CANCELADO" | "FALTA";

interface AtendItem {
  id: string;
  servicoNome: string;
  dataHoraInicio: string;
  status: Status;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string };
  sala: { id: string; nome: string } | null;
}

const BADGE: Record<Status, { label: string; tone: BadgeTone }> = {
  AGENDADO: { label: "Agendado", tone: "blue" },
  CONFIRMADO: { label: "Confirmado", tone: "green" },
  EM_ATENDIMENTO: { label: "Em atendimento", tone: "purple" },
  CONCLUIDO: { label: "Concluído", tone: "gray" },
  CANCELADO: { label: "Cancelado", tone: "gray" },
  FALTA: { label: "Falta", tone: "orange" },
};

const ETAPA_NUM: Record<Status, number> = {
  AGENDADO: 1,
  CONFIRMADO: 2,
  EM_ATENDIMENTO: 3,
  CONCLUIDO: 4,
  CANCELADO: 0,
  FALTA: 0,
};

export function AtendimentosClient({ iniciais }: { iniciais: AtendItem[] }) {
  const [lista, setLista] = useState(iniciais);
  const [selId, setSelId] = useState(iniciais[0]?.id ?? "");
  const [atualizando, setAtualizando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const selecionado = lista.find((a) => a.id === selId) ?? lista[0];

  async function mudarStatus(id: string, status: Status) {
    setAtualizando(true);
    setFeedback(null);
    try {
      const res = await fetch(`/api/agendamentos/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Não foi possível atualizar o atendimento." });
        return;
      }
      setLista((prev) => prev.map((a) => (a.id === id ? data : a)));
      setFeedback({ tipo: "sucesso", texto: `Atendimento atualizado para ${BADGE[status].label}.` });
    } catch {
      setFeedback({ tipo: "erro", texto: "Erro de conexão ao atualizar atendimento." });
    } finally {
      setAtualizando(false);
    }
  }

  const etapaAtual = selecionado ? ETAPA_NUM[selecionado.status] : 0;

  return (
    <div>
      <PageHeader titulo="Atendimentos" subtitulo="Acompanhe cada atendimento do check-in à conclusão" />
      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <KpiCard titulo="Todos" valor={lista.length} />
        <KpiCard titulo="Agendados" valor={lista.filter((a) => a.status === "AGENDADO" || a.status === "CONFIRMADO").length} />
        <KpiCard titulo="Em andamento" valor={lista.filter((a) => a.status === "EM_ATENDIMENTO").length} />
        <KpiCard titulo="Concluídos" valor={lista.filter((a) => a.status === "CONCLUIDO").length} destaque="green" />
        <KpiCard titulo="Cancelados" valor={lista.filter((a) => a.status === "CANCELADO").length} />
        <KpiCard titulo="Faltas" valor={lista.filter((a) => a.status === "FALTA").length} destaque="orange" />
      </div>

      {lista.length === 0 ? (
        <EmptyState titulo="Nenhum atendimento encontrado" descricao="Agende um horário na Agenda para iniciar." />
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_340px]">
          <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] text-xs uppercase text-[#5C706A]">
                <tr>
                  <th className="px-4 py-3 font-medium">Horário</th>
                  <th className="px-4 py-3 font-medium">Paciente</th>
                  <th className="px-4 py-3 font-medium">Atendimento</th>
                  <th className="px-4 py-3 font-medium">Profissional</th>
                  <th className="px-4 py-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#EFF3F1]">
                {lista.map((a) => {
                  const hora = new Date(a.dataHoraInicio).toLocaleTimeString("pt-BR", {
                    hour: "2-digit",
                    minute: "2-digit",
                  });
                  const badge = BADGE[a.status];
                  return (
                    <tr
                      key={a.id}
                      onClick={() => setSelId(a.id)}
                      className={`cursor-pointer ${
                        selecionado?.id === a.id ? "bg-[#EDF8F3]" : "hover:bg-[#F9FBFA]"
                      }`}
                    >
                      <td className="px-4 py-3 font-medium tabular-nums text-[#11231E]">{hora}</td>
                      <td className="px-4 py-3 font-medium text-[#11231E]">{a.paciente.nome}</td>
                      <td className="px-4 py-3 text-[#425851]">{a.servicoNome}</td>
                      <td className="px-4 py-3 text-[#425851]">{a.profissional.nome}</td>
                      <td className="px-4 py-3">
                        <StatusBadge label={badge.label} tone={badge.tone} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {selecionado && (
            <aside className="h-fit rounded-xl border border-[#E5EAE8] bg-white p-5">
              <p className="text-xs tabular-nums text-[#5C706A]">
                {new Date(selecionado.dataHoraInicio).toLocaleTimeString("pt-BR", {
                  hour: "2-digit",
                  minute: "2-digit",
                })}
                {selecionado.sala ? ` · ${selecionado.sala.nome}` : ""}
              </p>
              <h3 className="mt-1 text-lg font-semibold text-[#11231E]">{selecionado.paciente.nome}</h3>
              <p className="text-xs text-[#5C706A]">
                {selecionado.servicoNome} · {selecionado.profissional.nome}
              </p>

              <div className="mt-5 grid grid-cols-4 gap-1 text-center text-[11px]">
                {["Agendado", "Check-in", "Atend.", "Concluído"].map((lbl, idx) => {
                  const passo = idx + 1;
                  const ativo = etapaAtual >= passo;
                  return (
                    <div key={lbl} className="flex flex-col items-center gap-1">
                      <span
                        className={`flex h-6 w-6 items-center justify-center rounded-full text-xs font-semibold ${
                          ativo ? "bg-[#0F7659] text-white" : "bg-[#EFF3F1] text-[#7E928C]"
                        }`}
                      >
                        {passo}
                      </span>
                      <span className={ativo ? "font-medium text-[#11231E]" : "text-[#7E928C]"}>{lbl}</span>
                    </div>
                  );
                })}
              </div>

              <div className="mt-5 space-y-2">
                {selecionado.status === "AGENDADO" && (
                  <button
                    type="button"
                    disabled={atualizando}
                    onClick={() => mudarStatus(selecionado.id, "CONFIRMADO")}
                    className="w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46]"
                  >
                    Confirmar presença
                  </button>
                )}
                {(selecionado.status === "AGENDADO" || selecionado.status === "CONFIRMADO") && (
                  <button
                    type="button"
                    disabled={atualizando}
                    onClick={() => mudarStatus(selecionado.id, "EM_ATENDIMENTO")}
                    className="w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46]"
                  >
                    Fazer check-in e iniciar
                  </button>
                )}
                {selecionado.status === "EM_ATENDIMENTO" && (
                  <button
                    type="button"
                    disabled={atualizando}
                    onClick={() => mudarStatus(selecionado.id, "CONCLUIDO")}
                    className="w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46]"
                  >
                    Concluir atendimento
                  </button>
                )}
                {selecionado.status !== "CONCLUIDO" && selecionado.status !== "FALTA" && selecionado.status !== "CANCELADO" && (
                  <button
                    type="button"
                    disabled={atualizando}
                    onClick={() => mudarStatus(selecionado.id, "FALTA")}
                    className="w-full rounded-lg border border-[#FAD5B8] bg-[#FFF8F2] py-2 text-xs font-medium text-[#C2590A] hover:bg-[#FFF1E6]"
                  >
                    Registrar falta
                  </button>
                )}
              </div>
            </aside>
          )}
        </div>
      )}
    </div>
  );
}
