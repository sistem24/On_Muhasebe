"use client";

import { useState, useTransition } from "react";

import { Download, Loader2, RefreshCw, Send, Settings2 } from "lucide-react";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { EDocumentDirection, EDocumentKind, EDocumentStatus, EIntegratorEnv } from "@/generated/prisma/client";

import { saveEIntegratorConfigAction, sendEInvoiceAction, syncInboundEDocumentsAction } from "./actions";

export interface EDocumentRow {
  id: string;
  kind: EDocumentKind;
  direction: EDocumentDirection;
  ettn: string;
  documentNo: string;
  status: EDocumentStatus;
  sentAt: string;
}

export interface PendingInvoiceRow {
  id: string;
  invoiceNumber: string;
  counterpartyName: string;
  grandTotal: number;
  currency: string;
}

interface EDocumentsWorkspaceProps {
  dbReady: boolean;
  config: {
    provider: string;
    environment: EIntegratorEnv;
    apiUrl: string;
    username: string;
    invoiceSeries: string;
    waybillSeries: string;
  };
  documents: EDocumentRow[];
  pendingInvoices: PendingInvoiceRow[];
}

const STATUS_META: Record<EDocumentStatus, { label: string; tone: StatusTone }> = {
  QUEUED: { label: "Kuyrukta", tone: "muted" },
  SENT: { label: "Gönderildi", tone: "info" },
  ACCEPTED: { label: "Onaylandı", tone: "success" },
  REJECTED: { label: "Reddedildi", tone: "destructive" },
  ERROR: { label: "Hata", tone: "destructive" },
};

export function EDocumentsWorkspace({ dbReady, config, documents, pendingInvoices }: EDocumentsWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [provider, setProvider] = useState(config.provider);
  const [environment, setEnvironment] = useState<EIntegratorEnv>(config.environment);
  const [apiUrl, setApiUrl] = useState(config.apiUrl);
  const [username, setUsername] = useState(config.username);
  const [secret, setSecret] = useState("");
  const [invoiceSeries, setInvoiceSeries] = useState(config.invoiceSeries);
  const [waybillSeries, setWaybillSeries] = useState(config.waybillSeries);

  const outboundDocs = documents.filter((d) => d.direction === "OUTBOUND");
  const inboundDocs = documents.filter((d) => d.direction === "INBOUND");

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda entegratör işlemi yapılmaz.");
      return false;
    }
    return true;
  }

  function onSaveConfig(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await saveEIntegratorConfigAction({
        provider,
        environment,
        apiUrl,
        username,
        secret,
        invoiceSeries,
        waybillSeries,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(res.message);
      setSecret("");
    });
  }

  function onSend(invoiceId: string, kind: "E_FATURA" | "E_ARSIV") {
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await sendEInvoiceAction(invoiceId, kind);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${kind} entegratöre iletildi.`);
    });
  }

  function onSyncInbound() {
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await syncInboundEDocumentsAction();
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${res.count} gelen belge senkronize edildi.`);
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="e-İşlemler (e-Fatura / e-Arşiv / e-İrsaliye)"
        description="Soyutlanmış GİB entegratör adaptörü, gelen belgeler kutusu ve test/canlı API ayarları."
        badge={<StatusBadge label={`${config.provider} (${config.environment})`} tone="info" />}
        actions={
          <Button type="button" size="sm" variant="outline" onClick={onSyncInbound} disabled={isPending}>
            {isPending ? <Loader2 className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
            Gelen Belgeleri Sorgula
          </Button>
        }
      />

      <Tabs defaultValue="outbound" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="outbound" className="gap-1.5">
            <Send className="size-3.5" />
            Giden Belgeler
          </TabsTrigger>
          <TabsTrigger value="inbound" className="gap-1.5">
            <Download className="size-3.5" />
            Gelen Belgeler ({inboundDocs.length})
          </TabsTrigger>
          <TabsTrigger value="config" className="gap-1.5">
            <Settings2 className="size-3.5" />
            Entegratör Ayarları
          </TabsTrigger>
        </TabsList>

        <TabsContent value="outbound" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Gönderim Bekleyen Faturalar</CardTitle>
              <CardDescription>Kesilmiş faturaları e-Fatura veya e-Arşiv olarak entegratöre iletin.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Fatura No</TableHead>
                    <TableHead>Cari</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                    <TableHead className="text-right">Gönder</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {pendingInvoices.map((inv) => (
                    <TableRow key={inv.id}>
                      <TableCell className="font-mono font-medium">{inv.invoiceNumber}</TableCell>
                      <TableCell>{inv.counterpartyName}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={inv.grandTotal} currency={inv.currency} />
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="flex justify-end gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={isPending}
                            onClick={() => onSend(inv.id, "E_FATURA")}
                          >
                            e-Fatura
                          </Button>
                          <Button size="sm" disabled={isPending} onClick={() => onSend(inv.id, "E_ARSIV")}>
                            e-Arşiv
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Giden e-Belgeler</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ETTN</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>Belge No</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {outboundDocs.map((doc) => {
                    const meta = STATUS_META[doc.status];
                    return (
                      <TableRow key={doc.id}>
                        <TableCell className="text-caption font-mono">{doc.ettn}</TableCell>
                        <TableCell>{doc.kind}</TableCell>
                        <TableCell className="font-mono">{doc.documentNo}</TableCell>
                        <TableCell className="text-caption font-mono">{doc.sentAt}</TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="inbound">
          <Card>
            <CardHeader>
              <CardTitle>Gelen Belgeler Kutusu</CardTitle>
              <CardDescription>Tedarikçilerden gelen e-Fatura ve e-İrsaliye zarfları.</CardDescription>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>ETTN</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {inboundDocs.map((doc) => {
                    const meta = STATUS_META[doc.status];
                    return (
                      <TableRow key={doc.id}>
                        <TableCell className="text-caption font-mono">{doc.ettn}</TableCell>
                        <TableCell>{doc.kind}</TableCell>
                        <TableCell className="text-caption font-mono">{doc.sentAt}</TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="config">
          <Card>
            <CardHeader>
              <CardTitle>Entegratör API Tanımları</CardTitle>
              <CardDescription>Test / Canlı ortam URI, seri/sıra ön ekleri ve kimlik bilgileri.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onSaveConfig} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Entegratör Sağlayıcı</Label>
                  <Input value={provider} onChange={(e) => setProvider(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Ortam</Label>
                  <Select value={environment} onValueChange={(v) => setEnvironment(v as EIntegratorEnv)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TEST">TEST (Sandbox)</SelectItem>
                      <SelectItem value="LIVE">LIVE (Canlı GİB)</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label>API / Servis URI</Label>
                  <Input value={apiUrl} onChange={(e) => setApiUrl(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Kullanıcı Adı</Label>
                  <Input value={username} onChange={(e) => setUsername(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Şifre / API Anahtarı</Label>
                  <Input type="password" value={secret} onChange={(e) => setSecret(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Fatura Seri Ön Eki (3 Harf)</Label>
                  <Input
                    value={invoiceSeries}
                    onChange={(e) => setInvoiceSeries(e.target.value)}
                    maxLength={6}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>İrsaliye Seri Ön Eki</Label>
                  <Input
                    value={waybillSeries}
                    onChange={(e) => setWaybillSeries(e.target.value)}
                    maxLength={6}
                    required
                  />
                </div>
                <div className="flex justify-end md:col-span-2">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    Ayarları Doğrula ve Kaydet
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
