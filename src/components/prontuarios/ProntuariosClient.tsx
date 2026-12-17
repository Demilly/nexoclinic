"use client";

import { useState, type FormEvent } from "react";
import { Plus, X } from "lucide-react";
import { PageHeader, StatusBadge } from "@/components/ui/primitives";
import { iniciaisNome } from "@/lib/format";

type TipoRegistro = "AVALIACAO_INICIAL" | "EVOLUCAO" | "PROCEDIMENTO" | "DOCUMENTO" | "ALTA";

interface Registro {
  id: string;
  especialidade: string;
  tipo: TipoRegistro;
  titulo: string;
  dadosClinicos: unknown;
  criadoEm: string;
  assinadoEm: string | null;
  paciente: { id: string; nome: string };
  profissional: { id: string; nome: string; registroConselho: string | null };
}

const TIPOS: { key: TipoRegistro; label: string }[] = [
  { key: "AVALIACAO_INICIAL", label: "Avaliação inicial" },
  { key: "EVOLUCAO", label: "Evolução por sessão" },
  { key: "PROCEDIMENTO", label: "Procedimentos" },
  { key: "DOCUMENTO", label: "Documentos" },
  { key: "ALTA", label: "Alta terapêutica" },
];

export function ProntuariosClient({
  pacientes,
  profissionais,
  registrosIniciais,
}: {
  pacientes: { id: string; nome: string; tratamentoResumo: string | null }[];
  profissionais: { id: string; nome: string; especialidade: string; registroConselho: string | null }[];
  registrosIniciais: Registro[];
}) {
  const [registros, setRegistros] = useState(registrosIniciais);
  const [pacienteId, setPacienteId] = useState(pacientes[0]?.id ?? "");
  const [aba, setAba] = useState<TipoRegistro>("AVALIACAO_INICIAL");
  const [modal, setModal] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [form, setForm] = useState({
    profissionalId: profissionais[0]?.id ?? "",
    tipo: "EVOLUCAO" as TipoRegistro,
    titulo: "",
    queixaPrincipal: "",
    evolucaoTexto: "",
    dorEscala: "3",
  });

  const pacienteAtual = pacientes.find((p) => p.id === pacienteId);
  const doPaciente = registros.filter((r) => r.paciente.id === pacienteId);
  const daAba = doPaciente.filter((r) => r.tipo === aba);

  async function criarRegistro(e: FormEvent) {
    e.preventDefault();
    if (!pacienteId) return;
    setSalvando(true);
    try {
      const prof = profissionais.find((p) => p.id === form.profissionalId);
      const res = await fetch("/api/prontuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          pacienteId,
          profissionalId: form.profissionalId,
          especialidade: prof?.especialidade ?? "Fisioterapia",
          tipo: form.tipo,
          titulo: form.titulo || TIPOS.find((t) => t.key === form.tipo)?.label || "Registro clínico",
          dadosClinicos: {
            queixaPrincipal: form.queixaPrincipal || undefined,
            evolucaoTexto: form.evolucaoTexto || undefined,
            dorEscala: form.dorEscala || undefined,
          },
        }),
      });
      if (!res.ok) return;
      const criado: Registro = await res.json();
      setRegistros((prev) => [criado, ...prev]);
      setAba(criado.tipo);
      setModal(false);
      setForm({ ...form, titulo: "", queixaPrincipal: "", evolucaoTexto: "" });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Prontuário eletrônico"
        subtitulo="Registros clínicos multi-especialidade armazenados em JSONB no PostgreSQL"
        acao={
          <button
            type="button"
            onClick={() => setModal(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo registro
          </button>
        }
      />

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAE8] bg-white p-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E6F6EF] text-sm font-semibold text-[#0F7659]">
            {pacienteAtual ? iniciaisNome(pacienteAtual.nome) : "NC"}
          </div>
          <div>
            <select
              value={pacienteId}
              onChange={(e) => setPacienteId(e.target.value)}
              className="rounded-lg border border-[#DCE3E0] bg-white px-2.5 py-1 text-sm font-semibold text-[#11231E]"
            >
              {pacientes.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nome}
                </option>
              ))}
            </select>
            <p className="mt-0.5 text-xs text-[#5C706A]">
              {pacienteAtual?.tratamentoResumo ?? "Acompanhamento clínico"}
            </p>
          </div>
        </div>
        <StatusBadge label={`${doPaciente.length} registro(s)`} tone="green" />
      </div>

      <div className="grid gap-5 lg:grid-cols-[220px_1fr]">
        <div className="space-y-1 rounded-xl border border-[#E5EAE8] bg-white p-2 h-fit">
          {TIPOS.map((t) => {
            const qtd = doPaciente.filter((r) => r.tipo === t.key).length;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setAba(t.key)}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs font-medium ${
                  aba === t.key
                    ? "bg-[#E6F6EF] text-[#0F7659]"
                    : "text-[#425851] hover:bg-[#F6F8F7]"
                }`}
              >
                <span>{t.label}</span>
                <span>{qtd}</span>
              </button>
            );
          })}
        </div>

        <div className="space-y-4">
          {daAba.map((r) => {
            const dados = (r.dadosClinicos ?? {}) as Record<string, unknown>;
            const avaliacoes = Array.isArray(dados.avaliacaoFuncional)
              ? (dados.avaliacaoFuncional as { medida: string; inicial: string; atual: string; meta: string }[])
              : [];

            return (
              <article key={r.id} className="rounded-xl border border-[#E5EAE8] bg-white p-6">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#EFF3F1] pb-3">
                  <div>
                    <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0F7659]">
                      {r.especialidade} · Prontuário eletrônico
                    </p>
                    <h3 className="mt-0.5 text-lg font-semibold text-[#11231E]">{r.titulo}</h3>
                  </div>
                  <div className="text-right text-xs text-[#5C706A]">
                    <p>{r.profissional.nome}</p>
                    <p>{r.profissional.registroConselho ?? "Assinado digitalmente"}</p>
                  </div>
                </div>

                <div className="mt-4 space-y-3 text-sm text-[#2A3E38]">
                  {typeof dados.queixaPrincipal === "string" && (
                    <div>
                      <p className="text-xs font-semibold text-[#11231E]">Queixa principal</p>
                      <p className="mt-0.5 text-[#425851]">{dados.queixaPrincipal}</p>
                    </div>
                  )}
                  {typeof dados.historicoClinico === "string" && (
                    <div>
                      <p className="text-xs font-semibold text-[#11231E]">Histórico clínico</p>
                      <p className="mt-0.5 text-[#425851]">{dados.historicoClinico}</p>
                    </div>
                  )}
                  {typeof dados.evolucaoTexto === "string" && (
                    <div>
                      <p className="text-xs font-semibold text-[#11231E]">Evolução</p>
                      <p className="mt-0.5 text-[#425851]">{dados.evolucaoTexto}</p>
                    </div>
                  )}
                  {typeof dados.dorEscala === "string" && (
                    <StatusBadge label={`Dor (0–10): ${dados.dorEscala}`} tone="blue" />
                  )}

                  {avaliacoes.length > 0 && (
                    <div className="overflow-x-auto pt-2">
                      <table className="w-full text-left text-xs">
                        <thead className="border-b border-[#E5EAE8] text-[#5C706A]">
                          <tr>
                            <th className="py-2 font-medium">MEDIDA</th>
                            <th className="py-2 font-medium">INICIAL</th>
                            <th className="py-2 font-medium">ATUAL</th>
                            <th className="py-2 font-medium">META</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-[#EFF3F1]">
                          {avaliacoes.map((a) => (
                            <tr key={a.medida}>
                              <td className="py-2 font-medium text-[#11231E]">{a.medida}</td>
                              <td className="py-2">{a.inicial}</td>
                              <td className="py-2 font-semibold text-[#0F7659]">{a.atual}</td>
                              <td className="py-2">{a.meta}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </article>
            );
          })}

          {daAba.length === 0 && (
            <div className="rounded-xl border border-dashed border-[#CFD9D5] bg-white p-10 text-center text-sm text-[#5C706A]">
              Nenhum registro nesta aba para o paciente selecionado. Clique em &ldquo;Novo registro&rdquo;.
            </div>
          )}
        </div>
      </div>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <form onSubmit={criarRegistro} className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-semibold text-[#11231E]">Novo registro clínico</h3>
              <button type="button" onClick={() => setModal(false)} className="text-[#5C706A]">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-4 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.tipo}
                  onChange={(e) => setForm({ ...form, tipo: e.target.value as TipoRegistro })}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
                >
                  {TIPOS.map((t) => (
                    <option key={t.key} value={t.key}>
                      {t.label}
                    </option>
                  ))}
                </select>
                <select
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
              </div>
              <input
                placeholder="Título (ex.: Sessão 9 — fortalecimento)"
                value={form.titulo}
                onChange={(e) => setForm({ ...form, titulo: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <textarea
                rows={2}
                placeholder="Queixa principal (opcional)"
                value={form.queixaPrincipal}
                onChange={(e) => setForm({ ...form, queixaPrincipal: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <textarea
                rows={3}
                required
                placeholder="Evolução / conduta realizada"
                value={form.evolucaoTexto}
                onChange={(e) => setForm({ ...form, evolucaoTexto: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
              <input
                placeholder="Escala de dor (0 a 10)"
                value={form.dorEscala}
                onChange={(e) => setForm({ ...form, dorEscala: e.target.value })}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
              />
            </div>
            <div className="mt-5 flex justify-end gap-2">
              <button type="button" onClick={() => setModal(false)} className="rounded-lg border border-[#D4DDD9] px-4 py-2 text-sm">
                Cancelar
              </button>
              <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white">
                {salvando ? "Salvando..." : "Assinar e salvar"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
