import { NextResponse } from "next/server";
import { iaActiva } from "@/lib/ia";

export const dynamic = "force-dynamic";

export async function GET() {
  return NextResponse.json({ activa: iaActiva() });
}
