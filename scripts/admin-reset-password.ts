import "dotenv/config";
import bcrypt from "bcryptjs";
import { PrismaClient } from "@prisma/client";
import readline from "node:readline";

const prisma = new PrismaClient();

function lerSenhaOculta(prompt: string): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!process.stdin.isTTY) {
      const chunks: Buffer[] = [];
      process.stdin.on("data", (c) => chunks.push(Buffer.from(c)));
      process.stdin.on("end", () => {
        const linhas = Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
        resolve((linhas[0] ?? "").trim());
      });
      process.stdin.on("error", reject);
      return;
    }

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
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
        process.stdout.write("\nOperação cancelada.\n");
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
  console.log("=== NexoClínica — Recuperação Local de Acesso SUPER_ADMIN ===");

  const superAdmin = await prisma.usuario.findFirst({
    where: { papel: "SUPER_ADMIN" },
    select: { id: true, nome: true, email: true },
  });

  if (!superAdmin) {
    console.error("[ERRO] Nenhuma conta SUPER_ADMIN encontrada. Execute primeiro: npm run admin:bootstrap");
    process.exit(1);
  }

  console.log(`Conta localizada: ${superAdmin.nome} (${superAdmin.email})`);

  let novaSenha = "";
  if (process.stdin.isTTY) {
    novaSenha = await lerSenhaOculta("Nova senha provisória (mín. 8 caracteres): ");
    const confirmacao = await lerSenhaOculta("Confirme a nova senha provisória: ");
    if (novaSenha !== confirmacao) {
      console.error("[ERRO] As senhas não coincidem.");
      process.exit(1);
    }
  } else {
    novaSenha = await lerSenhaOculta("");
  }

  if (novaSenha.length < 8) {
    console.error("[ERRO] A senha deve ter no mínimo 8 caracteres.");
    process.exit(1);
  }

  const senhaHash = await bcrypt.hash(novaSenha, 10);

  await prisma.$transaction(async (tx) => {
    await tx.usuario.update({
      where: { id: superAdmin.id },
      data: {
        senhaHash,
        ativo: true,
        trocarSenhaObrigatorio: true,
      },
    });
    await tx.sessao.updateMany({
      where: { usuarioId: superAdmin.id, revogadaEm: null },
      data: { revogadaEm: new Date() },
    });
    await tx.auditoriaAcesso.create({
      data: {
        clinicaId: null,
        usuarioId: superAdmin.id,
        operacao: "SUPER_ADMIN_SENHA_REDEFINIDA_CLI",
        entidade: "Usuario",
        entidadeId: superAdmin.id,
        resultado: "SUCESSO",
        detalhesJson: { origem: "cli_admin_reset_password", sessoesRevogadas: true },
      },
    });
  });

  console.log("[SUCESSO] Senha provisória atualizada, sessões anteriores revogadas e troca obrigatória ativada.");
}

main()
  .catch((err) => {
    console.error("Falha na recuperação:", err instanceof Error ? err.message : "Erro interno");
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
