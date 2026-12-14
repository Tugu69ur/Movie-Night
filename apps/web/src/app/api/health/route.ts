import { NextResponse } from "next/server";
import { getServerApi } from "@/lib/api";

export const dynamic = "force-dynamic";

/** A deployment probe that checks both the web process and its public database connection. */
export async function GET(): Promise<NextResponse> {
  try {
    const api = await getServerApi();
    const { error } = await api.supabase.from("categories").select("id", { head: true }).limit(1);
    if (error !== null) throw error;
    return NextResponse.json({ status: "ok" }, { headers: { "Cache-Control": "no-store" } });
  } catch {
    return NextResponse.json(
      { status: "unhealthy" },
      { status: 503, headers: { "Cache-Control": "no-store" } },
    );
  }
}
