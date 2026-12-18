import crypto from "node:crypto";
import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";
import { verificarRateLimit } from "@/lib/rate-limit";

export const dynamic = "force-dynamic";

const criarClinicaSchema = z.object({
  // Etapa 1 — Identificação
  razaoSocial: z.string().trim().min(2, "Informe a razão social"),
  nome: z.string().trim().min(2, "Informe o nome fantasia"),
  cnpj: z.string().trim().min(14, "Informe um CNPJ válido"),
  inscricaoMunicipal: z.string().trim().optional().nullable(),
  especialidadePrincipal: z.string().trim().min(2).default("Fisioterapia"),
  tipoEstabelecimento: z.string().trim().min(2).default("Clínica"),
  // Etapa 2 — Identidade visual (cores; logos via upload multipart)
  corPrimaria: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Cor primária inválida")
    .default("#0F7659"),
  corSecundaria: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/, "Cor secundária inválida")
    .default("#0B241E"),
  // Etapa 3 — Contato
  email: z.string().trim().email("E-mail institucional inválido"),
  telefone: z.string().trim().optional().nullable(),
  whatsapp: z.string().trim().optional().nullable(),
  site: z.string().trim().optional().nullable(),
  cep: z.string().trim().optional().nullable(),
  endereco: z.string().trim().optional().nullable(),
  numero: z.string().trim().optional().nullable(),
  complemento: z.string().trim().optional().nullable(),
  bairro: z.string().trim().optional().nullable(),
  cidade: z.string().trim().optional().nullable(),
  uf: z.string().trim().max(2).optional().nullable(),
  // Etapa 4 — Responsável
  responsavelNome: z.string().trim().optional().nullable(),
  responsavelCpf: z.string().trim().optional().nullable(),
  responsavelEmail: z.string().trim().email("E-mail do responsável inválido").optional().or(z.literal("")),
  responsavelTelefone: z.string().trim().optional().nullable(),
  responsavelCargo: z.string().trim().optional().nullable(),
  // Etapa 5 — Plano
  planoCodigo: z.enum(["ESSENCIAL", "PROFISSIONAL", "CLINICA_PLUS", "ENTERPRISE"]).default("PROFISSIONAL"),
  planoInicioEm: z.string().optional().nullable(),
  planoVencimentoEm: z.string().optional().nullable(),
  limiteUsuarios: z.coerce.number().int().min(1).max(5000).default(10),
  limiteUnidades: z.coerce.number().int().min(1).max(500).default(3),
  situacao: z.enum(["ATIVA", "TRIAL", "SUSPENSA", "INADIMPLENTE", "CANCELADA"]).default("ATIVA"),
  observacoesAdmin: z.string().trim().max(1000).optional().nullable(),
  // Etapa 6 — Primeiro administrador (sempre GESTOR da própria clínica, nunca SUPER_ADMIN)
  adminNome: z.string().trim().min(2, "Informe o nome do primeiro administrador"),
  adminEmail: z.string().trim().email("Informe um e-mail válido para o primeiro administrador"),
  adminSenhaTemporaria: z.string().min(8, "Senha temporária deve ter no mínimo 8 caracteres").optional().or(z.literal("")),
});

function normalizarCnpj(valor: string): string {
  return valor.replace(/\D/g, "");
}

function gerarSenhaTemporariaSegura(): string {
  // Gera senha forte com letras maiúsculas, minúsculas e dígitos (ex.: Nx4kP9mQ2rT8)
  const chars = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789";
  const bytes = crypto.randomBytes(12);
  let senha = "Nx";
  for (let i = 0; i < 10; i++) {
    senha += chars[bytes[i] % chars.length];
  }
  return `${senha}9`;
}

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();

    const { searchParams } = new URL(req.url);
    const q = (searchParams.get("q") ?? "").trim();
    const situacao = (searchParams.get("situacao") ?? "").trim();
    const plano = (searchParams.get("plano") ?? "").trim();
    const page = Math.max(1, Number(searchParams.get("page") ?? "1") || 1);
    const pageSize = Math.min(50, Math.max(5, Number(searchParams.get("pageSize") ?? "12") || 12));

    const digits = q.replace(/\D/g, "");
    const where = {
      ...(q
        ? {
            OR: [
              { nome: { contains: q, mode: "insensitive" as const } },
              { razaoSocial: { contains: q, mode: "insensitive" as const } },
              { email: { contains: q, mode: "insensitive" as const } },
              ...(digits.length >= 3 ? [{ cnpj: { contains: digits } }] : []),
            ],
          }
        : {}),
      ...(situacao && situacao !== "TODAS"
        ? { situacao: situacao as "ATIVA" | "TRIAL" | "SUSPENSA" | "INADIMPLENTE" | "CANCELADA" }
        : {}),
      ...(plano && plano !== "TODOS"
        ? { planoCodigo: plano as "ESSENCIAL" | "PROFISSIONAL" | "CLINICA_PLUS" | "ENTERPRISE" }
        : {}),
    };

    const [total, clinicas] = await Promise.all([
      prisma.clinica.count({ where }),
      prisma.clinica.findMany({
        where,
        orderBy: { criadoEm: "desc" },
        skip: (page - 1) * pageSize,
        take: pageSize,
        select: {
          id: true,
          nome: true,
          razaoSocial: true,
          cnpj: true,
          email: true,
          telefone: true,
          logoUrl: true,
          corPrimaria: true,
          planoCodigo: true,
          situacao: true,
          ativo: true,
          limiteUsuarios: true,
          limiteUnidades: true,
          criadoEm: true,
          _count: { select: { usuarios: true, unidades: true } },
        },
      }),
    ]);

    return NextResponse.json({
      clinicas,
      paginacao: {
        page,
        pageSize,
        total,
        totalPaginas: Math.max(1, Math.ceil(total / pageSize)),
      },
    });
  });
}

export async function POST(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    await verificarRateLimit(`super_admin_criar_clinica:${sessao.usuarioId}`, 30, 300);

    const body = await req.json();
    const parsed = criarClinicaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const d = parsed.data;
    const cnpjLimpo = normalizarCnpj(d.cnpj);
    if (cnpjLimpo.length !== 14) {
      throw new ApiError(400, "CNPJ deve conter exatamente 14 dígitos.", "CNPJ_INVALIDO");
    }

    const adminEmail = d.adminEmail.trim().toLowerCase();

    const [cnpjExiste, emailExiste] = await Promise.all([
      prisma.clinica.findUnique({ where: { cnpj: cnpjLimpo }, select: { id: true } }),
      prisma.usuario.findUnique({ where: { email: adminEmail }, select: { id: true } }),
    ]);

    if (cnpjExiste) {
      throw new ApiError(409, "Já existe uma clínica cadastrada com este CNPJ.", "CNPJ_DUPLICADO");
    }
    if (emailExiste) {
      throw new ApiError(409, "O e-mail informado para o administrador já está em uso.", "EMAIL_DUPLICADO");
    }

    const senhaTemporaria =
      d.adminSenhaTemporaria && d.adminSenhaTemporaria.length >= 8
        ? d.adminSenhaTemporaria
        : gerarSenhaTemporariaSegura();
    const senhaHash = await bcrypt.hash(senhaTemporaria, 10);

    const resultado = await prisma.$transaction(async (tx) => {
      const clinica = await tx.clinica.create({
        data: {
          nome: d.nome,
          razaoSocial: d.razaoSocial,
          cnpj: cnpjLimpo,
          inscricaoMunicipal: d.inscricaoMunicipal || null,
          especialidadePrincipal: d.especialidadePrincipal,
          especialidadesAtivas: [d.especialidadePrincipal],
          tipoEstabelecimento: d.tipoEstabelecimento,
          corPrimaria: d.corPrimaria,
          corSecundaria: d.corSecundaria,
          email: d.email.toLowerCase(),
          telefone: d.telefone || null,
          whatsapp: d.whatsapp || null,
          site: d.site || null,
          cep: d.cep?.replace(/\D/g, "") || null,
          endereco: d.endereco || null,
          numero: d.numero || null,
          complemento: d.complemento || null,
          bairro: d.bairro || null,
          cidade: d.cidade || null,
          uf: d.uf?.toUpperCase() || null,
          responsavelNome: d.responsavelNome || null,
          responsavelCpf: d.responsavelCpf?.replace(/\D/g, "") || null,
          responsavelEmail: d.responsavelEmail ? d.responsavelEmail.toLowerCase() : null,
          responsavelTelefone: d.responsavelTelefone || null,
          responsavelCargo: d.responsavelCargo || null,
          planoCodigo: d.planoCodigo,
          planoInicioEm: d.planoInicioEm ? new Date(d.planoInicioEm) : new Date(),
          planoVencimentoEm: d.planoVencimentoEm ? new Date(d.planoVencimentoEm) : null,
          limiteUsuarios: d.limiteUsuarios,
          limiteUnidades: d.limiteUnidades,
          situacao: d.situacao,
          ativo: d.situacao !== "SUSPENSA" && d.situacao !== "CANCELADA",
          observacoesAdmin: d.observacoesAdmin || null,
        },
      });

      const unidade = await tx.unidade.create({
        data: {
          clinicaId: clinica.id,
          nome: "Unidade Principal",
          endereco: d.endereco ? `${d.endereco}${d.numero ? `, ${d.numero}` : ""}` : null,
          telefone: d.telefone || null,
        },
      });

      await tx.sala.create({
        data: {
          unidadeId: unidade.id,
          nome: "Sala 1",
        },
      });

      const admin = await tx.usuario.create({
        data: {
          clinicaId: clinica.id,
          unidadePadraoId: unidade.id,
          nome: d.adminNome,
          email: adminEmail,
          senhaHash,
          papel: "GESTOR",
          ativo: true,
          trocarSenhaObrigatorio: true,
          conviteEnviadoEm: new Date(),
        },
        select: {
          id: true,
          nome: true,
          email: true,
          papel: true,
          clinicaId: true,
        },
      });

      return { clinica, unidade, admin };
    });

    await registrarAuditoria({
      clinicaId: resultado.clinica.id,
      usuarioId: sessao.usuarioId,
      operacao: "CLINICA_CRIADA",
      entidade: "Clinica",
      entidadeId: resultado.clinica.id,
      ip: ctx.ip,
      detalhes: {
        nome: resultado.clinica.nome,
        cnpj: resultado.clinica.cnpj,
        plano: resultado.clinica.planoCodigo,
        situacao: resultado.clinica.situacao,
      },
    });

    await registrarAuditoria({
      clinicaId: resultado.clinica.id,
      usuarioId: sessao.usuarioId,
      operacao: "ADMINISTRADOR_CRIADO",
      entidade: "Usuario",
      entidadeId: resultado.admin.id,
      ip: ctx.ip,
      detalhes: {
        email: resultado.admin.email,
        papel: resultado.admin.papel,
      },
    });

    return NextResponse.json(
      {
        clinica: resultado.clinica,
        administrador: resultado.admin,
        senhaTemporariaGerada: senhaTemporaria,
      },
      { status: 201 }
    );
  });
}
