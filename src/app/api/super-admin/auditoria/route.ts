import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { exigirSuperAdmin } from "@/lib/autorizacao";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();

    const { searchParams } = new URL(req.url);
    const operacao = (searchParams.get("operacao") ?? "").trim();
    const clinicaId = (searchParams.get("clinicaId") ?? "").trim();
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const pageSize = Math.min(100, Math.max(10, Number(searchParams.get("pageSize") ?? "25") || 25));

    const where = {
      ...(operacao && operacao !== "TODAS" ? { operacao } : {}),
      ...(clinicaId && clinicaId !== "TODAS"
        ? clinicaId === "GLOBAL"
          ? { clinicaId: null }
          : { clinicaId }
        : {}),
    };

    const [total, registros] = await Promise.all([
      prisma.auditoriaAcesso.count({ where }),
      prisma.auditoriaAcesso.findMany({
        where,
        orderBy: { criadoEm: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          clinica: { select: { id: true, nome: true } },
        },
      }),
    ]);

    return NextResponse.json({
      registros,
      paginacao: { page, pageSize, total, totalPaginas: Math.max(1, Math.ceil(total / pageSize)) },
    });
  });
}
