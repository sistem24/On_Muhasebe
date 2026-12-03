"use client";

import * as React from "react";

import { Loader2, Plus } from "lucide-react";
import { Controller, useFormContext } from "react-hook-form";
import { toast } from "sonner";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { getInitials } from "@/lib/utils";

import { quickCreateCounterpartyAction } from "./actions";
import type { InvoiceFormValues, InvoiceToDetails } from "./data";

interface ClientSelectorProps {
  dbReady: boolean;
  clients: InvoiceToDetails[];
  onClientCreated: (client: InvoiceToDetails) => void;
}

export function ClientSelector({ dbReady, clients, onClientCreated }: ClientSelectorProps) {
  const { control, setValue } = useFormContext<InvoiceFormValues>();
  const [open, setOpen] = React.useState(false);
  const [isPending, startTransition] = React.useTransition();

  const [newName, setNewName] = React.useState("");
  const [newEmail, setNewEmail] = React.useState("");
  const [newTaxNumber, setNewTaxNumber] = React.useState("");
  const [newAddress, setNewAddress] = React.useState("");

  function handleQuickCreate(e: React.FormEvent) {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error("Cari unvanı giriniz.");
      return;
    }

    if (!dbReady) {
      const previewClient: InvoiceToDetails = {
        id: `preview-${Date.now()}`,
        name: newName.trim(),
        email: newEmail.trim(),
        taxId: newTaxNumber.trim(),
        addressLines: newAddress
          .split(/\r?\n|,/)
          .map((s) => s.trim())
          .filter(Boolean),
      };
      onClientCreated(previewClient);
      setValue("to", previewClient);
      setOpen(false);
      setNewName("");
      setNewEmail("");
      setNewTaxNumber("");
      setNewAddress("");
      toast.success("Önizleme modu: Cari fatura formuna eklendi.");
      return;
    }

    startTransition(async () => {
      const res = await quickCreateCounterpartyAction({
        name: newName,
        email: newEmail,
        taxNumber: newTaxNumber,
        address: newAddress,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      onClientCreated(res.counterparty);
      setValue("to", res.counterparty);
      setOpen(false);
      setNewName("");
      setNewEmail("");
      setNewTaxNumber("");
      setNewAddress("");
      toast.success("Yeni cari kartı oluşturuldu ve seçildi.");
    });
  }

  return (
    <section className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-3">
        <h2 className="text-card-title">Fatura Edilen</h2>

        <Dialog open={open} onOpenChange={setOpen}>
          <DialogTrigger asChild>
            <Button type="button" variant="ghost" size="sm">
              <Plus data-icon="inline-start" />
              Yeni Cari Ekle
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader className="pr-6">
              <DialogTitle>Hızlı Cari Ekle</DialogTitle>
              <DialogDescription>Yeni müşteri veya tedarikçi kartını oluşturup faturaya seçin.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleQuickCreate} className="space-y-3">
              <div className="space-y-1">
                <Label htmlFor="quick-cp-name">Firma / Cari Unvanı</Label>
                <Input
                  id="quick-cp-name"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="Örn: Yıldız Makine San. Ltd. Şti."
                  required
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1">
                  <Label htmlFor="quick-cp-email">E-Posta</Label>
                  <Input
                    id="quick-cp-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="muhasebe@firma.com"
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="quick-cp-tax">Vergi No / TCKN</Label>
                  <Input
                    id="quick-cp-tax"
                    value={newTaxNumber}
                    onChange={(e) => setNewTaxNumber(e.target.value)}
                    placeholder="1234567890"
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="quick-cp-addr">Adres</Label>
                <Input
                  id="quick-cp-addr"
                  value={newAddress}
                  onChange={(e) => setNewAddress(e.target.value)}
                  placeholder="Organize Sanayi Bölgesi, İstanbul"
                />
              </div>
              <DialogFooter>
                <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                  İptal
                </Button>
                <Button type="submit" disabled={isPending}>
                  {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                  Kaydet ve Seç
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </div>

      <Controller
        control={control}
        name="to"
        render={({ field }) => {
          const selectedClient = field.value;

          return (
            <Field className="gap-1">
              <FieldLabel className="text-caption">Cari Hesap</FieldLabel>
              <Select
                value={selectedClient.id}
                onValueChange={(clientId) => {
                  const nextClient = clients.find((item) => item.id === clientId);

                  if (nextClient) {
                    field.onChange(nextClient);
                  }
                }}
              >
                <SelectTrigger className="w-full data-[size=default]:h-auto">
                  <SelectValue placeholder="Cari hesap seçin">
                    <div className="flex items-center gap-2 py-0.5">
                      <Avatar className="after:rounded-md">
                        <AvatarFallback className="bg-muted text-foreground text-caption rounded-md font-medium">
                          {getInitials(selectedClient.name).slice(0, 2)}
                        </AvatarFallback>
                      </Avatar>

                      <div className="text-caption min-w-0 text-left">
                        <div className="truncate font-medium">{selectedClient.name}</div>
                        <div className="text-muted-foreground truncate">
                          {selectedClient.email || selectedClient.taxId || "E-posta / VKN tanımlı değil"}
                        </div>
                      </div>
                    </div>
                  </SelectValue>
                </SelectTrigger>
                <SelectContent position="popper">
                  <SelectGroup>
                    {clients.map((clientOption) => (
                      <SelectItem key={clientOption.id} value={clientOption.id}>
                        {clientOption.name}
                      </SelectItem>
                    ))}
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
          );
        }}
      />
    </section>
  );
}
