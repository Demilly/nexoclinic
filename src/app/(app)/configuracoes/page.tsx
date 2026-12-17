import { prisma } from "@/lib/prisma";
import { obterSessaoObrigatoria } from "@/lib/auth";
import { PageHeader } from "@/components/ui/primitives";
import { EspecialidadesClient } from "@/components/configuracoes/EspecialidadesClient";

export default async function ConfiguracoesPage() {
  const sessao = await obterSessaoObrigatoria();

  const clinica = await prisma.clinica.findUnique({
    where: { id: sessao.clinicaId },
    select: {
      nome: true,
      especialidadePrincipal: true,
      especialidadesAtivas: true,
    },
  });

  const ativas = Array.isArray(clinica?.especialidadesAtivas)
    ? (clinica.especialidadesAtivas as string[])
    : ["Fisioterapia"];

  return (
    <div>
      <PageHeader
        titulo="Configurações"
        subtitulo="Clínica, unidades, equipe, permissões, especialidades e preferências"
      />
      <EspecialidadesClient
        principalInicial={clinica?.especialidadePrincipal ?? "Fisioterapia"}
        ativasInicial={ativas}
      />
    </div>
  );
}
