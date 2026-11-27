import Anthropic from "@anthropic-ai/sdk";
import { NextRequest, NextResponse } from "next/server";
import { ErrorIA, estructurarNotaEvolucion, iaActiva } from "@/lib/ia";
import { limitarPublico } from "@/lib/limite-publico";
import { identidadDesdeRequest } from "@/lib/auth";

export const dynamic = "force-dynamic";

// Protegida por proxy.ts. Recibe solo el dictado y regresa los campos de la
// nota; no guarda nada: la doctora revisa y guarda desde la ficha.
export async function POST(req: NextRequest) {
  if (!iaActiva()) return NextResponse.json({ error: "La IA no está activada." }, { status: 503 });
  const identidad = await identidadDesdeRequest(req);
  const limitado = await limitarPublico(req, `ia:${identidad.usuarioId ?? "admin"}`, 60, 60, 30_000);
  if (limitado) return limitado;

  const body = await req.json().catch(() => ({}));
  const dictado = typeof body?.dictado === "string" ? body.dictado.trim() : "";
  if (dictado.length < 10) return NextResponse.json({ error: "El dictado es muy corto." }, { status: 400 });
  if (dictado.length > 8000) return NextResponse.json({ error: "El dictado es muy largo." }, { status: 400 });

  try {
    return NextResponse.json({ nota: await estructurarNotaEvolucion(dictado) });
  } catch (err) {
    if (err instanceof ErrorIA) return NextResponse.json({ error: err.message }, { status: 422 });
    if (err instanceof Anthropic.RateLimitError) {
      return NextResponse.json({ error: "La IA está ocupada. Intenta en un minuto." }, { status: 429 });
    }
    if (err instanceof Anthropic.AuthenticationError || err instanceof Anthropic.PermissionDeniedError) {
      console.error("[ia] llave inválida o sin saldo:", err.message);
      return NextResponse.json({ error: "La IA no está disponible (revisa la llave o el saldo)." }, { status: 503 });
    }
    if (err instanceof Anthropic.APIError) {
      console.error("[ia] error de la API:", err.status, err.message);
      return NextResponse.json({ error: "La IA no respondió. Intenta de nuevo." }, { status: 502 });
    }
    console.error("[ia] error:", err);
    return NextResponse.json({ error: "La IA no respondió. Intenta de nuevo." }, { status: 502 });
  }
}
