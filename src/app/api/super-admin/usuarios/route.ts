import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";

export const dynamic = "force-dynamic";

const criarUsuarioSchema = z.object({
  clinicaId: z.string().min(1, "Selecione a clínica"),
  nome: z.string().trim().min(2, "Informe o nome completo"),
  email: z.string().trim().email("Informe um e-mail válido"),
  papel: z.enum(["GESTOR", "PROFISSIONAL", "RECEPCAO", "FINANCEIRO"]).default("GESTOR"),
  senhaTemporaria: z.string().min(8).optional().or(z.literal("")),
});

function gerarSenhaSegura(): string {
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(10);
  let s = "Nx";
  for (let i = 0; i < 10; i++) s += chars[bytes[i] % chars.length];
  return `${s}7`;
}

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim();
    const clinicaId = (searchParams.get("clinicaId") ?? "").trim();
    const papel = (searchParams.get("papel") ?? "").trim();
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? "15") || 15));

    const where = {
      ...(q
        ? {
            OR: [
              { nome: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
            ],
          }
        : {}),
      ...(clinicaId && clinicaId !== "TODAS" ? { clinicaId } : {}),
      ...(papel && papel !== "TODOS"
        ? { papel: papel as "SUPER_ADMIN" | "GESTOR" | "PROFISSIONAL" | "RECEPCAO" | "FINANCEIRO" }
        : {}),
    };

    const [total, usuarios] = await Promise.all([
      prisma.usuario.count({ where }),
      prisma.usuario.findMany({
        where,
        orderBy: { criadoEm: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          nome: true,
          email: true,
          papel: true,
          ativo: true,
          trocarSenhaObrigatorio: true,
          ultimoAcessoEm: true,
          conviteEnviadoEm: true,
          criadoEm: true,
          clinica: { select: { id: true, nome: true, situacao: true } },
          _count: { select: { sessoes: { where: { revogadaEm: null, expiraEm: { gt: new Date() } } } } },
        },
      }),
    ]);

    return NextResponse.json({
      usuarios,
      paginacao: { page, pageSize, total, totalPaginas: Math.max(1, Math.ceil(total / pageSize)) },
    });
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    const body = await req.json();
    const parsed = criarUsuarioSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const clinica = await prisma.clinica.findUnique({
      where: { id: parsed.data.clinicaId },
      include: { unidades: { take: 1, orderBy: { criadoEm: "asc" }, select: { id: true } } },
    });
    if (!clinica) {
      throw new ApiError(404, "Clínica não encontrada.", "RECURSO_NAO_ENCONTRADO");
    }

    const email = parsed.data.email.trim().toLowerCase();
    const existe = await prisma.usuario.findUnique({ where: { email }, select: { id: true } });
    if (existe) {
      throw new ApiError(409, "Já existe um usuário com este e-mail.", "EMAIL_DUPLICADO");
    }

    const senhaTemporaria =
      parsed.data.senhaTemporaria && parsed.data.senhaTemporaria.length >= 8
        ? parsed.data.senhaTemporaria
        : gerarSenhaSegura();
    const senhaHash = await bcrypt.hash(senhaTemporaria, 10);

    const usuario = await prisma.usuario.create({
      data: {
        clinicaId: clinica.id,
        unidadePadraoId: clinica.unidades[0]?.id ?? null,
        nome: parsed.data.nome,
        email,
        senhaHash,
        papel: parsed.data.papel,
        ativo: true,
        trocarSenhaObrigatorio: true,
        conviteEnviadoEm: new Date(),
      },
      select: {
        id: true,
        nome: true,
        email: true,
        papel: true,
        ativo: true,
        clinicaId: true,
      },
    });

    await registrarAuditoria({
      clinicaId: clinica.id,
      usuarioId: sessao.usuarioId,
      operacao: parsed.data.papel === "GESTOR" ? "ADMINISTRADOR_CRIADO" : "USUARIO_CRIADO_PLATAFORMA",
      entidade: "Usuario",
      entidadeId: usuario.id,
      ip: ctx.ip,
      detalhes: { email: usuario.email, papel: usuario.papel },
    });

    return NextResponse.json({ usuario, senhaTemporariaGerada: senhaTemporaria }, { status: 201 });
  });
}
