import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const conectarSchema = z.object({
  nexofiscConectado: z.boolean(),
  nexofiscApiUrl: z.string().url().optional().or(z.literal("")),
});

export async function PATCH(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const body = await req.json();
  const parsed = conectarSchema.safeParse(body);
  if (!parsed.success) return NextResponse.json({ erro: "Dados inválidos" }, { status: 400 });

  const atualizada = await prisma.clinica.update({
    where: { id: sessao.clinicaId },
    data: {
      nexofiscConectado: parsed.data.nexofiscConectado,
      nexofiscApiUrl: parsed.data.nexofiscApiUrl || process.env.NEXOFISC_API_URL || "https://dev.nexofisc.tech",
    },
    select: { nexofiscConectado: true, nexofiscApiUrl: true },
  });

  return NextResponse.json(atualizada);
}
