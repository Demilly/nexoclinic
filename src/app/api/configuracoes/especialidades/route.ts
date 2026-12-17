import { NextResponse } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

const patchSchema = z.object({
  especialidadePrincipal: z.string().min(2),
  especialidadesAtivas: z.array(z.string().min(2)).min(1),
});

export async function GET() {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const clinica = await prisma.clinica.findUnique({
    where: { id: sessao.clinicaId },
    select: {
      id: true,
      nome: true,
      cnpj: true,
      telefone: true,
      email: true,
      especialidadePrincipal: true,
      especialidadesAtivas: true,
    },
  });

  return NextResponse.json(clinica);
}

export async function PATCH(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });
  if (sessao.papel !== "GESTOR") {
    return NextResponse.json({ erro: "Apenas gestores podem alterar especialidades" }, { status: 403 });
  }

  const body = await req.json();
  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ erro: "Dados inválidos" }, { status: 400 });
  }

  const ativas = Array.from(new Set([...parsed.data.especialidadesAtivas, parsed.data.especialidadePrincipal]));

  const atualizada = await prisma.clinica.update({
    where: { id: sessao.clinicaId },
    data: {
      especialidadePrincipal: parsed.data.especialidadePrincipal,
      especialidadesAtivas: ativas,
    },
    select: {
      id: true,
      especialidadePrincipal: true,
      especialidadesAtivas: true,
    },
  });

  return NextResponse.json(atualizada);
}
