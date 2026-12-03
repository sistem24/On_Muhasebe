import { MoneyText } from "@/components/shared/money-text";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

import type { AgingView } from "./crm-workspace";

const BUCKETS: { key: keyof AgingView; label: string }[] = [
  { key: "notDue", label: "Vadesi gelmemiş" },
  { key: "days1to30", label: "1–30 gün" },
  { key: "days31to60", label: "31–60 gün" },
  { key: "days61to90", label: "61–90 gün" },
  { key: "over90", label: "90+ gün" },
];

/** Açık satış faturalarının vade yaşlandırması (carinin dövizinde). */
export function AgingCard({ aging, currency }: { aging: AgingView; currency: string }) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Vade Yaşlandırma</CardTitle>
        <CardDescription>
          Açık satış faturaları, vadesine göre. Gecikmiş toplam:{" "}
          <MoneyText amount={aging.overdue} currency={currency} tone={aging.overdue > 0 ? "negative" : "default"} />
        </CardDescription>
      </CardHeader>
      <CardContent>
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {BUCKETS.map((bucket) => (
            <div key={bucket.key} className="bg-muted/40 rounded-lg border p-3">
              <Typography as="dt" variant="caption">
                {bucket.label}
              </Typography>
              <dd className="mt-1">
                <MoneyText
                  amount={aging[bucket.key]}
                  currency={currency}
                  size="body"
                  tone={bucket.key !== "notDue" && aging[bucket.key] > 0 ? "negative" : "default"}
                />
              </dd>
            </div>
          ))}
        </dl>
      </CardContent>
    </Card>
  );
}
