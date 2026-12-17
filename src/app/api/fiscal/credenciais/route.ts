import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { ApiError, exigirPermissao } from "@/lib/autorizacao";
import { cifrarSegredo, mascararChave } from "@/lib/cripto";
import { registrarAuditoria } from "@/lib/auditoria";

const salvarSchema = z.object({
  ambiente: z.enum(["HOMOLOGACAO", "PRODUCAO"]),
  apiUrl: z.string().url("URL da API NexoFisc inválida"),
  apiKey: z.string().trim().min(12, "Chave de API inválida").max(256),
  webhookSecret: z.string().trim().min(16, "Segredo de webhook deve ter ao menos 16 caracteres").max(256).optional().or(z.literal("")),
  confirmarProducao: z.boolean().optional(),
  ativo: z.boolean().default(true),
});

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirPermissao("fiscal:ler");
    const credenciais = await prisma.credencialFiscal.findMany({
      where: { clinicaId: sessao.clinicaId },
      select: {
        id: true,
        ambiente: true,
        apiUrl: true,
        apiKeyMascara: true,
        ativo: true,
        atualizadoEm: true,
      },
      orderBy: { ambiente: "asc" },
    });
    return NextResponse.json(credenciais);
  });
}

export async function PUT(req: Request) {
  return comSegurancaApi(req, async (ctx) => {
    const sessao = await exigirPermissao("fiscal:credenciais");
    const body = await req.json();
    const parsed = salvarSchema.safeParse(body);
    if (!parsed.success) {
      throw new ApiError(400, parsed.error.issues[0]?.message ?? "Dados inválidos", "VALIDACAO");
    }

    if (parsed.data.ambiente === "PRODUCAO" && !parsed.data.confirmarProducao) {
      throw new ApiError(
        400,
        "Ativação de PRODUCAO exige confirmação explícita (confirmarProducao: true).",
        "CONFIRMACAO_PRODUCAO_OBRIGATORIA"
      );
    }

    const apiKeyCifrada = cifrarSegredo(parsed.data.apiKey);
    const apiKeyMascara = mascararChave(parsed.data.apiKey);
    const webhookSecretCifrado = parsed.data.webhookSecret
      ? cifrarSegredo(parsed.data.webhookSecret)
      : undefined;

    const salva = await prisma.credencialFiscal.upsert({
      where: {
        clinicaId_ambiente: {
          clinicaId: sessao.clinicaId,
          ambiente: parsed.data.ambiente,
        },
      },
      create: {
        clinicaId: sessao.clinicaId,
        ambiente: parsed.data.ambiente,
        apiUrl: parsed.data.apiUrl.replace(/\/$/, ""),
        apiKeyCifrada,
        apiKeyMascara,
        webhookSecretCifrado: webhookSecretCifrado ?? null,
        ativo: parsed.data.ativo,
        atualizadoPorId: sessao.usuarioId,
      },
      update: {
        apiUrl: parsed.data.apiUrl.replace(/\/$/, ""),
        apiKeyCifrada,
        apiKeyMascara,
        ...(webhookSecretCifrado !== undefined ? { webhookSecretCifrado } : {}),
        ativo: parsed.data.ativo,
        atualizadoPorId: sessao.usuarioId,
      },
      select: {
        id: true,
        ambiente: true,
        apiUrl: true,
        apiKeyMascara: true,
        ativo: true,
        atualizadoEm: true,
      },
    });

    await prisma.clinica.update({
      where: { id: sessao.clinicaId },
      data: { nexofiscConectado: parsed.data.ativo, nexofiscApiUrl: salva.apiUrl },
    });

    await registrarAuditoria({
      clinicaId: sessao.clinicaId,
      unidadeId: sessao.unidadeId,
      usuarioId: sessao.usuarioId,
      operacao: "FISCAL_CREDENCIAL_SALVAR",
      entidade: "CredencialFiscal",
      entidadeId: salva.id,
      ip: ctx.ip,
      detalhes: { ambiente: salva.ambiente, ativo: salva.ativo },
    });

    return NextResponse.json(salva);
  });
}
