import { NextResponse } from "next/server";
import { encerrarSessaoCookie } from "@/lib/auth";

export async function POST() {
  await encerrarSessaoCookie();
  return NextResponse.json({ ok: true });
}
