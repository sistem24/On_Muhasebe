-- DropIndex
DROP INDEX "invoices_tenant_id_invoice_number_key";

-- AlterTable
ALTER TABLE "invoice_items" ADD COLUMN     "net_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "vat_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "withheld_vat" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "withholding_tenths" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "invoices" ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancelled_at" TIMESTAMP(3),
ADD COLUMN     "counterparty_amount" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "payable_total" DECIMAL(18,2) NOT NULL DEFAULT 0,
ADD COLUMN     "withholding_total" DECIMAL(18,2) NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "tenants" ADD COLUMN     "allow_negative_stock" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "invoice_series" TEXT NOT NULL DEFAULT 'FTR';

-- CreateTable
CREATE TABLE "document_sequences" (
    "id" TEXT NOT NULL,
    "tenant_id" TEXT NOT NULL,
    "series" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "document_sequences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "document_sequences_tenant_id_series_year_key" ON "document_sequences"("tenant_id", "series", "year");

-- CreateIndex
CREATE UNIQUE INDEX "invoices_tenant_id_counterparty_id_invoice_number_key" ON "invoices"("tenant_id", "counterparty_id", "invoice_number");

-- AddForeignKey
ALTER TABLE "document_sequences" ADD CONSTRAINT "document_sequences_tenant_id_fkey" FOREIGN KEY ("tenant_id") REFERENCES "tenants"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Veri geçişi: mevcut faturalarda tevkifat yoktu; ödenecek tutar ve cariye yansıyan tutar genel toplama eşittir.
UPDATE "invoices" SET "payable_total" = "grand_total", "counterparty_amount" = "grand_total";

-- Mevcut fatura satırları: matrah, KDV ve tevkifat ayrıştırılır (satır bazında 2 haneye yuvarlanmış).
UPDATE "invoice_items"
SET "net_amount" = ROUND("quantity" * "unit_price" - ROUND("quantity" * "unit_price" * "discount_rate" / 100, 2), 2),
    "vat_amount" = ROUND(ROUND("quantity" * "unit_price" - ROUND("quantity" * "unit_price" * "discount_rate" / 100, 2), 2) * "vat_rate" / 100, 2);
