"use client";

import { useEffect, useState } from "react";
import { EmptyState, PageHeader, StatusBadge } from "@/components/ui/primitives";

interface AuditoriaRow {
  id: string;
  operacao: string;
  entidade: string;
  entidadeId: string | null;
  ip: string | null;
  resultado: string;
  criadoEm: string;
  clinica: { id: string; nome: string } | null;
}

const OPERACOES = [
  "TODAS",
  "SUPER_ADMIN_PROVISIONADO",
  "LOGIN_ADMINISTRATIVO",
  "CLINICA_CRIADA",
  "CLINICA_ATUALIZADA",
  "LOGO_ALTERADA",
  "PLANO_ALTERADO",
  "ADMINISTRADOR_CRIADO",
  "CLINICA_SUSPENSA",
  "CLINICA_REATIVADA",
  "USUARIO_SUSPENSO",
  "SESSAO_REVOGADA",
  "SENHA_ALTERADA",
];

export function AuditoriaClient({ clinicas }: { clinicas: { id: string; nome: string }[] }) {
  const [registros, setRegistros] = useState<AuditoriaRow[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [operacao, setOperacao] = useState("TODAS");
  const [clinicaId, setClinicaId] = useState("TODAS");
  const [page, setPage] = useState(1);
  const [totalPaginas, setTotalPaginas] = useState(1);

  useEffect(() => {
    setCarregando(true);
    const qs = new URLSearchParams({
      page: String(page),
      pageSize: "25",
      ...(operacao !== "TODAS" ? { operacao } : {}),
      ...(clinicaId !== "TODAS" ? { clinicaId } : {}),
    });
    fetch(`/api/super-admin/auditoria?${qs.toString()}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((d) => {
        setRegistros(d.registros ?? []);
        setTotalPaginas(d.paginacao?.totalPaginas ?? 1);
      })
      .finally(() => setCarregando(false));
  }, [page, operacao, clinicaId]);

  return (
    <div>
      <PageHeader
        titulo="Auditoria da Plataforma"
        subtitulo="Trilha imutável de governança, acessos administrativos e operações sensíveis"
      />

      <div className="mb-4 flex flex-wrap gap-2 rounded-xl border border-[#E5EAE8] bg-white p-3">
        <select
          value={operacao}
          onChange={(e) => {
            setOperacao(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          {OPERACOES.map((op) => (
            <option key={op} value={op}>
              {op === "TODAS" ? "Todas operações" : op}
            </option>
          ))}
        </select>

        <select
          value={clinicaId}
          onChange={(e) => {
            setClinicaId(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-[#DCE3E0] bg-white px-3 py-2 text-xs"
        >
          <option value="TODAS">Todas clínicas e global</option>
          <option value="GLOBAL">Somente plataforma global</option>
          {clinicas.map((c) => (
            <option key={c.id} value={c.id}>
              {c.nome}
            </option>
          ))}
        </select>
      </div>

      {carregando ? (
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-8 text-center text-sm text-[#5C706A]">
          Carregando trilha de auditoria...
        </div>
      ) : registros.length === 0 ? (
        <EmptyState titulo="Nenhum registro encontrado" descricao="Ajuste os filtros aplicados." />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] uppercase text-[#5C706A]">
              <tr>
                <th className="px-4 py-3">Data / Hora</th>
                <th className="px-4 py-3">Operação</th>
                <th className="px-4 py-3">Clínica / Escopo</th>
                <th className="px-4 py-3">Entidade</th>
                <th className="px-4 py-3">IP</th>
                <th className="px-4 py-3">Resultado</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#EFF3F1]">
              {registros.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-2.5 tabular-nums text-[#5C706A]">
                    {new Date(r.criadoEm).toLocaleString("pt-BR")}
                  </td>
                  <td className="px-4 py-2.5 font-mono font-semibold text-[#11231E]">{r.operacao}</td>
                  <td className="px-4 py-2.5 text-[#425851]">{r.clinica?.nome ?? "Plataforma global"}</td>
                  <td className="px-4 py-2.5 text-[#5C706A]">{r.entidade}</td>
                  <td className="px-4 py-2.5 font-mono text-[#5C706A]">{r.ip || "—"}</td>
                  <td className="px-4 py-2.5">
                    <StatusBadge
                      label={r.resultado}
                      tone={r.resultado === "SUCESSO" ? "green" : r.resultado === "NEGADO" ? "orange" : "red"}
                    />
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
    </div>
  );
}
