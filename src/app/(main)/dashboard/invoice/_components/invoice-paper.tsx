import {
  formatInvoiceMoney,
  getInvoiceDiscount,
  getInvoiceItems,
  getInvoiceSubtotal,
  getInvoiceTax,
  getInvoiceTaxOption,
  getInvoiceTotal,
  getLineAmount,
  INVOICE_PAPER_HEIGHT,
  INVOICE_PAPER_WIDTH,
  type InvoiceFormValues,
} from "./data";

const INVOICE_HEADING: Record<string, string> = {
  SALES: "FATURA",
  PURCHASE: "ALIŞ FATURASI",
  SALES_RETURN: "SATIŞ İADE",
  PURCHASE_RETURN: "ALIŞ İADE",
};

export function InvoicePaper({ invoice }: { invoice: InvoiceFormValues }) {
  const taxOption = getInvoiceTaxOption(invoice);
  const discountValue = Number.isFinite(invoice.discountValue) ? invoice.discountValue : 0;
  const discountLabel = invoice.discountType === "percent" ? `İskonto (%${discountValue})` : "İskonto";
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
            <p>Referans: {invoice.referenceNumber}</p>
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
          <div className="grid grid-cols-[1fr_74px_116px_116px] bg-stone-200 px-3 py-3 font-semibold uppercase">
            <span>Açıklama</span>
            <span className="text-right">Adet</span>
            <span className="text-right">Birim Fiyat</span>
            <span className="text-right">Satır Toplamı</span>
          </div>
          {getInvoiceItems(invoice).map((item) => (
            <div
              key={item.id}
              className="grid grid-cols-[1fr_74px_116px_116px] border-b border-[oklch(0.86_0_0)] px-3 py-3.5"
            >
              <span className="pr-2">{item.description || "Ürün / Hizmet"}</span>
              <span className="text-right tabular-nums">{item.quantity}</span>
              <span className="text-right tabular-nums">{formatInvoiceMoney(item.unitPrice, currency)}</span>
              <span className="text-right tabular-nums">{formatInvoiceMoney(getLineAmount(item), currency)}</span>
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
              <div className="flex justify-between gap-8 tabular-nums">
                <span>Ara Toplam</span>
                <span>{formatInvoiceMoney(getInvoiceSubtotal(invoice), currency)}</span>
              </div>
              <div className="flex justify-between gap-8 tabular-nums">
                <span>{discountLabel}</span>
                <span>{formatInvoiceMoney(getInvoiceDiscount(invoice), currency)}</span>
              </div>
              <div className="flex justify-between gap-8 tabular-nums">
                <span>
                  {taxOption.name} %{taxOption.rate}
                </span>
                <span>{formatInvoiceMoney(getInvoiceTax(invoice), currency)}</span>
              </div>
            </div>
            <div className="border-y-2 border-current py-3">
              <div className="flex justify-between gap-8 tabular-nums">
                <span className="font-semibold uppercase">Genel Toplam</span>
                <span className="font-semibold">{formatInvoiceMoney(getInvoiceTotal(invoice), currency)}</span>
              </div>
            </div>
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
