-- AlterTable
ALTER TABLE "cheques" ADD COLUMN     "endorsed_counterparty_id" TEXT,
ADD COLUMN     "settled_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "financial_transactions" ADD COLUMN     "cheque_id" TEXT;

-- AddForeignKey
ALTER TABLE "financial_transactions" ADD CONSTRAINT "financial_transactions_cheque_id_fkey" FOREIGN KEY ("cheque_id") REFERENCES "cheques"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "cheques" ADD CONSTRAINT "cheques_endorsed_counterparty_id_fkey" FOREIGN KEY ("endorsed_counterparty_id") REFERENCES "counterparties"("id") ON DELETE SET NULL ON UPDATE CASCADE;
