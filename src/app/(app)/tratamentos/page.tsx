import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { TratamentosClient } from "@/components/tratamentos/TratamentosClient";

export default async function TratamentosPage() {
  const sessao = await obterSessaoObrigatoria();

  const [pacotes, pacientes, profissionais] = await Promise.all([
    prisma.pacote.findMany({
      where: { clinicaId: sessao.clinicaId },
      include: {
        paciente: { select: { id: true, nome: true } },
        profissional: { select: { id: true, nome: true } },
      },
      orderBy: { criadoEm: "desc" },
    }),
    prisma.paciente.findMany({ where: { clinicaId: sessao.clinicaId }, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
    prisma.profissional.findMany({ where: { clinicaId: sessao.clinicaId, ativo: true }, select: { id: true, nome: true }, orderBy: { nome: "asc" } }),
  ]);

  const serializados = pacotes.map((p) => ({ ...p, validade: p.validade.toISOString() }));
  return <TratamentosClient iniciais={serializados} pacientes={pacientes} profissionais={profissionais} />;
}
