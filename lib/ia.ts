import Anthropic from "@anthropic-ai/sdk";
import { z } from "zod";
import { zodOutputFormat } from "@anthropic-ai/sdk/helpers/zod";

// IA dentro de la app (Anthropic). Se activa solo si ANTHROPIC_API_KEY
// está configurada en el servidor; sin ella, la app funciona igual que
// siempre y los botones de IA no aparecen.
export const MODELO_IA = "claude-haiku-5-5";

export const iaActiva = () => !!process.env.ANTHROPIC_API_KEY && process.env.IA_DESACTIVADA !== "1";

let cliente: Anthropic | null = null;
function obtenerCliente() {
  if (!cliente) cliente = new Anthropic({ timeout: 45_000, maxRetries: 1 });
  return cliente;
}

const NotaSchema = z.object({
  ta: z.string(),
  fc: z.string(),
  temp: z.string(),
  evolucion: z.string(),
  exploracion: z.string(),
  diagnostico: z.string(),
  pronostico: z.enum(["", "Bueno", "Reservado", "Malo"]),
  tratamiento: z.string(),
  indicaciones: z.string(),
});
export type NotaIA = z.infer<typeof NotaSchema>;

const SISTEMA = `Eres asistente de un consultorio dental en México. Recibes el dictado libre de la dentista al terminar una consulta y lo acomodas en los campos de una nota de evolución (NOM-004).

Reglas:
- Usa solo lo que dice el dictado. Si un dato no se menciona, deja ese campo como cadena vacía. Nunca inventes signos vitales, diagnósticos ni tratamientos.
- Escribe en español, en tono clínico, breve y claro. Corrige errores de dictado obvios (por ejemplo, "en do doncia" es "endodoncia").
- Dientes en notación FDI (11-48).
- ta: presión arterial como "120/80"; fc: solo el número; temp: solo el número en °C.
- diagnostico: si encaja, empieza con el código CIE-10 (por ejemplo "K02.1 — Caries de la dentina, diente 36").
- pronostico: "Bueno", "Reservado", "Malo" o "" si no se dijo.
- tratamiento: lo que se hizo hoy. indicaciones: lo que se le pidió al paciente.`;

export class ErrorIA extends Error {}

// Acomoda un dictado libre en los campos de la nota de evolución.
// Solo se envía el texto dictado: sin nombre, teléfono ni datos del paciente.
export async function estructurarNotaEvolucion(dictado: string): Promise<NotaIA> {
  const respuesta = await obtenerCliente().messages.parse({
    model: MODELO_IA,
    max_tokens: 4000,
    output_config: { effort: "low", format: zodOutputFormat(NotaSchema) },
    system: SISTEMA,
    messages: [{ role: "user", content: `Dictado de la consulta:\n\n${dictado}` }],
  });
  if (respuesta.stop_reason === "refusal") throw new ErrorIA("La IA no pudo procesar este dictado. Llénalo a mano.");
  if (respuesta.stop_reason === "max_tokens" || !respuesta.parsed_output) {
    throw new ErrorIA("La IA no terminó de acomodar la nota. Intenta con un dictado más corto.");
  }
  return respuesta.parsed_output;
}
