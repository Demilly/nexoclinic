import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { obterSessao } from "@/lib/auth";

export async function GET(req: Request) {
  const sessao = await obterSessao();
  if (!sessao) return NextResponse.json({ erro: "Não autenticado" }, { status: 401 });

  const { searchParams } = new URL(req.url);
  const tipo = searchParams.get("tipo") ?? "faturamento";
  const clinicaId = sessao.clinicaId;

  let linhas: string[] = [];

  if (tipo === "pacientes") {
    const dados = await prisma.paciente.findMany({ where: { clinicaId }, orderBy: { nome: "asc" } });
    linhas = [
      "Nome;CPF;Telefone;Tratamento;Situacao",
      ...dados.map((p) => `${p.nome};${p.cpf ?? ""};${p.telefone ?? ""};${p.tratamentoResumo ?? ""};${p.situacao}`),
    ];
  } else if (tipo === "estoque") {
    const dados = await prisma.produto.findMany({ where: { clinicaId, ativo: true }, orderBy: { nome: "asc" } });
    linhas = [
      "Produto;Categoria;Estoque;Minimo;Custo(R$);Preco(R$)",
      ...dados.map(
        (p) =>
          `${p.nome};${p.categoria};${p.estoqueAtual};${p.estoqueMinimo};${(p.custoCentavos / 100).toFixed(2)};${(p.precoVendaCentavos / 100).toFixed(2)}`
      ),
    ];
  } else {
    const dados = await prisma.lancamentoFinanceiro.findMany({
      where: { clinicaId },
      orderBy: { dataVencimento: "desc" },
    });
    linhas = [
      "Data;Descricao;Categoria;Forma;Tipo;Status;Valor(R$)",
      ...dados.map(
        (l) =>
          `${l.dataVencimento.toISOString().slice(0, 10)};${l.descricao};${l.categoria};${l.formaPagamento};${l.tipo};${l.status};${(l.valorCentavos / 100).toFixed(2)}`
      ),
    ];
  }

  return new NextResponse(linhas.join("\n"), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nexoclinica-${tipo}.csv"`,
    },
  });
}
