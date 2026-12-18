"use client";

import { useState, type FormEvent } from "react";
import { FeedbackBanner, PageHeader } from "@/components/ui/primitives";

interface ConfigPlataforma {
  nomePlataforma: string;
  suporteEmail: string | null;
  suporteWhatsapp: string | null;
  politicaSenhaMinima: number;
  permitirAutoCadastro: boolean;
  armazenamentoModo: string;
}

export function ConfigPlataformaClient({ inicial }: { inicial: ConfigPlataforma }) {
  const [cfg, setCfg] = useState(inicial);
  const [salvando, setSalvando] = useState(false);
  const [feedback, setFeedback] = useState<{ tipo: "sucesso" | "erro"; texto: string } | null>(null);

  async function salvar(e: FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/super-admin/configuracoes", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(cfg),
      });
      const data = await res.json();
      if (!res.ok) {
        setFeedback({ tipo: "erro", texto: data.erro ?? "Erro ao salvar configurações." });
        return;
      }
      setCfg(data);
      setFeedback({ tipo: "sucesso", texto: "Configurações globais da plataforma atualizadas." });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <div>
      <PageHeader
        titulo="Configurações da Plataforma"
        subtitulo="Parâmetros institucionais, política de senhas e armazenamento de ativos"
      />
      <FeedbackBanner feedback={feedback} onFechar={() => setFeedback(null)} />

      <form onSubmit={salvar} className="max-w-2xl space-y-4 rounded-xl border border-[#E5EAE8] bg-white p-6 text-xs">
        <div>
          <label className="mb-1 block font-medium text-[#2A3E38]">Nome institucional da plataforma</label>
          <input
            required
            value={cfg.nomePlataforma}
            onChange={(e) => setCfg({ ...cfg, nomePlataforma: e.target.value })}
            className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
          />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">E-mail de suporte</label>
            <input
              type="email"
              value={cfg.suporteEmail ?? ""}
              onChange={(e) => setCfg({ ...cfg, suporteEmail: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">WhatsApp de suporte</label>
            <input
              value={cfg.suporteWhatsapp ?? ""}
              onChange={(e) => setCfg({ ...cfg, suporteWhatsapp: e.target.value })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Comprimento mínimo de senha</label>
            <input
              type="number"
              min={8}
              max={32}
              value={cfg.politicaSenhaMinima}
              onChange={(e) => setCfg({ ...cfg, politicaSenhaMinima: Number(e.target.value) })}
              className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2 text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block font-medium text-[#2A3E38]">Armazenamento de logos</label>
            <input
              disabled
              value={`${cfg.armazenamentoModo} (fora do banco · máx. 5 MB)`}
              className="w-full rounded-lg border border-[#E5EAE8] bg-[#F6F8F7] px-3 py-2 text-sm text-[#5C706A]"
            />
          </div>
        </div>
        <label className="flex items-center gap-2 pt-1">
          <input
            type="checkbox"
            checked={cfg.permitirAutoCadastro}
            onChange={(e) => setCfg({ ...cfg, permitirAutoCadastro: e.target.checked })}
            className="accent-[#0F7659]"
          />
          Permitir auto-cadastro público de novas clínicas (desativado por padrão)
        </label>
        <div className="flex justify-end border-t border-[#EFF3F1] pt-3">
          <button type="submit" disabled={salvando} className="rounded-lg bg-[#0F7659] px-4 py-2 font-medium text-white">
            {salvando ? "Salvando..." : "Salvar configurações"}
          </button>
        </div>
      </form>
    </div>
  );
}
