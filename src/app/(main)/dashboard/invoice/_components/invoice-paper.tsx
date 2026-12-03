import {
  formatInvoiceMoney,
  getLineView,
  getTotalsView,
  INVOICE_PAPER_HEIGHT,
  INVOICE_PAPER_WIDTH,
  type InvoiceFormValues,
  needsExternalNumber,
} from "./data";

const INVOICE_HEADING: Record<string, string> = {
  SALES: "FATURA",
  PURCHASE: "ALIŞ FATURASI",
  SALES_RETURN: "SATIŞ İADE",
  PURCHASE_RETURN: "ALIŞ İADE",
};

export function InvoicePaper({ invoice }: { invoice: InvoiceFormValues }) {
  const totals = getTotalsView(invoice);
  const documentNumber = needsExternalNumber(invoice.invoiceType)
    ? invoice.referenceNumber || "—"
    : "Kayıtta otomatik verilir";
  const fromAddressLines = (invoice.from.addressLines ?? []).filter(Boolean);
  const toAddressLines = (invoice.to.addressLines ?? []).filter(Boolean);
  const currency = invoice.currency;

  return (
    <article
      style={{ width: INVOICE_PAPER_WIDTH, height: INVOICE_PAPER_HEIGHT }}
      data-print-paper
      className="relative flex flex-col gap-20 bg-neutral-50 px-12.25 py-11 font-mono text-neutral-950"
    >
      <header className="flex flex-col gap-10">
        <div className="grid grid-cols-2 items-start gap-14">
          <svg className="size-12" viewBox="0 0 48 48" aria-hidden="true">
            <rect width="20" height="20" rx="3" fill="currentColor" />
            <rect x="28" width="20" height="20" rx="3" fill="currentColor" />
            <rect y="28" width="20" height="20" rx="3" fill="currentColor" />
            <rect x="28" y="28" width="20" height="20" rx="3" fill="currentColor" />
          </svg>
          {/* tipografi-istisna: basılı fatura kağıdı, ekran ölçeğinden bağımsız */}
          <h2 className="text-3xl tracking-widest uppercase">{INVOICE_HEADING[invoice.invoiceType] ?? "FATURA"}</h2>
        </div>

        <section className="text-body grid grid-cols-2 gap-14 leading-relaxed">
          <div>
            <p>Fatura No: {documentNumber}</p>
            <p>Düzenleme: {invoice.issuedDate}</p>
            <p>Vade: {invoice.paymentDueDate}</p>
          </div>
          <div>
            <p>Ödeme Hesabı</p>
            <p>{invoice.from.paymentAccountName}</p>
            <p className="break-all">IBAN / No: {invoice.from.routingNumber}</p>
          </div>
        </section>

        <section className="text-body grid grid-cols-2 gap-14 leading-relaxed">
          <div>
            <p className="mb-3 font-semibold uppercase">Düzenleyen</p>
            <p>{invoice.from.name}</p>
            {fromAddressLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {invoice.from.taxId ? <p>VKN / V.D.: {invoice.from.taxId}</p> : null}
          </div>
          <div>
            <p className="mb-3 font-semibold uppercase">Fatura Edilen</p>
            <p>{invoice.to.name}</p>
            {toAddressLines.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {invoice.to.taxId ? <p>VKN / V.D.: {invoice.to.taxId}</p> : null}
          </div>
        </section>
      </header>

      <div className="flex flex-col gap-5">
        <section className="text-body">
          <div className="grid grid-cols-[1fr_64px_100px_48px_48px_108px] gap-x-2 bg-stone-200 px-3 py-3 font-semibold uppercase">
            <span>Açıklama</span>
            <span className="text-right">Miktar</span>
            <span className="text-right">Birim Fiyat</span>
            <span className="text-right">İsk%</span>
            <span className="text-right">KDV%</span>
            <span className="text-right">Tutar</span>
          </div>
          {(invoice.items ?? []).map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-[1fr_64px_100px_48px_48px_108px] gap-x-2 border-b border-[oklch(0.86_0_0)] px-3 py-3.5"
            >
              <span className="pr-2">{item.description || "Ürün / Hizmet"}</span>
              <span className="text-right tabular-nums">{item.quantity}</span>
              <span className="text-right tabular-nums">{formatInvoiceMoney(item.unitPrice, currency)}</span>
              <span className="text-right tabular-nums">{item.discountRate || 0}</span>
              <span className="text-right tabular-nums">{item.vatRate}</span>
              <span className="text-right tabular-nums">{formatInvoiceMoney(getLineView(item).net, currency)}</span>
            </div>
          ))}
        </section>

        <div className="text-body grid grid-cols-2 gap-14 leading-relaxed">
          <div className="text-caption text-neutral-600">
            {invoice.notes ? (
              <>
                <p className="font-semibold uppercase">Not</p>
                <p className="mt-1 whitespace-pre-wrap">{invoice.notes}</p>
              </>
            ) : null}
          </div>
          <section className="space-y-2">
            <div>
              <Row label="Ara Toplam" value={formatInvoiceMoney(totals.subtotal, currency)} />
              {totals.discountTotal > 0 ? (
                <Row label="İskonto" value={`−${formatInvoiceMoney(totals.discountTotal, currency)}`} />
              ) : null}
              <Row label="KDV Matrahı" value={formatInvoiceMoney(totals.netTotal, currency)} />
              {totals.vatBreakdown.map((row) => (
                <Row key={row.rate} label={`KDV %${row.rate}`} value={formatInvoiceMoney(row.vat, currency)} />
              ))}
            </div>
            <div className="border-y-2 border-current py-3">
              <div className="flex justify-between gap-8 tabular-nums">
                <span className="font-semibold uppercase">Genel Toplam</span>
                <span className="font-semibold">{formatInvoiceMoney(totals.grandTotal, currency)}</span>
              </div>
            </div>
            {totals.withholdingTotal > 0 ? (
              <div>
                <Row label="Tevkif Edilen KDV" value={`−${formatInvoiceMoney(totals.withholdingTotal, currency)}`} />
                <div className="flex justify-between gap-8 font-semibold tabular-nums">
                  <span className="uppercase">Ödenecek Tutar</span>
                  <span>{formatInvoiceMoney(totals.payableTotal, currency)}</span>
                </div>
              </div>
            ) : null}
          </section>
        </div>
      </div>

      <footer className="text-body absolute right-12.25 bottom-11 left-12.25 grid grid-cols-2 gap-14 leading-relaxed text-neutral-500">
        <div>
          {invoice.from.email ? <p>{invoice.from.email}</p> : null}
          {invoice.from.phone ? <p>{invoice.from.phone}</p> : null}
          {invoice.from.website ? <p>{invoice.from.website}</p> : null}
        </div>
        <div>
          <p>Elektronik veya resmi belge düzeni için hazırlanmıştır.</p>
          <p>Düzenleyen: {invoice.from.issuerName}</p>
        </div>
      </footer>
    </article>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-8 tabular-nums">
      <span>{label}</span>
      <span>{value}</span>
    </div>
  );
}
