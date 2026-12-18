import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { exigirSuperAdmin } from "@/lib/autorizacao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();

    const inicioMes = new Date();
    inicioMes.setDate(1);
    inicioMes.setHours(0, 0, 0, 0);

    const [
      totalClinicas,
      clinicasAtivas,
      clinicasSuspensas,
      totalUsuarios,
      clinicasNoMes,
      porPlano,
      atividadesRecentes,
    ] = await Promise.all([
      prisma.clinica.count(),
      prisma.clinica.count({ where: { ativo: true, situacao: { in: ["ATIVA", "TRIAL"] } } }),
      prisma.clinica.count({ where: { OR: [{ ativo: false }, { situacao: "SUSPENSA" }] } }),
      prisma.usuario.count({ where: { papel: { not: "SUPER_ADMIN" } } }),
      prisma.clinica.count({ where: { criadoEm: { gte: inicioMes } } }),
      prisma.clinica.groupBy({
        by: ["planoCodigo"],
        _count: { _all: true },
      }),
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
        take: 15,
        include: {
          clinica: { select: { id: true, nome: true } },
        },
      }),
    ]);

    return NextResponse.json({
      indicadores: {
        totalClinicas,
        clinicasAtivas,
        clinicasSuspensas,
        totalUsuarios,
        clinicasNoMes,
      },
      distribuicaoPlanos: porPlano.map((p) => ({
        plano: p.planoCodigo,
        total: p._count._all,
      })),
      atividadesRecentes,
    });
  });
}
