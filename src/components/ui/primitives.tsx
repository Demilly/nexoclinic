import type { ReactNode } from "react";

export type BadgeTone = "green" | "blue" | "purple" | "orange" | "red" | "gray";

const TONE_CLASSES: Record<BadgeTone, string> = {
  green: "bg-[#E6F6EF] text-[#0F7659]",
  blue: "bg-[#E8F1FD] text-[#1D5FD1]",
  purple: "bg-[#F1EAFF] text-[#6D3BD1]",
  orange: "bg-[#FFF1E6] text-[#C2590A]",
  red: "bg-[#FEECEC] text-[#C62828]",
  gray: "bg-[#F1F4F3] text-[#52635D]",
};

export function StatusBadge({ label, tone = "gray" }: { label: string; tone?: BadgeTone }) {
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium ${TONE_CLASSES[tone]}`}
    >
      {label}
    </span>
  );
}

export function KpiCard({
  titulo,
  valor,
  subtitulo,
  destaque = "muted",
}: {
  titulo: string;
  valor: string | number;
  subtitulo?: string;
  destaque?: "green" | "orange" | "muted";
}) {
  const subClass =
    destaque === "green"
      ? "text-[#0F7659]"
      : destaque === "orange"
        ? "text-[#C2590A]"
        : "text-[#5C706A]";

  return (
    <div className="rounded-xl border border-[#E5EAE8] bg-white p-4">
      <p className="text-xs font-medium text-[#5C706A]">{titulo}</p>
      <p className="mt-1.5 text-2xl font-semibold tracking-tight text-[#11231E]">{valor}</p>
      {subtitulo && <p className={`mt-1 text-xs ${subClass}`}>{subtitulo}</p>}
    </div>
  );
}

export function PageHeader({
  titulo,
  subtitulo,
  acao,
}: {
  titulo: string;
  subtitulo?: string;
  acao?: ReactNode;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-[#11231E]">{titulo}</h1>
        {subtitulo && <p className="mt-0.5 text-sm text-[#5C706A]">{subtitulo}</p>}
      </div>
      {acao && <div>{acao}</div>}
    </div>
  );
}
