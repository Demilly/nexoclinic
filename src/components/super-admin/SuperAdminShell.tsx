"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Activity,
  Building2,
  CreditCard,
  FileSearch,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  ShieldCheck,
  Users,
  X,
} from "lucide-react";
import { iniciaisNome } from "@/lib/format";

const NAV_SUPER_ADMIN = [
  { href: "/super-admin", label: "Visão geral", icon: LayoutDashboard, exato: true },
  { href: "/super-admin/empresas", label: "Empresas / Clínicas", icon: Building2, exato: false },
  { href: "/super-admin/usuarios", label: "Usuários", icon: Users, exato: false },
  { href: "/super-admin/planos", label: "Planos e assinaturas", icon: CreditCard, exato: false },
  { href: "/super-admin/configuracoes", label: "Configurações", icon: Settings, exato: false },
  { href: "/super-admin/auditoria", label: "Auditoria", icon: FileSearch, exato: false },
  { href: "/super-admin/seguranca", label: "Segurança", icon: ShieldCheck, exato: false },
];

export function SuperAdminShell({
  children,
  usuario,
}: {
  children: ReactNode;
  usuario: { nome: string; email: string };
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [drawerMobile, setDrawerMobile] = useState(false);

  useEffect(() => {
    setDrawerMobile(false);
  }, [pathname]);

  async function sair() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  function renderNav(mobile = false) {
    return (
      <div className="flex h-full flex-col">
        <div className="flex items-center justify-between px-4 py-5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#16A37A] text-white">
              <Activity className="h-4 w-4" />
            </div>
            <div>
              <p className="text-sm font-semibold tracking-tight text-white">
                Nexo<span className="text-[#4EE1B2]">Clínica</span>
              </p>
              <p className="text-[10px] font-medium uppercase tracking-widest text-[#7EF0CA]">
                Super Admin
              </p>
            </div>
          </div>
          {mobile && (
            <button
              type="button"
              onClick={() => setDrawerMobile(false)}
              aria-label="Fechar menu administrativo"
              className="rounded-lg p-1 text-[#9AB8AE] hover:bg-[#14372E] hover:text-white"
            >
              <X className="h-5 w-5" />
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-0.5 overflow-y-auto px-2.5" aria-label="Navegação da plataforma">
          {NAV_SUPER_ADMIN.map(({ href, label, icon: Icon, exato }) => {
            const ativo = exato ? pathname === href : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm transition-colors ${
                  ativo
                    ? "bg-[#144437] font-medium text-white"
                    : "text-[#B6D0C7] hover:bg-[#12342B] hover:text-white"
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate">{label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-[#15382F] p-3">
          <button
            type="button"
            onClick={sair}
            className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-[#F7B6B6] hover:bg-[#3A1C1C] hover:text-white"
          >
            <LogOut className="h-4 w-4" />
            <span>Sair da plataforma</span>
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen bg-[#F6F8F7]">
      <aside className="hidden w-[252px] shrink-0 bg-[#0B241E] text-[#CFE2DC] md:block">
        {renderNav(false)}
      </aside>

      {drawerMobile && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div className="fixed inset-0 bg-black/50" onClick={() => setDrawerMobile(false)} />
          <aside className="relative z-10 w-[264px] bg-[#0B241E] text-[#CFE2DC] shadow-2xl">
            {renderNav(true)}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#E5EAE8] bg-white px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerMobile(true)}
              aria-label="Abrir menu administrativo"
              className="rounded-lg border border-[#E5EAE8] p-2 text-[#11231E] md:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>
            <span className="rounded-md bg-[#E6F6EF] px-2.5 py-1 text-xs font-semibold text-[#0F7659]">
              Central da Plataforma
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#0B241E] text-xs font-semibold text-[#4EE1B2]">
              {iniciaisNome(usuario.nome)}
            </div>
            <div className="hidden text-left leading-tight sm:block">
              <p className="text-xs font-semibold text-[#11231E]">{usuario.nome}</p>
              <p className="text-[11px] text-[#5C706A]">{usuario.email}</p>
            </div>
          </div>
        </header>

        <main className="flex-1 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  );
}
