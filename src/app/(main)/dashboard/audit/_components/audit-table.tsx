import { History } from "lucide-react";

import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import {
  Pagination,
  PaginationContent,
  PaginationItem,
  PaginationNext,
  PaginationPrevious,
} from "@/components/ui/pagination";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { type AuditFilters, auditHref, moduleLabel } from "./audit-data";

export interface AuditRow {
  id: string;
  createdAt: string;
  actorName: string;
  module: string;
  action: "CREATE" | "UPDATE" | "DELETE";
  summary: string;
}

const ACTION_META: Record<AuditRow["action"], { label: string; tone: StatusTone }> = {
  CREATE: { label: "Oluşturma", tone: "success" },
  UPDATE: { label: "Güncelleme", tone: "info" },
  DELETE: { label: "Silme", tone: "destructive" },
};

interface AuditTableProps {
  rows: AuditRow[];
  total: number;
  page: number;
  pageCount: number;
  filters: AuditFilters;
}

export function AuditTable({ rows, total, page, pageCount, filters }: AuditTableProps) {
  return (
    <Card>
      <CardHeader>
        <CardTitle>İşlem Kayıtları</CardTitle>
        <CardDescription>
          {total.toLocaleString("tr-TR")} kayıt · Saatler Türkiye saatiyle gösterilir; kayıtlar uygulama içinden
          değiştirilemez ya da silinemez.
        </CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-4">
        {rows.length === 0 ? (
          <Empty>
            <EmptyHeader>
              <EmptyMedia variant="icon">
                <History />
              </EmptyMedia>
              <EmptyTitle>Kayıt bulunamadı</EmptyTitle>
              <EmptyDescription>
                Seçili filtrelere uyan işlem kaydı yok. Filtreleri genişletmeyi deneyin.
              </EmptyDescription>
            </EmptyHeader>
          </Empty>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih / Saat</TableHead>
                  <TableHead>Kullanıcı</TableHead>
                  <TableHead>Modül</TableHead>
                  <TableHead>İşlem</TableHead>
                  <TableHead>Açıklama</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id}>
                    <TableCell className="text-caption font-mono whitespace-nowrap">{row.createdAt}</TableCell>
                    <TableCell className="whitespace-nowrap">{row.actorName}</TableCell>
                    <TableCell className="whitespace-nowrap">{moduleLabel(row.module)}</TableCell>
                    <TableCell>
                      <StatusBadge label={ACTION_META[row.action].label} tone={ACTION_META[row.action].tone} />
                    </TableCell>
                    <TableCell className="min-w-64">{row.summary}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {pageCount > 1 ? (
          <div className="flex flex-col items-center gap-2 sm:flex-row sm:justify-between">
            <Typography variant="muted">
              Sayfa {page.toLocaleString("tr-TR")} / {pageCount.toLocaleString("tr-TR")}
            </Typography>
            <Pagination className="mx-0 w-auto">
              <PaginationContent>
                {page > 1 ? (
                  <PaginationItem>
                    <PaginationPrevious href={auditHref(filters, page - 1)} text="Önceki" aria-label="Önceki sayfa" />
                  </PaginationItem>
                ) : null}
                {page < pageCount ? (
                  <PaginationItem>
                    <PaginationNext href={auditHref(filters, page + 1)} text="Sonraki" aria-label="Sonraki sayfa" />
                  </PaginationItem>
                ) : null}
              </PaginationContent>
            </Pagination>
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
