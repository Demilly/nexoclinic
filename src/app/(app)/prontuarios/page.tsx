import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { ProntuariosClient } from "@/components/prontuarios/ProntuariosClient";

export default async function ProntuariosPage() {
  const sessao = await obterSessaoObrigatoria();

  const [pacientes, profissionais, registros] = await Promise.all([
    prisma.paciente.findMany({
      where: { clinicaId: sessao.clinicaId },
      select: { id: true, nome: true, tratamentoResumo: true },
      orderBy: { nome: "asc" },
    }),
    prisma.profissional.findMany({
      where: { clinicaId: sessao.clinicaId, ativo: true },
      select: { id: true, nome: true, especialidade: true, registroConselho: true },
      orderBy: { nome: "asc" },
    }),
    prisma.prontuarioRegistro.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true, registroConselho: true } },
      },
      orderBy: { criadoEm: "desc" },
    }),
  ]);

  const serializados = registros.map((r) => ({
    ...r,
    criadoEm: r.criadoEm.toISOString(),
    assinadoEm: r.assinadoEm?.toISOString() ?? null,
  }));

  return (
    <ProntuariosClient
      pacientes={pacientes}
      profissionais={profissionais}
      registrosIniciais={serializados}
    />
  );
}
