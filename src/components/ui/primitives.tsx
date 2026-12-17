"use client";

import { useEffect, type ReactNode } from "react";
import { AlertCircle, CheckCircle2, X } from "lucide-react";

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
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${TONE_CLASSES[tone]}`}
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
      <p className="mt-1.5 text-2xl font-semibold tracking-tight tabular-nums text-[#11231E]">{valor}</p>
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
      <div className="min-w-0">
        <h1 className="text-xl font-semibold tracking-tight text-[#11231E] sm:text-2xl">{titulo}</h1>
        {subtitulo && <p className="mt-0.5 text-sm text-[#5C706A]">{subtitulo}</p>}
      </div>
      {acao && <div className="shrink-0">{acao}</div>}
    </div>
  );
}

export function FeedbackBanner({
  feedback,
  onFechar,
}: {
  feedback: { tipo: "sucesso" | "erro"; texto: string } | null;
  onFechar?: () => void;
}) {
  if (!feedback) return null;
  const isErro = feedback.tipo === "erro";
  return (
    <div
      role="alert"
      className={`mb-4 flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm ${
        isErro
          ? "border-[#F7C7C7] bg-[#FEECEC] text-[#A61C1C]"
          : "border-[#BCEAD5] bg-[#E6F6EF] text-[#0B5E46]"
      }`}
    >
      <div className="flex items-center gap-2">
        {isErro ? <AlertCircle className="h-4 w-4 shrink-0" /> : <CheckCircle2 className="h-4 w-4 shrink-0" />}
        <span>{feedback.texto}</span>
      </div>
      {onFechar && (
        <button type="button" onClick={onFechar} aria-label="Fechar aviso" className="opacity-70 hover:opacity-100">
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function ModalDialog({
  aberto,
  titulo,
  onFechar,
  children,
}: {
  aberto: boolean;
  titulo: string;
  onFechar: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!aberto) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") onFechar();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aberto, onFechar]);

  if (!aberto) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={titulo}
      onClick={(e) => {
        if (e.target === e.currentTarget) onFechar();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-[1px]"
    >
      <div className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-lg font-semibold text-[#11231E]">{titulo}</h3>
          <button
            type="button"
            onClick={onFechar}
            aria-label="Fechar modal"
            className="rounded-lg p-1 text-[#5C706A] hover:bg-[#F1F4F3]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function EmptyState({ titulo, descricao }: { titulo: string; descricao?: string }) {
  return (
    <div className="rounded-xl border border-dashed border-[#CFD9D5] bg-white px-6 py-10 text-center">
      <p className="text-sm font-medium text-[#11231E]">{titulo}</p>
      {descricao && <p className="mt-1 text-xs text-[#5C706A]">{descricao}</p>}
    </div>
  );
}
