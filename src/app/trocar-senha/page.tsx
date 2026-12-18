"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Activity, Eye, EyeOff, ShieldCheck } from "lucide-react";

export default function TrocarSenhaPage() {
  const router = useRouter();
  const [senhaAtual, setSenhaAtual] = useState("");
  const [novaSenha, setNovaSenha] = useState("");
  const [confirmarSenha, setConfirmarSenha] = useState("");
  const [mostrar, setMostrar] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    if (novaSenha !== confirmarSenha) {
      setErro("A confirmação da nova senha não confere.");
      return;
    }
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/trocar-senha", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ senhaAtual, novaSenha, confirmarSenha }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível alterar a senha.");
        return;
      }
      router.push(data.redirectTo || "/");
      router.refresh();
    } catch {
      setErro("Erro de conexão ao atualizar senha.");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#F6F8F7] p-6">
      <div className="w-full max-w-md rounded-2xl border border-[#E5EAE8] bg-white p-8 shadow-sm">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#0F7659] text-white">
            <Activity className="h-5 w-5" />
          </div>
          <span className="text-lg font-semibold tracking-tight text-[#11231E]">
            Nexo<span className="text-[#0F7659]">Clínica</span>
          </span>
        </div>

        <div className="mt-6 flex items-start gap-3 rounded-xl border border-[#DCEEE7] bg-[#F2FAF6] p-3.5">
          <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-[#0F7659]" />
          <div>
            <h1 className="text-base font-semibold text-[#11231E]">Troca obrigatória de senha</h1>
            <p className="mt-0.5 text-xs text-[#425851]">
              Por segurança, defina uma nova senha pessoal para liberar o acesso completo à plataforma.
            </p>
          </div>
        </div>

        {erro && (
          <div role="alert" className="mt-4 rounded-lg bg-[#FEECEC] px-3 py-2 text-xs font-medium text-[#C62828]">
            {erro}
          </div>
        )}

        <form onSubmit={onSubmit} className="mt-5 space-y-4">
          <div>
            <label htmlFor="senhaAtual" className="block text-xs font-medium text-[#2A3E38]">
              Senha provisória / atual
            </label>
            <input
              id="senhaAtual"
              type={mostrar ? "text" : "password"}
              required
              minLength={6}
              value={senhaAtual}
              onChange={(e) => setSenhaAtual(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD9] px-3 py-2.5 text-sm focus:border-[#0F7659] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="novaSenha" className="block text-xs font-medium text-[#2A3E38]">
              Nova senha (mínimo 8 caracteres, letras e números)
            </label>
            <div className="relative mt-1.5">
              <input
                id="novaSenha"
                type={mostrar ? "text" : "password"}
                required
                minLength={8}
                value={novaSenha}
                onChange={(e) => setNovaSenha(e.target.value)}
                className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2.5 pr-10 text-sm focus:border-[#0F7659] focus:outline-none"
              />
              <button
                type="button"
                aria-label="Alternar visibilidade das senhas"
                onClick={() => setMostrar((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F847D]"
              >
                {mostrar ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="confirmarSenha" className="block text-xs font-medium text-[#2A3E38]">
              Confirmar nova senha
            </label>
            <input
              id="confirmarSenha"
              type={mostrar ? "text" : "password"}
              required
              minLength={8}
              value={confirmarSenha}
              onChange={(e) => setConfirmarSenha(e.target.value)}
              className="mt-1.5 w-full rounded-lg border border-[#D4DDD9] px-3 py-2.5 text-sm focus:border-[#0F7659] focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={carregando}
            className="w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46] disabled:opacity-60"
          >
            {carregando ? "Salvando nova senha..." : "Salvar nova senha e continuar"}
          </button>
        </form>
      </div>
    </div>
  );
}
