import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { criarSessaoCookie } from "@/lib/auth";

const loginSchema = z.object({
  email: z.string().email("Informe um e-mail válido"),
  senha: z.string().min(6, "A senha deve ter ao menos 6 caracteres"),
  manterConectado: z.boolean().optional(),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { erro: parsed.error.issues[0]?.message ?? "Dados inválidos" },
        { status: 400 }
      );
    }

    const email = parsed.data.email.trim().toLowerCase();
    const usuario = await prisma.usuario.findUnique({ where: { email } });

    if (!usuario || !usuario.ativo) {
      return NextResponse.json({ erro: "E-mail ou senha inválidos" }, { status: 401 });
    }

    const valida = await bcrypt.compare(parsed.data.senha, usuario.senhaHash);
    if (!valida) {
      return NextResponse.json({ erro: "E-mail ou senha inválidos" }, { status: 401 });
    }

    await criarSessaoCookie(
      {
        usuarioId: usuario.id,
        clinicaId: usuario.clinicaId,
        unidadeId: usuario.unidadePadraoId,
        nome: usuario.nome,
        email: usuario.email,
        papel: usuario.papel,
      },
      Boolean(parsed.data.manterConectado)
    );

    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json({ erro: "Falha ao autenticar" }, { status: 500 });
  }
}
