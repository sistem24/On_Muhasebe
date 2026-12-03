import { cn } from "cn";

type MoneyTone = "default" | "positive" | "negative" | "auto";

interface MoneyTextProps {
  amount: number;
  currency?: string;
  tone?: MoneyTone;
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
export function MoneyText({ amount, currency = "TRY", tone = "default", className }: MoneyTextProps) {
  const formatted = new Intl.NumberFormat("tr-TR", {
    style: "currency",
    currency,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount);

  const resolvedTone = resolveTone(amount, tone);

  return (
    <span
      className={cn(
        "font-mono font-medium whitespace-nowrap text-[length:var(--fs-table)] tabular-nums",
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
