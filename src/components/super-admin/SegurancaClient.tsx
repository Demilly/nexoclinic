"use client";

import { useState } from "react";
import { LogOut, ShieldCheck } from "lucide-react";
import { FeedbackBanner, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { formatarPapel } from "@/lib/format";

interface SessaoRow {
  id: string;
  ip: string | null;
  dispositivo: string | null;
  criadoEm: string;
  ultimoAcessoEm: string;
  expiraEm: string;
  usuario: { id: string; nome: string; email: string; papel: string };
  clinica: { id: string; nome: string } | null;
}

export function SegurancaClient({
  sessaoAtualId,
  sessoesIniciais,
}: {
  sessaoAtualId: string;
  sessoesIniciais: SessaoRow[];
}) {
  const [sessoes, setSessoes] = useState(sessoesIniciais);
  const [revogandoId, setRevogandoId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  async function revogar(id: string) {
    setRevogandoId(id);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/seguranca", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sessaoId: id }),
      });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setFeedback({ tipo: "erro", texto: d.erro ?? "Erro ao revogar sessão." });
        return;
      }
      setSessoes((prev) => prev.filter((s) => s.id !== id));
      setFeedback({ tipo: "sucesso", texto: "Sessão revogada imediatamente no servidor." });
    } finally {
      setRevogandoId(null);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Segurança e Sessões Ativas"
        subtitulo="Controle central de sessões persistidas, revogação imediata e governança de acesso"
      />
      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <div className="mb-5 grid gap-3 sm:grid-cols-3 text-xs">
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-4">
          <div className="flex items-center gap-2 font-semibold text-[#0F7659]">
            <ShieldCheck className="h-4 w-4" /> Isolamento Multi-Tenant
          </div>
          <p className="mt-1 text-[#5C706A]">
            Clínicas suspensas têm acesso operacional bloqueado imediatamente sem exclusão de dados.
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-4">
          <div className="flex items-center gap-2 font-semibold text-[#0F7659]">
            <ShieldCheck className="h-4 w-4" /> Bootstrap Local Seguro
          </div>
          <p className="mt-1 text-[#5C706A]">
            Provisionamento e recuperação do SUPER_ADMIN ocorrem exclusivamente via CLI local auditada.
          </p>
        </div>
        <div className="rounded-xl border border-[#E5EAE8] bg-white p-4">
          <div className="flex items-center gap-2 font-semibold text-[#0F7659]">
            <ShieldCheck className="h-4 w-4" /> Sessões Ativas ({sessoes.length})
          </div>
          <p className="mt-1 text-[#5C706A]">
            Tokens JWT vinculados ao banco permitem revogação instantânea de qualquer sessão.
          </p>
        </div>
      </div>

      <div className="overflow-x-auto rounded-xl border border-[#E5EAE8] bg-white">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-[#E5EAE8] bg-[#FAFBFB] uppercase text-[#5C706A]">
            <tr>
              <th className="px-4 py-3">Usuário</th>
              <th className="px-4 py-3">Clínica</th>
              <th className="px-4 py-3">Papel</th>
              <th className="px-4 py-3">Último acesso</th>
              <th className="px-4 py-3 text-right">Ação</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#EFF3F1]">
            {sessoes.map((s) => (
              <tr key={s.id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-[#11231E]">
                    {s.usuario.nome}{" "}
                    {s.id === sessaoAtualId && <StatusBadge label="Sessão atual" tone="blue" />}
                  </p>
                  <p className="text-[#5C706A]">{s.usuario.email}</p>
                </td>
                <td className="px-4 py-3 text-[#425851]">{s.clinica?.nome ?? "Plataforma global"}</td>
                <td className="px-4 py-3">{formatarPapel(s.usuario.papel)}</td>
                <td className="px-4 py-3 tabular-nums text-[#5C706A]">
                  {new Date(s.ultimoAcessoEm).toLocaleString("pt-BR")}
                </td>
                <td className="px-4 py-3 text-right">
                  {s.id !== sessaoAtualId ? (
                    <button
                      type="button"
                      disabled={revogandoId === s.id}
                      onClick={() => revogar(s.id)}
                      className="inline-flex items-center gap-1 rounded border border-[#F7C7C7] px-2.5 py-1 font-medium text-[#C62828] hover:bg-[#FEECEC]"
                    >
                      <LogOut className="h-3.5 w-3.5" />
                      {revogandoId === s.id ? "Revogando..." : "Revogar"}
                    </button>
                  ) : (
                    <span className="text-[#7E928C]">Ativa aqui</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
