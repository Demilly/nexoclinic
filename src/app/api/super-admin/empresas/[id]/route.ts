import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirSuperAdmin } from "@/lib/autorizacao";
import { registrarAuditoria } from "@/lib/auditoria";
import { revogarSessoesClinica } from "@/lib/auth";

export const dynamic = "force-dynamic";

const atualizarClinicaSchema = z.object({
  acao: z.enum(["EDITAR", "SUSPENDER", "REATIVAR", "ALTERAR_PLANO"]).default("EDITAR"),
  motivoSuspensao: z.string().trim().max(400).optional().nullable(),
  nome: z.string().trim().min(2).optional(),
  razaoSocial: z.string().trim().min(2).optional().nullable(),
  cnpj: z.string().trim().optional().nullable(),
  inscricaoMunicipal: z.string().trim().optional().nullable(),
  especialidadePrincipal: z.string().trim().min(2).optional(),
  tipoEstabelecimento: z.string().trim().min(2).optional(),
  corPrimaria: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  corSecundaria: z
    .string()
    .regex(/^#[0-9A-Fa-f]{6}$/)
    .optional(),
  email: z.string().trim().email().optional().nullable(),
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
  responsavelNome: z.string().trim().optional().nullable(),
  responsavelCpf: z.string().trim().optional().nullable(),
  responsavelEmail: z.string().trim().email().optional().or(z.literal("")).nullable(),
  responsavelTelefone: z.string().trim().optional().nullable(),
  responsavelCargo: z.string().trim().optional().nullable(),
  planoCodigo: z.enum(["ESSENCIAL", "PROFISSIONAL", "CLINICA_PLUS", "ENTERPRISE"]).optional(),
  planoInicioEm: z.string().optional().nullable(),
  planoVencimentoEm: z.string().optional().nullable(),
  limiteUsuarios: z.coerce.number().int().min(1).max(5000).optional(),
  limiteUnidades: z.coerce.number().int().min(1).max(500).optional(),
  situacao: z.enum(["ATIVA", "TRIAL", "SUSPENSA", "INADIMPLENTE", "CANCELADA"]).optional(),
  observacoesAdmin: z.string().trim().max(1000).optional().nullable(),
});

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async () => {
    await exigirSuperAdmin();
    const { id } = await params;

    const clinica = await prisma.clinica.findUnique({
      where: { id },
      include: {
        unidades: { orderBy: { criadoEm: "asc" }, include: { _count: { select: { salas: true } } } },
        usuarios: {
          orderBy: { criadoEm: "desc" },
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
          },
        },
        auditorias: {
          orderBy: { criadoEm: "desc" },
          take: 40,
        },
        _count: {
          select: {
            pacientes: true,
            profissionais: true,
            agendamentos: true,
            sessoes: { where: { revogadaEm: null, expiraEm: { gt: new Date() } } },
          },
        },
      },
    });

    if (!clinica) {
      throw new ApiError(404, "Clínica não encontrada.", "RECURSO_NAO_ENCONTRADO");
    }

    return NextResponse.json(clinica);
  });
}

export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirSuperAdmin();
    const { id } = await params;

    const atual = await prisma.clinica.findUnique({ where: { id } });
    if (!atual) {
      throw new ApiError(404, "Clínica não encontrada.", "RECURSO_NAO_ENCONTRADO");
    }

    const body = await req.json();
    const parsed = atualizarClinicaSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    const d = parsed.data;

    if (d.acao === "SUSPENDER") {
      const atualizada = await prisma.clinica.update({
        where: { id },
        data: {
          ativo: false,
          situacao: "SUSPENSA",
          suspensaEm: new Date(),
          motivoSuspensao: d.motivoSuspensao || "Suspensa pelo administrador da plataforma.",
        },
      });
      await revogarSessoesClinica(id);
      await registrarAuditoria({
        clinicaId: id,
        usuarioId: sessao.usuarioId,
        operacao: "CLINICA_SUSPENSA",
        entidade: "Clinica",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: {
          antes: { situacao: atual.situacao, ativo: atual.ativo },
          depois: { situacao: atualizada.situacao, ativo: atualizada.ativo },
          motivo: atualizada.motivoSuspensao,
        },
      });
      return NextResponse.json(atualizada);
    }

    if (d.acao === "REATIVAR") {
      const atualizada = await prisma.clinica.update({
        where: { id },
        data: {
          ativo: true,
          situacao: "ATIVA",
          suspensaEm: null,
          motivoSuspensao: null,
        },
      });
      await registrarAuditoria({
        clinicaId: id,
        usuarioId: sessao.usuarioId,
        operacao: "CLINICA_REATIVADA",
        entidade: "Clinica",
        entidadeId: id,
        ip: ctx.ip,
        detalhes: {
          antes: { situacao: atual.situacao, ativo: atual.ativo },
          depois: { situacao: atualizada.situacao, ativo: atualizada.ativo },
        },
      });
      return NextResponse.json(atualizada);
    }

    let cnpjNormalizado: string | null | undefined = undefined;
    if (d.cnpj !== undefined) {
      const limpo = d.cnpj ? d.cnpj.replace(/\D/g, "") : "";
      if (limpo && limpo.length !== 14) {
        throw new ApiError(400, "CNPJ deve conter 14 dígitos.", "CNPJ_INVALIDO");
      }
      cnpjNormalizado = limpo || null;
      if (cnpjNormalizado && cnpjNormalizado !== atual.cnpj) {
        const conflito = await prisma.clinica.findUnique({
          where: { cnpj: cnpjNormalizado },
          select: { id: true },
        });
        if (conflito && conflito.id !== id) {
          throw new ApiError(409, "Já existe outra clínica cadastrada com este CNPJ.", "CNPJ_DUPLICADO");
        }
      }
    }

    const novaSituacao = d.situacao ?? atual.situacao;
    const novoAtivo = novaSituacao !== "SUSPENSA" && novaSituacao !== "CANCELADA";

    const atualizada = await prisma.clinica.update({
      where: { id },
      data: {
        ...(d.nome !== undefined ? { nome: d.nome } : {}),
        ...(d.razaoSocial !== undefined ? { razaoSocial: d.razaoSocial } : {}),
        ...(cnpjNormalizado !== undefined ? { cnpj: cnpjNormalizado } : {}),
        ...(d.inscricaoMunicipal !== undefined ? { inscricaoMunicipal: d.inscricaoMunicipal } : {}),
        ...(d.especialidadePrincipal !== undefined ? { especialidadePrincipal: d.especialidadePrincipal } : {}),
        ...(d.tipoEstabelecimento !== undefined ? { tipoEstabelecimento: d.tipoEstabelecimento } : {}),
        ...(d.corPrimaria !== undefined ? { corPrimaria: d.corPrimaria } : {}),
        ...(d.corSecundaria !== undefined ? { corSecundaria: d.corSecundaria } : {}),
        ...(d.email !== undefined ? { email: d.email ? d.email.toLowerCase() : null } : {}),
        ...(d.telefone !== undefined ? { telefone: d.telefone } : {}),
        ...(d.whatsapp !== undefined ? { whatsapp: d.whatsapp } : {}),
        ...(d.site !== undefined ? { site: d.site } : {}),
        ...(d.cep !== undefined ? { cep: d.cep?.replace(/\D/g, "") || null } : {}),
        ...(d.endereco !== undefined ? { endereco: d.endereco } : {}),
        ...(d.numero !== undefined ? { numero: d.numero } : {}),
        ...(d.complemento !== undefined ? { complemento: d.complemento } : {}),
        ...(d.bairro !== undefined ? { bairro: d.bairro } : {}),
        ...(d.cidade !== undefined ? { cidade: d.cidade } : {}),
        ...(d.uf !== undefined ? { uf: d.uf?.toUpperCase() || null } : {}),
        ...(d.responsavelNome !== undefined ? { responsavelNome: d.responsavelNome } : {}),
        ...(d.responsavelCpf !== undefined ? { responsavelCpf: d.responsavelCpf?.replace(/\D/g, "") || null } : {}),
        ...(d.responsavelEmail !== undefined
          ? { responsavelEmail: d.responsavelEmail ? d.responsavelEmail.toLowerCase() : null }
          : {}),
        ...(d.responsavelTelefone !== undefined ? { responsavelTelefone: d.responsavelTelefone } : {}),
        ...(d.responsavelCargo !== undefined ? { responsavelCargo: d.responsavelCargo } : {}),
        ...(d.planoCodigo !== undefined ? { planoCodigo: d.planoCodigo } : {}),
        ...(d.planoInicioEm !== undefined ? { planoInicioEm: d.planoInicioEm ? new Date(d.planoInicioEm) : null } : {}),
        ...(d.planoVencimentoEm !== undefined
          ? { planoVencimentoEm: d.planoVencimentoEm ? new Date(d.planoVencimentoEm) : null }
          : {}),
        ...(d.limiteUsuarios !== undefined ? { limiteUsuarios: d.limiteUsuarios } : {}),
        ...(d.limiteUnidades !== undefined ? { limiteUnidades: d.limiteUnidades } : {}),
        ...(d.observacoesAdmin !== undefined ? { observacoesAdmin: d.observacoesAdmin } : {}),
        situacao: novaSituacao,
        ativo: novoAtivo,
      },
    });

    if (!novoAtivo && atual.ativo) {
      await revogarSessoesClinica(id);
    }

    const operacao =
      d.acao === "ALTERAR_PLANO" || (d.planoCodigo && d.planoCodigo !== atual.planoCodigo)
        ? "PLANO_ALTERADO"
        : "CLINICA_ATUALIZADA";

    await registrarAuditoria({
      clinicaId: id,
      usuarioId: sessao.usuarioId,
      operacao,
      entidade: "Clinica",
      entidadeId: id,
      ip: ctx.ip,
      detalhes: {
        antes: {
          nome: atual.nome,
          planoCodigo: atual.planoCodigo,
          limiteUsuarios: atual.limiteUsuarios,
          situacao: atual.situacao,
        },
        depois: {
          nome: atualizada.nome,
          planoCodigo: atualizada.planoCodigo,
          limiteUsuarios: atualizada.limiteUsuarios,
          situacao: atualizada.situacao,
        },
      },
    });

    return NextResponse.json(atualizada);
  });
}
