"use client";

import { useState, type FormEvent } from "react";
import { Eye, Pencil, Plus, Search } from "lucide-react";
import {
  EmptyState,
  FeedbackBanner,
  ModalDialog,
  PageHeader,
  StatusBadge,
  type BadgeTone,
} from "@/components/ui/primitives";
import { iniciaisNome, mascararCpf, mascararTelefone } from "@/lib/format";

type Situacao = "EM_TRATAMENTO" | "ATIVO" | "ALTA" | "INATIVO";

interface PacienteRow {
  id: string;
  nome: string;
  cpf: string | null;
  telefone: string | null;
  email: string | null;
  tratamentoResumo: string | null;
  observacoes?: string | null;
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
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [ficha, setFicha] = useState<PacienteRow | null>(null);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  const formVazio = {
    nome: "",
    cpf: "",
    telefone: "",
    email: "",
    tratamentoResumo: "",
    profissionalPrincipalId: profissionais[0]?.id ?? "",
    situacao: "EM_TRATAMENTO" as Situacao,
    observacoes: "",
  };
  const [form, setForm] = useState(formVazio);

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

  function abrirNovo() {
    setEditandoId(null);
    setForm(formVazio);
    setModalAberto(true);
  }

  function abrirEdicao(p: PacienteRow) {
    setEditandoId(p.id);
    setForm({
      nome: p.nome,
      cpf: p.cpf ?? "",
      telefone: p.telefone ?? "",
      email: p.email ?? "",
      tratamentoResumo: p.tratamentoResumo ?? "",
      profissionalPrincipalId: p.profissionalPrincipal?.id ?? "",
      situacao: p.situacao,
      observacoes: p.observacoes ?? "",
    });
    setModalAberto(true);
  }

  async function salvarPaciente(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const url = editandoId ? `/api/pacientes/${editandoId}` : "/api/pacientes";
      const method = editandoId ? "PATCH" : "POST";
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(form),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao salvar paciente." });
        return;
      }
      if (editandoId) {
        setPacientes((prev) =>
          prev.map((p) => (p.id === editandoId ? data : p)).sort((a, b) => a.nome.localeCompare(b.nome))
        );
        setFeedback({ tipo: "sucesso", texto: "Paciente atualizado com sucesso." });
      } else {
        setPacientes((prev) => [...prev, data].sort((a, b) => a.nome.localeCompare(b.nome)));
        setFeedback({ tipo: "sucesso", texto: "Paciente cadastrado com sucesso." });
      }
      setModalAberto(false);
    } catch {
      setFeedback({ tipo: "erro", texto: "Falha de conexão com o servidor." });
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
        subtitulo="Cadastro, busca, edição e ficha completa dos pacientes"
        acao={
          <button
            type="button"
            onClick={abrirNovo}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo paciente
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <div className="relative w-full max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E928C]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome, CPF ou telefone"
            aria-label="Buscar paciente"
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

      {filtrados.length === 0 ? (
        <EmptyState titulo="Nenhum paciente encontrado" descricao="Ajuste os filtros ou cadastre um novo paciente." />
      ) : (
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
                <th className="px-4 py-3 text-right font-medium">Ações</th>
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
                    <td className="px-4 py-3 tabular-nums text-[#425851]">{p.cpf ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-[#425851]">{p.telefone ?? "—"}</td>
                    <td className="px-4 py-3 text-[#11231E]">{p.tratamentoResumo ?? "—"}</td>
                    <td className="px-4 py-3 tabular-nums text-[#425851]">
                      {pac ? `${pac.sessoesRealizadas} de ${pac.sessoesContratadas}` : "Avulso"}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge label={badge.label} tone={badge.tone} />
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex gap-1">
                        <button
                          type="button"
                          onClick={() => setFicha(p)}
                          title="Ver ficha"
                          aria-label={`Ver ficha de ${p.nome}`}
                          className="rounded-md border border-[#DCE3E0] p-1.5 text-[#425851] hover:bg-[#F1F4F3]"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => abrirEdicao(p)}
                          title="Editar paciente"
                          aria-label={`Editar ${p.nome}`}
                          className="rounded-md border border-[#DCE3E0] p-1.5 text-[#0F7659] hover:bg-[#E6F6EF]"
                        >
                          <Pencil className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      <ModalDialog
        aberto={modalAberto}
        titulo={editandoId ? "Editar paciente" : "Novo paciente"}
        onFechar={() => setModalAberto(false)}
      >
        <form onSubmit={salvarPaciente} className="space-y-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Nome completo *</label>
            <input
              required
              value={form.nome}
              onChange={(e) => setForm({ ...form, nome: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">CPF</label>
              <input
                value={form.cpf}
                onChange={(e) => setForm({ ...form, cpf: mascararCpf(e.target.value) })}
                placeholder="000.000.000-00"
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Telefone</label>
              <input
                value={form.telefone}
                onChange={(e) => setForm({ ...form, telefone: mascararTelefone(e.target.value) })}
                placeholder="(83) 99999-9999"
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm tabular-nums"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">E-mail</label>
            <input
              type="email"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Tratamento principal</label>
            <input
              value={form.tratamentoResumo}
              onChange={(e) => setForm({ ...form, tratamentoResumo: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Profissional</label>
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
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[#2A3E38]">Situação</label>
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
          <div className="flex justify-end gap-2 pt-2">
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
      </ModalDialog>

      <ModalDialog aberto={Boolean(ficha)} titulo="Ficha do paciente" onFechar={() => setFicha(null)}>
        {ficha && (
          <div className="space-y-3 text-sm">
            <div className="flex items-center justify-between">
              <p className="text-base font-semibold text-[#11231E]">{ficha.nome}</p>
              <StatusBadge label={SITUACAO_LABEL[ficha.situacao].label} tone={SITUACAO_LABEL[ficha.situacao].tone} />
            </div>
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-[#F6F8F7] p-3 text-xs">
              <div>
                <p className="text-[#5C706A]">CPF</p>
                <p className="font-medium tabular-nums">{ficha.cpf ?? "—"}</p>
              </div>
              <div>
                <p className="text-[#5C706A]">Telefone</p>
                <p className="font-medium tabular-nums">{ficha.telefone ?? "—"}</p>
              </div>
              <div>
                <p className="text-[#5C706A]">Tratamento</p>
                <p className="font-medium">{ficha.tratamentoResumo ?? "—"}</p>
              </div>
              <div>
                <p className="text-[#5C706A]">Profissional</p>
                <p className="font-medium">{ficha.profissionalPrincipal?.nome ?? "—"}</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => {
                  const p = ficha;
                  setFicha(null);
                  abrirEdicao(p);
                }}
                className="rounded-lg bg-[#0F7659] px-4 py-2 text-xs font-medium text-white"
              >
                Editar cadastro
              </button>
            </div>
          </div>
        )}
      </ModalDialog>
    </div>
  );
}
