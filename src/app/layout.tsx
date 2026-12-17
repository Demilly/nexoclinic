import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "NexoClínica — Gestão inteligente de clínicas",
  description: "Agenda, prontuário, pacotes de sessões, financeiro e fiscal num só lugar.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body className="antialiased">{children}</body>
    </html>
  );
}
