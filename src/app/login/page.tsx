"use client";

import { useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { Activity, Eye, EyeOff } from "lucide-react";

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("renata@clinica.com.br");
  const [senha, setSenha] = useState("123456");
  const [manterConectado, setManterConectado] = useState(true);
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [carregando, setCarregando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErro(null);
    setCarregando(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, senha, manterConectado }),
      });
      const data = await res.json();
      if (!res.ok) {
        setErro(data.erro ?? "Não foi possível entrar");
        return;
      }
      const destino = typeof data.redirectTo === "string" && data.redirectTo.startsWith("/") ? data.redirectTo : "/";
      router.push(destino);
      router.refresh();
    } catch {
      setErro("Erro de conexão com o servidor");
    } finally {
      setCarregando(false);
    }
  }

  return (
    <div className="grid min-h-screen lg:grid-cols-2">
      <section className="flex flex-col justify-between bg-[#0B241E] p-10 text-white lg:p-14">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[#16A37A]">
            <Activity className="h-5 w-5 text-white" />
          </div>
          <span className="text-lg font-semibold tracking-tight">
            Nexo<span className="text-[#4EE1B2]">Clínica</span>
          </span>
        </div>

        <div className="my-12 max-w-md">
          <p className="text-xs font-semibold uppercase tracking-widest text-[#4EE1B2]">
            Gestão inteligente de clínicas e atendimentos
          </p>
          <h1 className="mt-3 text-4xl font-semibold leading-tight tracking-tight">
            Mais organização para cuidar melhor.
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-[#A8C4BB]">
            Agenda, prontuário, pacotes de sessões, financeiro e emissão fiscal integrados num só lugar.
          </p>
        </div>

        <div className="grid max-w-md grid-cols-2 gap-3">
          <div className="rounded-xl bg-[#102E26] p-4">
            <p className="text-xs text-[#9AB8AE]">Hoje na agenda</p>
            <p className="mt-1 text-xl font-semibold">5 sessões</p>
            <p className="mt-0.5 text-xs text-[#4EE1B2]">PostgreSQL ativo</p>
          </div>
          <div className="rounded-xl bg-[#102E26] p-4">
            <p className="text-xs text-[#9AB8AE]">Acesso demonstração</p>
            <p className="mt-1 text-sm font-medium">renata@clinica.com.br</p>
            <p className="mt-0.5 text-xs text-[#9AB8AE]">Senha: 123456</p>
          </div>
        </div>
      </section>

      <section className="flex items-center justify-center bg-[#F6F8F7] p-6">
        <form
          onSubmit={onSubmit}
          className="w-full max-w-md rounded-2xl border border-[#E5EAE8] bg-white p-8 shadow-sm"
        >
          <h2 className="text-2xl font-semibold text-[#11231E]">Entrar</h2>
          <p className="mt-1 text-sm text-[#5C706A]">Acesse a Clínica Movimento &amp; Saúde.</p>

          {erro && (
            <div className="mt-4 rounded-lg bg-[#FEECEC] px-3 py-2 text-xs font-medium text-[#C62828]">
              {erro}
            </div>
          )}

          <div className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#2A3E38]">E-mail</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-[#D4DDD9] px-3 py-2.5 text-sm focus:border-[#0F7659] focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[#2A3E38]">Senha</label>
              <div className="relative mt-1.5">
                <input
                  type={mostrarSenha ? "text" : "password"}
                  required
                  minLength={6}
                  value={senha}
                  onChange={(e) => setSenha(e.target.value)}
                  className="w-full rounded-lg border border-[#D4DDD9] px-3 py-2.5 pr-10 text-sm focus:border-[#0F7659] focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => setMostrarSenha((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-[#6F847D]"
                >
                  {mostrarSenha ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-[#425851]">
              <input
                type="checkbox"
                checked={manterConectado}
                onChange={(e) => setManterConectado(e.target.checked)}
                className="h-4 w-4 rounded accent-[#0F7659]"
              />
              Manter conectado
            </label>

            <button
              type="submit"
              disabled={carregando}
              className="w-full rounded-lg bg-[#0F7659] py-2.5 text-sm font-medium text-white hover:bg-[#0B5E46] disabled:opacity-60"
            >
              {carregando ? "Entrando..." : "Entrar"}
            </button>
          </div>
        </form>
      </section>
    </div>
  );
}
