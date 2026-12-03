import { cn } from "cn";

type MoneyTone = "default" | "positive" | "negative" | "auto";

/** Tutarın tipografi rolü: tablo hücresi, gövde metni, KPI kartı ya da sunum/özet vurgusu. */
type MoneySize = "table" | "body" | "kpi" | "hero";

const SIZE_CLASS: Record<MoneySize, string> = {
  table: "text-table font-mono font-medium",
  body: "text-body font-mono font-medium",
  kpi: "text-kpi",
  hero: "text-page-title font-medium",
};

interface MoneyTextProps {
  amount: number;
  currency?: string;
  tone?: MoneyTone;
  size?: MoneySize;
  /** Yalnız yerleşim için (hizalama, kesme). Boyut/ağırlık `size` ile seçilir. */
  className?: string;
}

function resolveTone(amount: number, tone: MoneyTone): Exclude<MoneyTone, "auto"> {
  if (tone !== "auto") return tone;
  if (amount > 0) return "positive";
  if (amount < 0) return "negative";
  return "default";
}

/**
 * Finansal tutarlar için hizalı (tabular-nums) ve semantik renkli formatlayıcı.
 */
export function MoneyText({ amount, currency = "TRY", tone = "default", size = "table", className }: MoneyTextProps) {
  // -0 ve yuvarlamada sıfıra inen küçük negatifler "-₺0,00" görünmesin.
  const value = Math.abs(amount) < 0.005 ? 0 : amount;
  const formatted = new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value);

  const resolvedTone = value === 0 ? "default" : resolveTone(value, tone);

  return (
    <span
      className={cn(
        "whitespace-nowrap tabular-nums",
        SIZE_CLASS[size],
        resolvedTone === "positive" && "text-success",
        resolvedTone === "negative" && "text-destructive",
        resolvedTone === "default" && "text-foreground",
        className,
      )}
    >
      {formatted}
    </span>
  );
}
