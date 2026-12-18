import type { PapelUsuario } from "@prisma/client";
import { obterSessao, type SessaoBase, type SessaoUsuario } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

export class ApiError extends Error {
  readonly status: number;
  readonly codigo: string;

  constructor(status: number, mensagem: string, codigo = "ERRO_REQUISICAO") {
    super(mensagem);
    this.status = status;
    this.codigo = codigo;
  }
}

export type Permissao =
  | "pacientes:ler"
  | "pacientes:escrever"
  | "profissionais:ler"
  | "profissionais:escrever"
  | "agenda:ler"
  | "agenda:escrever"
  | "atendimentos:operar"
  | "prontuarios:ler"
  | "prontuarios:escrever"
  | "pacotes:ler"
  | "pacotes:escrever"
  | "financeiro:ler"
  | "financeiro:escrever"
  | "produtos:ler"
  | "produtos:escrever"
  | "fiscal:ler"
  | "fiscal:escrever"
  | "fiscal:credenciais"
  | "relatorios:operacional"
  | "relatorios:financeiro"
  | "configuracoes:ler"
  | "configuracoes:escrever"
  | "usuarios:gerenciar"
  | "chamadas:ler"
  | "chamadas:operar"
  | "chamadas:configurar";

const MATRIZ_RBAC: Record<PapelUsuario, ReadonlySet<Permissao>> = {
  SUPER_ADMIN: new Set<Permissao>([]),
  GESTOR: new Set<Permissao>([
    "pacientes:ler",
    "pacientes:escrever",
    "profissionais:ler",
    "profissionais:escrever",
    "agenda:ler",
    "agenda:escrever",
    "atendimentos:operar",
    "prontuarios:ler",
    "prontuarios:escrever",
    "pacotes:ler",
    "pacotes:escrever",
    "financeiro:ler",
    "financeiro:escrever",
    "produtos:ler",
    "produtos:escrever",
    "fiscal:ler",
    "fiscal:escrever",
    "fiscal:credenciais",
    "relatorios:operacional",
    "relatorios:financeiro",
    "configuracoes:ler",
    "configuracoes:escrever",
    "usuarios:gerenciar",
    "chamadas:ler",
    "chamadas:operar",
    "chamadas:configurar",
  ]),
  PROFISSIONAL: new Set<Permissao>([
    "pacientes:ler",
    "profissionais:ler",
    "agenda:ler",
    "atendimentos:operar",
    "prontuarios:ler",
    "prontuarios:escrever",
    "pacotes:ler",
    "produtos:ler",
    "relatorios:operacional",
    "chamadas:ler",
    "chamadas:operar",
  ]),
  RECEPCAO: new Set<Permissao>([
    "pacientes:ler",
    "pacientes:escrever",
    "profissionais:ler",
    "agenda:ler",
    "agenda:escrever",
    "atendimentos:operar",
    "pacotes:ler",
    "pacotes:escrever",
    "produtos:ler",
    "produtos:escrever",
    "relatorios:operacional",
    "chamadas:ler",
    "chamadas:operar",
  ]),
  FINANCEIRO: new Set<Permissao>([
    "pacientes:ler",
    "profissionais:ler",
    "pacotes:ler",
    "pacotes:escrever",
    "financeiro:ler",
    "financeiro:escrever",
    "produtos:ler",
    "produtos:escrever",
    "fiscal:ler",
    "fiscal:escrever",
    "relatorios:operacional",
    "relatorios:financeiro",
  ]),
};

export function temPermissao(papel: PapelUsuario, permissao: Permissao): boolean {
  return MATRIZ_RBAC[papel]?.has(permissao) ?? false;
}

export async function exigirSessao(): Promise<SessaoUsuario> {
  const sessao = await obterSessao();
  if (!sessao) {
    throw new ApiError(401, "Sessão inválida ou expirada. Faça login novamente.", "NAO_AUTENTICADO");
  }
  if (sessao.trocarSenhaObrigatorio) {
    throw new ApiError(403, "É obrigatório alterar a senha provisória antes de continuar.", "TROCA_SENHA_OBRIGATORIA");
  }
  if (sessao.papel === "SUPER_ADMIN" || !sessao.clinicaId) {
    throw new ApiError(403, "Operação exclusiva para usuários vinculados a uma clínica.", "ACESSO_NEGADO");
  }
  if (!sessao.clinicaAtiva) {
    throw new ApiError(403, "Esta clínica está suspensa. Entre em contato com o suporte da plataforma.", "CLINICA_SUSPENSA");
  }
  return sessao as SessaoUsuario;
}

export async function exigirSuperAdmin(): Promise<SessaoBase> {
  const sessao = await obterSessao();
  if (!sessao) {
    throw new ApiError(401, "Sessão inválida ou expirada. Faça login novamente.", "NAO_AUTENTICADO");
  }
  if (sessao.trocarSenhaObrigatorio) {
    throw new ApiError(403, "É obrigatório alterar a senha provisória antes de continuar.", "TROCA_SENHA_OBRIGATORIA");
  }
  if (sessao.papel !== "SUPER_ADMIN") {
    throw new ApiError(403, "Acesso restrito ao SUPER_ADMIN da plataforma.", "ACESSO_NEGADO");
  }
  return sessao;
}

export async function exigirSessaoParaTrocaSenha(): Promise<SessaoBase> {
  const sessao = await obterSessao();
  if (!sessao) {
    throw new ApiError(401, "Sessão inválida ou expirada. Faça login novamente.", "NAO_AUTENTICADO");
  }
  return sessao;
}

export async function exigirPapeis(papeis: PapelUsuario[]): Promise<SessaoUsuario> {
  const sessao = await exigirSessao();
  if (!papeis.includes(sessao.papel)) {
    throw new ApiError(403, "Você não tem permissão para executar esta operação.", "ACESSO_NEGADO");
  }
  return sessao;
}

export async function exigirPermissao(permissao: Permissao): Promise<SessaoUsuario> {
  const sessao = await exigirSessao();
  if (!temPermissao(sessao.papel, permissao)) {
    throw new ApiError(403, "Você não tem permissão para executar esta operação.", "ACESSO_NEGADO");
  }
  return sessao;
}

export async function resolverUnidadeClinica(sessao: SessaoUsuario, unidadeIdSolicitada?: string | null): Promise<string> {
  if (unidadeIdSolicitada) {
    const u = await prisma.unidade.findFirst({
      where: { id: unidadeIdSolicitada, clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true },
    });
    if (!u) throw new ApiError(404, "Unidade não encontrada.", "RECURSO_NAO_ENCONTRADO");
    return u.id;
  }

  if (sessao.unidadeId) {
    const u = await prisma.unidade.findFirst({
      where: { id: sessao.unidadeId, clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true },
    });
    if (u) return u.id;
  }

  const primeira = await prisma.unidade.findFirst({
    where: { clinicaId: sessao.clinicaId, ativo: true },
    select: { id: true },
    orderBy: { criadoEm: "asc" },
  });
  if (!primeira) throw new ApiError(400, "Nenhuma unidade ativa encontrada para a clínica.", "UNIDADE_AUSENTE");
  return primeira.id;
}

export async function validarPertenceClinica(
  clinicaId: string,
  refs: {
    pacienteId?: string | null;
    profissionalId?: string | null;
    salaId?: string | null;
    pacoteId?: string | null;
    agendamentoId?: string | null;
    produtoId?: string | null;
    unidadeId?: string | null;
  }
): Promise<void> {
  if (refs.unidadeId) {
    const ok = await prisma.unidade.findFirst({
      where: { id: refs.unidadeId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Unidade não encontrada.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.pacienteId) {
    const ok = await prisma.paciente.findFirst({
      where: { id: refs.pacienteId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Paciente não encontrado.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.profissionalId) {
    const ok = await prisma.profissional.findFirst({
      where: { id: refs.profissionalId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Profissional não encontrado.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.salaId) {
    const ok = await prisma.sala.findFirst({
      where: { id: refs.salaId, unidade: { clinicaId } },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Sala não encontrada.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.pacoteId) {
    const ok = await prisma.pacote.findFirst({
      where: { id: refs.pacoteId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Pacote não encontrado.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.agendamentoId) {
    const ok = await prisma.agendamento.findFirst({
      where: { id: refs.agendamentoId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Agendamento não encontrado.", "RECURSO_NAO_ENCONTRADO");
  }

  if (refs.produtoId) {
    const ok = await prisma.produto.findFirst({
      where: { id: refs.produtoId, clinicaId },
      select: { id: true },
    });
    if (!ok) throw new ApiError(404, "Produto não encontrado.", "RECURSO_NAO_ENCONTRADO");
  }
}

export function formatarPapel(papel: string): string {
  switch (papel) {
    case "SUPER_ADMIN":
      return "Super Admin";
    case "GESTOR":
      return "Gestor(a)";
    case "PROFISSIONAL":
      return "Profissional";
    case "RECEPCAO":
      return "Recepção";
    case "FINANCEIRO":
      return "Financeiro";
    default:
      return papel;
  }
}
