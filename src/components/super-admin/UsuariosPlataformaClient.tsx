"use client";

import { useEffect, useState, type FormEvent } from "react";
import { KeyRound, LogOut, PauseCircle, PlayCircle, Plus, Search } from "lucide-react";
import { EmptyState, FeedbackBanner, ModalDialog, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { formatarPapel } from "@/lib/format";

interface UsuarioRow {
  id: string;
  nome: string;
  email: string;
  papel: string;
  ativo: boolean;
  trocarSenhaObrigatorio: boolean;
  ultimoAcessoEm: string | null;
  clinica: { id: string; nome: string; situacao: string } | null;
  _count: { sessoes: number };
}

export function UsuariosPlataformaClient({
  clinicas,
}: {
  clinicas: { id: string; nome: string }[];
}) {
  const [usuarios, setUsuarios] = useState<UsuarioRow[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [busca, setBusca] = useState("");
  const [clinicaFiltro, setClinicaFiltro] = useState("TODAS");
  const [papelFiltro, setPapelFiltro] = useState("TODOS");
  const [page, setPage] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);
  const [senhaGerada, setSenhaGerada] = useState<string | null>(null);
  const [operandoId, setOperandoId] = useState<string | null>(null);

  const [modalNovo, setModalNovo] = useState(false);
  const [novoForm, setNovoForm] = useState({
    clinicaId: clinicas[0]?.id ?? "",
    nome: "",
    email: "",
    papel: "GESTOR",
  });

  async function carregar(p = page) {
    setCarregando(true);
    try {
      const qs = new URLSearchParams({
        page: String(p),
        pageSize: "15",
        ...(busca.trim() ? { q: busca.trim() } : {}),
        ...(clinicaFiltro !== "TODAS" ? { clinicaId: clinicaFiltro } : {}),
        ...(papelFiltro !== "TODOS" ? { papel: papelFiltro } : {}),
      });
      const res = await fetch(`/api/super-admin/usuarios?${qs.toString()}`, { cache: "no-store" });
      const data = await res.json();
      if (res.ok) {
        setUsuarios(data.usuarios ?? []);
        setTotalPaginas(data.paginacao?.totalPaginas ?? 1);
      }
    } finally {
      setCarregando(false);
    }
  }

  useEffect(() => {
    void carregar(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, clinicaFiltro, papelFiltro]);

  async function criarUsuario(e: FormEvent) {
    e.preventDefault();
    setOperandoId("novo");
    setFeedback(null);
    setSenhaGerada(null);
    try {
      const res = await fetch("/api/super-admin/usuarios", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(novoForm),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao criar usuário." });
        return;
      }
      setSenhaGerada(`${data.usuario.email} — Senha temporária: ${data.senhaTemporariaGerada}`);
      setModalNovo(false);
      setNovoForm({ clinicaId: clinicas[0]?.id ?? "", nome: "", email: "", papel: "GESTOR" });
      setFeedback({ tipo: "sucesso", texto: "Usuário criado com sucesso." });
      void carregar(1);
    } finally {
      setOperandoId(null);
    }
  }

  async function executarAcao(
    u: UsuarioRow,
    acao: "SUSPENDER" | "REATIVAR" | "REVOGAR_SESSOES" | "REENVIAR_CONVITE"
  ) {
    setOperandoId(u.id);
    setFeedback(null);
    setSenhaGerada(null);
    try {
      const res = await fetch(`/api/super-admin/usuarios/${u.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ acao }),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro na operação." });
        return;
      }
      if (data.senhaTemporariaGerada) {
        setSenhaGerada(`Novo convite para ${u.email} — Senha temporária: ${data.senhaTemporariaGerada}`);
      }
      setFeedback({ tipo: "sucesso", texto: `Operação "${acao}" concluída para ${u.nome}.` });
      void carregar(page);
    } finally {
      setOperandoId(null);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Usuários da Plataforma"
        subtitulo="Consulta global de acessos, suspensão, revogação de sessões e reenvio de convites"
        acao={
          <button
            type="button"
            onClick={() => setModalNovo(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
          >
            <Plus className="h-4 w-4" />
            Novo usuário
          </button>
        }
      />

      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      {senhaGerada && (
        <div className="mb-4 rounded-xl border border-[#B8E6D4] bg-[#EDF9F4] p-3 text-xs font-mono text-[#0B241E]">
          {senhaGerada}
        </div>
      )}

      <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setPage(1);
            void carregar(1);
          }}
          className="relative flex min-w-[200px] flex-1 items-center"
        >
          <Search className="pointer-events-none absolute left-3 h-4 w-4 text-[#7E928C]" />
          <input
            type="search"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
            placeholder="Buscar por nome ou e-mail..."
            className="w-full rounded-lg border border-[#DCE3E0] bg-[#F8FAF9] py-2 pl-9 pr-3 text-xs"
          />
        </form>
        <select
          value={clinicaFiltro}
          onChange={(e) => {
            setClinicaFiltro(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          <option value="TODAS">Todas clínicas</option>
          {clinicas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
        <select
          value={papelFiltro}
          onChange={(e) => {
            setPapelFiltro(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          <option value="TODOS">Todos papéis</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="GESTOR">Gestor(a)</option>
          <option value="PROFISSIONAL">Profissional</option>
          <option value="RECEPCAO">Recepção</option>
          <option value="FINANCEIRO">Financeiro</option>
        </select>
      </div>

      {carregando ? (
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-8 text-center text-sm text-[#5C706A]">
          Carregando usuários...
        </div>
      ) : usuarios.length === 0 ? (
        <EmptyState titulo="Nenhum usuário encontrado" descricao="Ajuste os filtros aplicados." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] uppercase text-[#5C706A]">
              <tr>
                <th className="px-4 py-3">Usuário</th>
                <th className="px-4 py-3">Clínica</th>
                <th className="px-4 py-3">Papel</th>
                <th className="px-4 py-3">Situação</th>
                <th className="px-4 py-3">Último acesso</th>
                <th className="px-4 py-3 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F1]">
              {usuarios.map((u) => (
                <tr key={u.id} className="hover:bg-[#F9FBFA]">
                  <td className="px-4 py-3">
                    <p className="font-semibold text-[#11231E]">{u.nome}</p>
                    <p className="text-[#5C706A]">{u.email}</p>
                  </td>
                  <td className="px-4 py-3 text-[#425851]">
                    {u.clinica ? u.clinica.nome : "Plataforma global"}
                  </td>
                  <td className="px-4 py-3">{formatarPapel(u.papel)}</td>
                  <td className="px-4 py-3">
                    <StatusBadge label={u.ativo ? "Ativo" : "Suspenso"} tone={u.ativo ? "green" : "red"} />
                  </td>
                  <td className="px-4 py-3 tabular-nums text-[#5C706A]">
                    {u.ultimoAcessoEm ? new Date(u.ultimoAcessoEm).toLocaleString("pt-BR") : "—"}
                    <span className="ml-1.5 text-[10px]">({u._count.sessoes} sessão)</span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex flex-wrap justify-end gap-1">
                      {u.papel !== "SUPER_ADMIN" && (
                        <>
                          {u.ativo ? (
                            <button
                              type="button"
                              disabled={operandoId === u.id}
                              onClick={() => executarAcao(u, "SUSPENDER")}
                              className="inline-flex items-center gap-1 rounded border border-[#F7C7C7] px-2 py-1 text-[#C62828]"
                            >
                              <PauseCircle className="h-3 w-3" /> Suspender
                            </button>
                          ) : (
                            <button
                              type="button"
                              disabled={operandoId === u.id}
                              onClick={() => executarAcao(u, "REATIVAR")}
                              className="inline-flex items-center gap-1 rounded border border-[#B8E6D4] px-2 py-1 text-[#0F7659]"
                            >
                              <PlayCircle className="h-3 w-3" /> Reativar
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={operandoId === u.id}
                            onClick={() => executarAcao(u, "REENVIAR_CONVITE")}
                            className="inline-flex items-center gap-1 rounded border border-[#DCE3E0] px-2 py-1 text-[#11231E]"
                          >
                            <KeyRound className="h-3 w-3" /> Reenviar convite
                          </button>
                        </>
                      )}
                      <button
                        type="button"
                        disabled={operandoId === u.id}
                        onClick={() => executarAcao(u, "REVOGAR_SESSOES")}
                        className="inline-flex items-center gap-1 rounded border border-[#FAD5B8] px-2 py-1 text-[#C2590A]"
                      >
                        <LogOut className="h-3 w-3" /> Revogar sessões
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          {totalPaginas > 1 && (
            <div className="flex items-center justify-between border-t border-[#EFF3F1] px-4 py-3 text-xs text-[#5C706A]">
              <span>
                Página {page} de {totalPaginas}
              </span>
              <div className="flex gap-2">
                <button type="button" disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded border px-2 py-1 disabled:opacity-40">
                  Anterior
                </button>
                <button type="button" disabled={page >= totalPaginas} onClick={() => setPage((p) => p + 1)} className="rounded border px-2 py-1 disabled:opacity-40">
                  Próxima
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      <ModalDialog aberto={modalNovo} titulo="Criar usuário vinculado a uma clínica" onFechar={() => setModalNovo(false)}>
        <form onSubmit={criarUsuario} className="space-y-3 text-xs">
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Clínica *</label>
            <select
              required
              value={novoForm.clinicaId}
              onChange={(e) => setNovoForm({ ...novoForm, clinicaId: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            >
              {clinicas.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Nome completo *</label>
            <input
              required
              value={novoForm.nome}
              onChange={(e) => setNovoForm({ ...novoForm, nome: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">E-mail *</label>
            <input
              type="email"
              required
              value={novoForm.email}
              onChange={(e) => setNovoForm({ ...novoForm, email: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Papel *</label>
            <select
              value={novoForm.papel}
              onChange={(e) => setNovoForm({ ...novoForm, papel: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            >
              <option value="GESTOR">Administrador / Gestor</option>
              <option value="PROFISSIONAL">Profissional</option>
              <option value="RECEPCAO">Recepção</option>
              <option value="FINANCEIRO">Financeiro</option>
            </select>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" onClick={() => setModalNovo(false)} className="rounded-lg border px-4 py-2">
              Cancelar
            </button>
            <button type="submit" disabled={operandoId === "novo"} className="rounded-lg bg-[#0F7659] px-4 py-2 font-medium text-white">
              {operandoId === "novo" ? "Criando..." : "Criar usuário"}
            </button>
          </div>
        </form>
      </ModalDialog>
    </div>
  );
}
