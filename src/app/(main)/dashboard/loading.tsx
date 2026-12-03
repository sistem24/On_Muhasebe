import { Skeleton } from "@/components/ui/skeleton";

/** Dashboard sayfaları yüklenirken PageHeader + KPI kartı + içerik iskeleti. */
export default function DashboardLoading() {
  return (
    <div className="flex flex-col gap-[var(--page-gap)]" aria-busy="true" aria-live="polite">
      <span className="sr-only">Yükleniyor…</span>
      <div className="flex flex-col gap-2">
        <Skeleton className="h-9 w-64" />
        <Skeleton className="h-4 w-96 max-w-full" />
      </div>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {["k1", "k2", "k3", "k4"].map((key) => (
          <Skeleton key={key} className="h-28 rounded-xl" />
        ))}
      </div>
      <Skeleton className="h-80 rounded-xl" />
    </div>
  );
}
