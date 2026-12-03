export interface ParsedTcmbRate {
  currencyCode: string;
  buyingRate: number;
  sellingRate: number;
}

const TARGET_CURRENCIES = ["USD", "EUR", "GBP"] as const;

export async function fetchTcmbTodayRates(): Promise<ParsedTcmbRate[]> {
  const response = await fetch("https://www.tcmb.gov.tr/kurlar/today.xml", {
    next: { revalidate: 0 },
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) {
    throw new Error(`TCMB servisi yanıt vermedi (${response.status})`);
  }

  const xml = await response.text();
  const parsed: ParsedTcmbRate[] = [];

  for (const code of TARGET_CURRENCIES) {
    const blockRegex = new RegExp(`<Currency[^>]*Kod="${code}"[^>]*>([\\s\\S]*?)</Currency>`, "i");
    const blockMatch = xml.match(blockRegex);
    if (!blockMatch) continue;

    const block = blockMatch[1];
    const buyingMatch = block.match(/<ForexBuying>([\d.]+)<\/ForexBuying>/i);
    const sellingMatch = block.match(/<ForexSelling>([\d.]+)<\/ForexSelling>/i);

    const buyingRate = buyingMatch ? Number(buyingMatch[1]) : Number.NaN;
    const sellingRate = sellingMatch ? Number(sellingMatch[1]) : Number.NaN;

    if (Number.isFinite(buyingRate) && Number.isFinite(sellingRate) && buyingRate > 0) {
      parsed.push({
        currencyCode: code,
        buyingRate,
        sellingRate,
      });
    }
  }

  if (parsed.length === 0) {
    throw new Error("TCMB XML çıktısından kur bilgisi okunamadı.");
  }

  return parsed;
}
