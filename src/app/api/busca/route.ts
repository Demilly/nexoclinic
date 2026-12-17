import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { comSegurancaApi } from "@/lib/api-handler";
import { exigirSessao, temPermissao } from "@/lib/autorizacao";

export async function GET(req: Request) {
  return comSegurancaApi(req, async () => {
    const sessao = await exigirSessao();
    const { searchParams } = new URL(req.url);
    const q = searchParams.get("q")?.trim() ?? "";
    if (q.length < 2) {
      return NextResponse.json({ resultados: [] });
    }

    const clinicaId = sessao.clinicaId;
    const resultados: { tipo: string; titulo: string; subtitulo: string; href: string }[] = [];

    if (temPermissao(sessao.papel, "pacientes:ler")) {
      const pacientes = await prisma.paciente.findMany({
        where: {
          clinicaId,
          ...(sessao.papel === "PROFISSIONAL" && sessao.profissionalId
            ? { profissionalPrincipalId: sessao.profissionalId }
            : {}),
          OR: [
            { nome: { contains: q, mode: "insensitive" } },
            { cpf: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 4,
        select: { id: true, nome: true, cpf: true, tratamentoResumo: true },
      });
      for (const p of pacientes) {
        resultados.push({
          tipo: "Paciente",
          titulo: p.nome,
          subtitulo: p.cpf || p.tratamentoResumo || "Paciente cadastrado",
          href: "/pacientes",
        });
      }
    }

    if (temPermissao(sessao.papel, "profissionais:ler")) {
      const profs = await prisma.profissional.findMany({
        where: { clinicaId, nome: { contains: q, mode: "insensitive" } },
        take: 3,
        select: { id: true, nome: true, especialidade: true },
      });
      for (const pr of profs) {
        resultados.push({
          tipo: "Profissional",
          titulo: pr.nome,
          subtitulo: pr.especialidade,
          href: "/profissionais",
        });
      }
    }

    if (temPermissao(sessao.papel, "agenda:ler")) {
      const ags = await prisma.agendamento.findMany({
        where: {
          clinicaId,
          ...(sessao.papel === "PROFISSIONAL" && sessao.profissionalId
            ? { profissionalId: sessao.profissionalId }
            : {}),
          OR: [
            { servicoNome: { contains: q, mode: "insensitive" } },
            { paciente: { nome: { contains: q, mode: "insensitive" } } },
          ],
        },
        include: { paciente: { select: { nome: true } } },
        take: 3,
        orderBy: { dataHoraInicio: "desc" },
      });
      for (const a of ags) {
        resultados.push({
          tipo: "Agenda",
          titulo: `${a.paciente.nome} · ${a.servicoNome}`,
          subtitulo: new Date(a.dataHoraInicio).toLocaleString("pt-BR"),
          href: "/agenda",
        });
      }
    }

    if (temPermissao(sessao.papel, "fiscal:ler")) {
      const docs = await prisma.documentoFiscal.findMany({
        where: {
          clinicaId,
          OR: [
            { numero: { contains: q, mode: "insensitive" } },
            { tomadorNome: { contains: q, mode: "insensitive" } },
          ],
        },
        take: 3,
        select: { numero: true, tomadorNome: true, status: true },
      });
      for (const d of docs) {
        resultados.push({
          tipo: "Fiscal",
          titulo: `${d.numero} · ${d.tomadorNome}`,
          subtitulo: d.status,
          href: "/fiscal",
        });
      }
    }

    return NextResponse.json({ resultados });
  });
}
