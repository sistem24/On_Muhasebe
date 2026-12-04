import { NextResponse } from "next/server";

/** API gövdeleri için varsayılan üst sınır (1 MB); belge üretimi ve içe aktarma kendi sınırını verir. */
export const DEFAULT_JSON_LIMIT = 1024 * 1024;

export type JsonBodyResult = { ok: true; data: unknown } | { ok: false; response: NextResponse };

/**
 * İstek gövdesini boyut sınırıyla okur. Content-Length beyanı ve gerçek uzunluk ayrı ayrı denetlenir;
 * büyük gövde 413, bozuk JSON 400 döner. Böylece sınırsız gövde bellek tüketemez.
 */
export async function readJsonBody(req: Request, maxBytes: number = DEFAULT_JSON_LIMIT): Promise<JsonBodyResult> {
  const declared = Number(req.headers.get("content-length") ?? "0");
  if (Number.isFinite(declared) && declared > maxBytes) {
    return { ok: false, response: tooLarge(maxBytes) };
  }

  let text: string;
  try {
    text = await req.text();
  } catch {
    return { ok: false, response: NextResponse.json({ error: "İstek gövdesi okunamadı." }, { status: 400 }) };
  }
  if (new TextEncoder().encode(text).byteLength > maxBytes) {
    return { ok: false, response: tooLarge(maxBytes) };
  }

  try {
    return { ok: true, data: JSON.parse(text) as unknown };
  } catch {
    return { ok: false, response: NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 }) };
  }
}

function tooLarge(maxBytes: number) {
  const mb = (maxBytes / (1024 * 1024)).toLocaleString("tr-TR", { maximumFractionDigits: 1 });
  return NextResponse.json({ error: `İstek çok büyük (en fazla ${mb} MB).` }, { status: 413 });
}
