"use client";

import { useState, useTransition } from "react";

import { Loader2 } from "lucide-react";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CHEQUE_ACTION_LABEL, type ChequeAction } from "@/lib/accounting/cheque-rules";

import { transitionChequeAction } from "./actions";
import type { ChequeRow } from "./finance-workspace";

interface ChequeActionDialogProps {
  target: { cheque: ChequeRow; action: ChequeAction } | null;
  onClose: () => void;
  cashRegisters: { id: string; name: string; currency: string }[];
  bankAccounts: { id: string; bankName: string; currency: string }[];
  counterparties: { id: string; name: string; currency: string }[];
}

const DESCRIPTION: Record<ChequeAction, string> = {
  COLLECT: "Çek tutarı seçtiğiniz kasa veya bankaya girer; çek “Tahsil edildi” olur.",
  ENDORSE: "Çek seçtiğiniz cariye (genellikle tedarikçi) ödeme olarak verilir; ona olan borcunuz azalır.",
  BOUNCE:
    "Çek karşılıksız çıktı: kayıt sırasında kapanan cari bakiye geri açılır (müşteri çekinde alacak, verilen çekte borç).",
  PAY: "Verdiğiniz çek bankadan ödendi; tutar seçtiğiniz banka hesabından düşer.",
};

export function ChequeActionDialog({
  target: currentTarget,
  onClose,
  cashRegisters,
  bankAccounts,
  counterparties,
}: ChequeActionDialogProps) {
  const [isPending, startTransition] = useTransition();
  const [account, setAccount] = useState("");
  const [endorseTo, setEndorseTo] = useState("");
  // Kapanış animasyonu sırasında içerik boşalmasın diye son hedef korunur.
  const [lastTarget, setLastTarget] = useState<ChequeActionDialogProps["target"]>(null);
  if (currentTarget && currentTarget !== lastTarget) {
    // Yeni bir çek/işlem açıldığında seçimler sıfırlanır.
    setLastTarget(currentTarget);
    setAccount("");
    setEndorseTo("");
  }
  const target = currentTarget ?? lastTarget;

  const currency = target?.cheque.currency ?? "TRY";
  const action = target?.action;
  const accountOptions = [
    ...(action === "COLLECT"
      ? cashRegisters
          .filter((c) => c.currency === currency)
          .map((c) => ({ value: `cash:${c.id}`, label: `Kasa · ${c.name}` }))
      : []),
    ...bankAccounts
      .filter((b) => b.currency === currency)
      .map((b) => ({ value: `bank:${b.id}`, label: `Banka · ${b.bankName}` })),
  ];
  const endorseOptions = counterparties.filter(
    (c) => c.currency === currency && c.name !== target?.cheque.counterpartyName,
  );

  function onConfirm() {
    if (!target) return;
    startTransition(async () => {
      const res = await transitionChequeAction({
        chequeId: target.cheque.id,
        action: target.action,
        account: account || undefined,
        endorseToCounterpartyId: endorseTo || undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${target.cheque.chequeNumber}: ${CHEQUE_ACTION_LABEL[target.action]} işlendi.`);
      onClose();
    });
  }

  const needsAccount = action === "COLLECT" || action === "PAY";
  const canConfirm = (!needsAccount || account) && (action !== "ENDORSE" || endorseTo);

  return (
    <Dialog open={currentTarget !== null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>
            {target ? `${target.cheque.chequeNumber} — ${CHEQUE_ACTION_LABEL[target.action]}` : ""}
          </DialogTitle>
          <DialogDescription>{action ? DESCRIPTION[action] : ""}</DialogDescription>
        </DialogHeader>
        {target ? (
          <div className="space-y-4">
            <div className="text-body flex items-center justify-between rounded-lg border p-3">
              <span className="text-muted-foreground">
                {target.cheque.bankName} · {target.cheque.counterpartyName ?? "—"}
              </span>
              <MoneyText amount={target.cheque.amount} currency={target.cheque.currency} size="body" />
            </div>
            {needsAccount ? (
              <Field className="gap-1.5">
                <FieldLabel htmlFor="cheque-account">
                  {action === "PAY" ? "Ödendiği banka" : "Gireceği hesap"}
                </FieldLabel>
                <Select value={account} onValueChange={setAccount}>
                  <SelectTrigger id="cheque-account" className="w-full">
                    <SelectValue placeholder={`${currency} hesap seçiniz`} />
                  </SelectTrigger>
                  <SelectContent>
                    {accountOptions.map((o) => (
                      <SelectItem key={o.value} value={o.value}>
                        {o.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {accountOptions.length === 0 ? (
                  <p className="text-destructive text-caption">{currency} cinsinden uygun hesap yok.</p>
                ) : null}
              </Field>
            ) : null}
            {action === "ENDORSE" ? (
              <Field className="gap-1.5">
                <FieldLabel htmlFor="cheque-endorse">Ciro edilecek cari</FieldLabel>
                <Select value={endorseTo} onValueChange={setEndorseTo}>
                  <SelectTrigger id="cheque-endorse" className="w-full">
                    <SelectValue placeholder="Cari seçiniz" />
                  </SelectTrigger>
                  <SelectContent>
                    {endorseOptions.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </Field>
            ) : null}
          </div>
        ) : null}
        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={isPending}>
            Vazgeç
          </Button>
          <Button
            variant={action === "BOUNCE" ? "destructive" : "default"}
            onClick={onConfirm}
            disabled={isPending || !canConfirm}
          >
            {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
            {action ? CHEQUE_ACTION_LABEL[action] : "Onayla"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
