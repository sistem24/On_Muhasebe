import { NextResponse } from "next/server";

import { prismaUnscoped } from "@/lib/prisma";

export const dynamic = "force-dynamic";

/**
 * Sağlık ucu: yayın betiği (ops/vps/yayin.sh) ve izleme bunu çağırır. Veri döndürmez; yalnız uygulamanın ve
 * veritabanı bağlantısının ayakta olduğunu söyler. Nginx'te parolasız açıktır.
 */
export async function GET() {
  let db: "ok" | "hata" = "hata";
  try {
    await prismaUnscoped.$queryRaw`SELECT 1`;
    db = "ok";
  } catch {
    db = "hata";
  }
  return NextResponse.json(
    { status: db === "ok" ? "ok" : "hata", db },
    { status: db === "ok" ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
