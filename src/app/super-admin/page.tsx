import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { obterSessaoSuperAdminObrigatoria } from "@/lib/auth";
import { KpiCard, PageHeader, StatusBadge } from "@/components/ui/primitives";
import { Building2, Plus, ShieldCheck, Users } from "lucide-react";

const ROTULO_PLANO: Record<string, string> = {
  ESSENCIAL: "Essencial",
  PROFISSIONAL: "Profissional",
  CLINICA_PLUS: "Clínica Plus",
  ENTERPRISE: "Enterprise",
};

export default async function SuperAdminDashboardPage() {
  const sessao = await obterSessaoSuperAdminObrigatoria();

  const inicioMes = new Date();
  inicioMes.setDate(1);
  inicioMes.setHours(0, 0, 0, 0);

  const [
    totalClinicas,
    clinicasAtivas,
    clinicasSuspensas,
    totalUsuarios,
    clinicasNoMes,
    distribuicaoPlanos,
    atividadesRecentes,
  ] = await Promise.all([
    prisma.clinica.count(),
    prisma.clinica.count({ where: { ativo: true, situacao: { in: ["ATIVA", "TRIAL"] } } }),
    prisma.clinica.count({ where: { OR: [{ ativo: false }, { situacao: "SUSPENSA" }] } }),
    prisma.usuario.count({ where: { papel: { not: "SUPER_ADMIN" } } }),
    prisma.clinica.count({ where: { criadoEm: { gte: inicioMes } } }),
    prisma.clinica.groupBy({ by: ["planoCodigo"], _count: { _all: true } }),
    prisma.auditoriaAcesso.findMany({
      where: {
        operacao: {
          in: [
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
          ],
        },
      },
      orderBy: { criadoEm: "desc" },
      take: 12,
      include: { clinica: { select: { nome: true } } },
    }),
  ]);

  const maxPlano = Math.max(1, ...distribuicaoPlanos.map((d) => d._count._all));

  return (
    <div>
      <PageHeader
        titulo={`Bem-vindo, ${sessao.nome.split(" ")[0]}`}
        subtitulo="Visão geral da plataforma NexoClínica — clínicas, usuários, planos e governança"
        acao={
          <div className="flex flex-wrap gap-2">
            <Link
              href="/super-admin/empresas?novo=1"
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0F7659] px-4 py-2 text-sm font-medium text-white hover:bg-[#0B5E46]"
            >
              <Plus className="h-4 w-4" />
              Cadastrar clínica
            </Link>
            <Link
              href="/super-admin/usuarios"
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#DCE3E0] bg-white px-3.5 py-2 text-sm font-medium text-[#11231E] hover:bg-[#F3F6F5]"
            >
              <Users className="h-4 w-4 text-[#0F7659]" />
              Usuários
            </Link>
          </div>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <KpiCard titulo="Total de clínicas" valor={totalClinicas} />
        <KpiCard titulo="Clínicas ativas" valor={clinicasAtivas} destaque="green" />
        <KpiCard titulo="Clínicas suspensas" valor={clinicasSuspensas} destaque={clinicasSuspensas > 0 ? "orange" : undefined} />
        <KpiCard titulo="Total de usuários" valor={totalUsuarios} />
        <KpiCard titulo="Novas neste mês" valor={clinicasNoMes} destaque="green" />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_1.4fr]">
        <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#11231E]">Distribuição por plano</h2>
            <Link href="/super-admin/planos" className="text-xs font-medium text-[#0F7659] hover:underline">
              Gerenciar planos
            </Link>
          </div>
          <div className="mt-4 space-y-3">
            {distribuicaoPlanos.length === 0 ? (
              <p className="text-xs text-[#5C706A]">Nenhuma clínica cadastrada ainda.</p>
            ) : (
              distribuicaoPlanos.map((item) => {
                const pct = Math.round((item._count._all / maxPlano) * 100);
                return (
                  <div key={item.planoCodigo}>
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-[#11231E]">
                        {ROTULO_PLANO[item.planoCodigo] ?? item.planoCodigo}
                      </span>
                      <span className="tabular-nums text-[#5C706A]">{item._count._all} clínica(s)</span>
                    </div>
                    <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-[#EFF3F1]">
                      <div className="h-full rounded-full bg-[#0F7659]" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          <div className="mt-6 grid grid-cols-2 gap-2 border-t border-[#EFF3F1] pt-4">
            <Link
              href="/super-admin/empresas"
              className="flex items-center gap-2 rounded-lg border border-[#E5EAE8] p-2.5 text-xs font-medium text-[#11231E] hover:bg-[#F8FAF9]"
            >
              <Building2 className="h-4 w-4 text-[#0F7659]" />
              Empresas
            </Link>
            <Link
              href="/super-admin/seguranca"
              className="flex items-center gap-2 rounded-lg border border-[#E5EAE8] p-2.5 text-xs font-medium text-[#11231E] hover:bg-[#F8FAF9]"
            >
              <ShieldCheck className="h-4 w-4 text-[#0F7659]" />
              Sessões e segurança
            </Link>
          </div>
        </section>

        <section className="rounded-xl border border-[#E5EAE8] bg-white p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-[#11231E]">Atividades administrativas recentes</h2>
            <Link href="/super-admin/auditoria" className="text-xs font-medium text-[#0F7659] hover:underline">
              Ver auditoria completa
            </Link>
          </div>

          <div className="mt-4 divide-y divide-[#EFF3F1]">
            {atividadesRecentes.length === 0 ? (
              <p className="py-4 text-xs text-[#5C706A]">Nenhuma atividade administrativa registrada ainda.</p>
            ) : (
              atividadesRecentes.map((a) => (
                <div key={a.id} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-xs">
                  <div>
                    <p className="font-semibold text-[#11231E]">{a.operacao}</p>
                    <p className="text-[#5C706A]">
                      {a.clinica?.nome ?? "Plataforma global"} ·{" "}
                      <span className="tabular-nums">
                        {new Date(a.criadoEm).toLocaleString("pt-BR")}
                      </span>
                    </p>
                  </div>
                  <StatusBadge
                    label={a.resultado}
                    tone={a.resultado === "SUCESSO" ? "green" : a.resultado === "NEGADO" ? "orange" : "red"}
                  />
                </div>
              ))
            )}
          </div>
        </section>
      </div>
    </div>
  );
}
