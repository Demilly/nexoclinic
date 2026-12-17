"use client";

import { useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  BarChart3,
  Bell,
  Calendar,
  FileSpreadsheet,
  FileText,
  Layers,
  LayoutGrid,
  LogOut,
  Package,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings2,
  Stethoscope,
  Users,
  Wallet,
} from "lucide-react";
import { iniciaisNome } from "@/lib/format";

const NAV_ITEMS = [
  { href: "/", label: "Visão geral", icon: LayoutGrid },
  { href: "/agenda", label: "Agenda", icon: Calendar },
  { href: "/pacientes", label: "Pacientes", icon: Users },
  { href: "/atendimentos", label: "Atendimentos", icon: Activity },
  { href: "/prontuarios", label: "Prontuários", icon: FileText },
  { href: "/tratamentos", label: "Tratamentos", icon: Layers },
  { href: "/profissionais", label: "Profissionais", icon: Stethoscope },
  { href: "/financeiro", label: "Financeiro", icon: Wallet },
  { href: "/produtos", label: "Produtos e estoque", icon: Package },
  { href: "/fiscal", label: "Fiscal", icon: FileSpreadsheet },
  { href: "/relatorios", label: "Relatórios", icon: BarChart3 },
  { href: "/configuracoes", label: "Configurações", icon: Settings2 },
];

interface AppShellProps {
  children: ReactNode;
  usuario: { nome: string; papel: string };
  clinica: { nome: string; especialidadePrincipal: string };
  unidadeNome: string;
}

export function AppShell({ children, usuario, clinica, unidadeNome }: AppShellProps) {
  const pathname = usePathname();
  const router = useRouter();
  const [recolhido, setRecolhido] = useState(false);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="flex min-h-screen bg-[#F6F8F7]">
      <aside
        className={`flex flex-col bg-[#0B241E] text-[#CFE2DC] transition-all duration-200 ${
          recolhido ? "w-[72px]" : "w-[236px]"
        } shrink-0`}
      >
        <div className="flex items-center gap-2.5 px-4 py-5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#16A37A] text-white">
            <Activity className="h-4 w-4" />
          </div>
          {!recolhido && (
            <span className="text-base font-semibold tracking-tight text-white">
              Nexo<span className="text-[#4EE1B2]">Clínica</span>
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={() => setRecolhido((v) => !v)}
          className="mx-3 mb-3 flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[#9AB8AE] hover:bg-[#14372E] hover:text-white"
        >
          {recolhido ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          {!recolhido && <span>Recolher menu</span>}
        </button>

        <nav className="flex-1 space-y-0.5 px-2.5">
          {NAV_ITEMS.map(({ href, label, icon: Icon }) => {
            const ativo = href === "/" ? pathname === "/" : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm transition-colors ${
                  ativo
                    ? "bg-[#144437] font-medium text-white"
                    : "text-[#B6D0C7] hover:bg-[#12342B] hover:text-white"
                }`}
                title={recolhido ? label : undefined}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {!recolhido && <span className="truncate">{label}</span>}
              </Link>
            );
          })}
        </nav>

        {!recolhido && (
          <div className="m-3 rounded-xl bg-[#102E26] p-3 text-xs">
            <p className="font-medium text-white truncate">{clinica.nome}</p>
            <p className="mt-1 text-[#9AB8AE]">Especialidade ativa</p>
            <span className="mt-1.5 inline-block rounded-md bg-[#144437] px-2 py-0.5 text-[11px] font-medium text-[#7EF0CA]">
              {clinica.especialidadePrincipal}
            </span>
          </div>
        )}
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex h-16 items-center justify-between border-b border-[#E5EAE8] bg-white px-6">
          <div className="relative w-full max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7E928C]" />
            <input
              type="search"
              placeholder="Buscar paciente, CPF ou atendimento..."
              className="w-full rounded-lg border border-[#DCE3E0] bg-[#F8FAF9] py-2 pl-9 pr-3 text-sm text-[#11231E] placeholder:text-[#7E928C] focus:border-[#0F7659] focus:bg-white focus:outline-none"
            />
          </div>

          <div className="flex items-center gap-3">
            <span className="hidden rounded-lg border border-[#DCE3E0] bg-white px-3 py-1.5 text-xs font-medium text-[#2A3E38] sm:inline-block">
              {unidadeNome}
            </span>

            <button
              type="button"
              className="relative rounded-lg border border-[#E5EAE8] p-2 text-[#425851] hover:bg-[#F6F8F7]"
              aria-label="Notificações"
            >
              <Bell className="h-4 w-4" />
            </button>

            <div className="flex items-center gap-2.5 border-l border-[#E5EAE8] pl-3">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E6F6EF] text-xs font-semibold text-[#0F7659]">
                {iniciaisNome(usuario.nome)}
              </div>
              <div className="hidden text-left leading-tight md:block">
                <p className="text-xs font-semibold text-[#11231E]">{usuario.nome}</p>
                <p className="text-[11px] text-[#5C706A]">{usuario.papel}</p>
              </div>
              <button
                type="button"
                onClick={sair}
                title="Sair"
                className="rounded-lg p-1.5 text-[#5C706A] hover:bg-[#F6F8F7] hover:text-[#C62828]"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 p-6">{children}</main>
      </div>
    </div>
  );
}
