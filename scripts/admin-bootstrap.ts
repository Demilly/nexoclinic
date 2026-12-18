import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import readline from "node:readline";

const prisma = new PrismaClient();

const OWNER_NOME = "Demilly Ferreira";
const OWNER_EMAIL = "demilly_@hotmail.com";

function lerSenhaOculta(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      // Leitura segura via stdin (sem eco e sem gravar em histórico/logs) quando usado em automação controlada
      const chunks: Buffer[] = [];
      process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
      process.stdin.on("end", () => {
        const linhas = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
        resolve((linhas[0] ?? "").trim());
      });
      process.stdin.on("error", reject);
      return;
    }

    const rl = readline.createInterface({
      input: process.stdin,
      output: process.stdout,
      terminal: true,
    });

    const stdin = process.stdin;
    stdin.setRawMode(true);
    stdin.resume();
    process.stdout.write(prompt);

    let valor = "";
    const onData = (buf: Buffer) => {
      const ch = buf.toString("utf8");
      if (ch === "\n" || ch === "\r" || ch === "\u0004") {
        stdin.setRawMode(false);
        stdin.removeListener("data", onData);
        process.stdout.write("\n");
        rl.close();
        resolve(valor);
      } else if (ch === "\u0003") {
        stdin.setRawMode(false);
        stdin.removeListener("data", onData);
        process.stdout.write("\nOperação cancelada pelo operador.\n");
        rl.close();
        process.exit(130);
      } else if (ch === "\u007f" || ch === "\b") {
        if (valor.length > 0) {
          valor = valor.slice(0, -1);
          process.stdout.write("\b \b");
        }
      } else if (ch.charCodeAt(0) >= 32) {
        valor += ch;
        process.stdout.write("*");
      }
    };

    stdin.on("data", onData);
  });
}

async function main() {
  console.log("=== NexoClínica — Bootstrap Seguro do Proprietário (SUPER_ADMIN) ===");

  const superAdminExistente = await prisma.usuario.findFirst({
    where: { papel: "SUPER_ADMIN" },
    select: { id: true, email: true, nome: true },
  });

  if (superAdminExistente) {
    console.error("\n[BLOQUEADO] Já existe uma conta SUPER_ADMIN provisionada nesta plataforma.");
    console.error(`Conta existente: ${superAdminExistente.nome} (${superAdminExistente.email})`);
    console.error(
      "Para recuperar acesso sem duplicar contas, utilize o comando controlado: npm run admin:reset-password"
    );
    process.exit(1);
  }

  const emailExistente = await prisma.usuario.findUnique({
    where: { email: OWNER_EMAIL },
    select: { id: true, papel: true, clinicaId: true },
  });

  if (emailExistente) {
    console.error(`\n[CONFLITO] O e-mail ${OWNER_EMAIL} já está cadastrado com o papel ${emailExistente.papel}.`);
    console.error("O bootstrap não altera silenciosamente o papel de contas existentes.");
    console.error("Resolva o conflito manualmente no banco após auditoria ou remova o usuário conflitante.");
    process.exit(1);
  }

  let senhaProvisoria = "";
  if (process.stdin.isTTY) {
    senhaProvisoria = await lerSenhaOculta("Informe a senha provisória (mín. 8 caracteres): ");
    const confirmacao = await lerSenhaOculta("Confirme a senha provisória: ");
    if (senhaProvisoria !== confirmacao) {
      console.error("\n[ERRO] As senhas informadas não coincidem. Nenhum usuário foi criado.");
      process.exit(1);
    }
  } else {
    senhaProvisoria = await lerSenhaOculta("");
  }

  if (senhaProvisoria.length < 8) {
    console.error("\n[ERRO] A senha provisória deve ter no mínimo 8 caracteres.");
    process.exit(1);
  }

  const senhaHash = await bcrypt.hash(senhaProvisoria, 10);

  const criado = await prisma.$transaction(async (tx) => {
    const usuario = await tx.usuario.create({
      data: {
        nome: OWNER_NOME,
        email: OWNER_EMAIL,
        senhaHash,
        papel: "SUPER_ADMIN",
        clinicaId: null,
        unidadePadraoId: null,
        profissionalId: null,
        ativo: true,
        trocarSenhaObrigatorio: true,
      },
      select: {
        id: true,
        nome: true,
        email: true,
        papel: true,
        trocarSenhaObrigatorio: true,
      },
    });

    await tx.auditoriaAcesso.create({
      data: {
        clinicaId: null,
        usuarioId: usuario.id,
        operacao: "SUPER_ADMIN_PROVISIONADO",
        entidade: "Usuario",
        entidadeId: usuario.id,
        resultado: "SUCESSO",
        detalhesJson: {
          email: usuario.email,
          papel: "SUPER_ADMIN",
          origem: "cli_admin_bootstrap",
          trocarSenhaObrigatorio: true,
        },
      },
    });

    return usuario;
  });

  console.log("\n[SUCESSO] Conta SUPER_ADMIN provisionada com segurança!");
  console.log(`- Nome: ${criado.nome}`);
  console.log(`- E-mail: ${criado.email}`);
  console.log(`- Papel: ${criado.papel}`);
  console.log(`- Troca de senha no 1º login: OBRIGATÓRIA`);
  console.log("\nPróximo passo: acesse /login, entre com a senha provisória e defina sua senha definitiva.");
}

main()
  .catch((err) => {
    console.error("Falha no bootstrap do SUPER_ADMIN:", err instanceof Error ? err.message : "Erro interno");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
