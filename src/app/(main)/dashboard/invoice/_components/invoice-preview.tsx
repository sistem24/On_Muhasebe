"use client";

import * as React from "react";

import { Download, Loader2, Printer } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ButtonGroup } from "@/components/ui/button-group";
import { downloadExportFile } from "@/lib/exports/client-download";

import {
  formatInvoiceMoney,
  getLineView,
  getTotalsView,
  INVOICE_PAPER_HEIGHT,
  INVOICE_PAPER_SCALE,
  INVOICE_PAPER_WIDTH,
  type InvoiceFormValues,
} from "./data";
import { InvoicePaper } from "./invoice-paper";
import { PrintInvoice } from "./print-invoice";
import { useVisibleCenterPosition } from "./use-visible-center-position";

function handlePrint() {
  window.print();
}

export function InvoicePreview({ invoice }: { invoice: InvoiceFormValues }) {
  const previewBodyRef = React.useRef<HTMLDivElement>(null);
  const [downloadingPdf, setDownloadingPdf] = React.useState(false);
  const paperLayout = useVisibleCenterPosition(previewBodyRef, {
    height: INVOICE_PAPER_HEIGHT,
    maxScale: INVOICE_PAPER_SCALE,
    width: INVOICE_PAPER_WIDTH,
  });

  async function handleDownloadPdf() {
    setDownloadingPdf(true);
    try {
      const totals = getTotalsView(invoice);
      const docNo = invoice.referenceNumber || "taslak";
      const fileName = `fatura-${docNo.toLowerCase()}.pdf`;
      const money = (v: number) => formatInvoiceMoney(v, invoice.currency);
      await downloadExportFile(
        {
          format: "pdf",
          title: `Fatura: ${docNo}`,
          subtitle: `Düzenleyen: ${invoice.from.name} • Cari: ${invoice.to.name} • Tarih: ${invoice.issuedDate}`,
          fileName: `fatura-${docNo.toLowerCase()}`,
          columns: ["Açıklama", "Miktar", "Birim Fiyat", "İsk %", "KDV %", "Tutar"],
          rows: (invoice.items ?? []).map((it) => [
            it.description || "Ürün / Hizmet",
            String(it.quantity),
            money(it.unitPrice),
            String(it.discountRate || 0),
            String(it.vatRate),
            money(getLineView(it).net),
          ]),
          summaryLines: [
            { label: "Ara Toplam", value: money(totals.subtotal) },
            { label: "İskonto", value: money(totals.discountTotal) },
            { label: "KDV Matrahı", value: money(totals.netTotal) },
            ...totals.vatBreakdown.map((row) => ({ label: `KDV (%${row.rate})`, value: money(row.vat) })),
            { label: "GENEL TOPLAM", value: money(totals.grandTotal) },
            ...(totals.withholdingTotal > 0
              ? [
                  { label: "Tevkif Edilen KDV", value: money(totals.withholdingTotal) },
                  { label: "ÖDENECEK TUTAR", value: money(totals.payableTotal) },
                ]
              : []),
          ],
        },
        fileName,
      );
      toast.success("Fatura PDF olarak indirildi.");
    } catch {
      toast.error("PDF oluşturulurken hata oluştu.");
    } finally {
      setDownloadingPdf(false);
    }
  }

  return (
    <>
      <PrintInvoice invoice={invoice} />
      <div className="bg-card flex flex-col rounded-xl border">
        <div className="flex items-center justify-between px-4 py-4">
          <h2 className="text-section-title">Önizleme</h2>
          <ButtonGroup>
            <Button type="button" variant="outline" onClick={handlePrint}>
              <Printer data-icon="inline-start" />
              Yazdır
            </Button>
            <Button type="button" variant="outline" onClick={handleDownloadPdf} disabled={downloadingPdf}>
              {downloadingPdf ? (
                <Loader2 className="animate-spin" data-icon="inline-start" />
              ) : (
                <Download data-icon="inline-start" />
              )}
              PDF İndir
            </Button>
          </ButtonGroup>
        </div>

        <div
          ref={previewBodyRef}
          className="bg-muted @container/preview relative min-h-[calc(100svh-15rem)] flex-1 rounded-b-xl p-4"
        >
          {paperLayout === null ? (
            <div className="text-muted-foreground text-body absolute inset-0 grid place-items-center">
              Önizleme Yükleniyor
            </div>
          ) : null}
          <div
            style={{
              height: paperLayout
                ? INVOICE_PAPER_HEIGHT * paperLayout.scale
                : INVOICE_PAPER_HEIGHT * INVOICE_PAPER_SCALE,
              top: paperLayout?.top ?? "50%",
              transform: paperLayout === null ? "translate(-50%, -50%)" : "translateX(-50%)",
              width: paperLayout ? INVOICE_PAPER_WIDTH * paperLayout.scale : INVOICE_PAPER_WIDTH * INVOICE_PAPER_SCALE,
            }}
            className="absolute left-1/2 opacity-0 data-[ready=true]:opacity-100"
            data-ready={paperLayout !== null}
          >
            <div
              style={{ transform: `scale(${paperLayout?.scale ?? INVOICE_PAPER_SCALE})` }}
              className="origin-top-left"
            >
              <InvoicePaper invoice={invoice} />
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
