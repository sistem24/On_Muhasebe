"use client";

import { useState, useTransition } from "react";

import Link from "next/link";

import { Building2, DatabaseBackup, Download, History, Loader2, Save, SlidersHorizontal, Upload } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Textarea } from "@/components/ui/textarea";
import { MODULE_CATALOG } from "@/lib/rbac";

import { updateAccountingSettingsAction, updateHiddenModulesAction, updateTenantProfileAction } from "./actions";

export interface AuditLogRow {
  id: string;
  module: string;
  action: "CREATE" | "UPDATE" | "DELETE";
  recordId: string;
  summary: string;
  actorName: string;
  createdAt: string;
}

interface SettingsViewProps {
  tenant: {
    id: string;
    name: string;
    taxOffice: string | null;
    taxNumber: string | null;
    phone: string | null;
    email: string | null;
    address: string | null;
    baseCurrency: string;
    hiddenModules: string[];
    invoiceSeries: string;
    allowNegativeStock: boolean;
  };
  auditLogs: AuditLogRow[];
}

const ACTION_TONE_MAP: Record<AuditLogRow["action"], { label: string; tone: StatusTone }> = {
  CREATE: { label: "Oluşturma", tone: "success" },
  UPDATE: { label: "Güncelleme", tone: "info" },
  DELETE: { label: "Silme", tone: "destructive" },
};

export function SettingsView({ tenant, auditLogs }: SettingsViewProps) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(tenant.name);
  const [taxOffice, setTaxOffice] = useState(tenant.taxOffice ?? "");
  const [taxNumber, setTaxNumber] = useState(tenant.taxNumber ?? "");
  const [phone, setPhone] = useState(tenant.phone ?? "");
  const [email, setEmail] = useState(tenant.email ?? "");
  const [address, setAddress] = useState(tenant.address ?? "");
  const [baseCurrency, setBaseCurrency] = useState<"TRY" | "USD" | "EUR">(
    tenant.baseCurrency === "USD" || tenant.baseCurrency === "EUR" ? tenant.baseCurrency : "TRY",
  );
  const [hiddenModules, setHiddenModules] = useState<string[]>(tenant.hiddenModules);
  const [invoiceSeries, setInvoiceSeries] = useState(tenant.invoiceSeries);
  const [allowNegativeStock, setAllowNegativeStock] = useState(tenant.allowNegativeStock);
  const [importTarget, setImportTarget] = useState<"counterparties" | "products">("counterparties");
  const [csvText, setCsvText] = useState(
    "kod;ad;tur;eposta;telefon\nCR-100;Örnek Firma A.Ş.;CUSTOMER;info@ornek.com;02125550000",
  );
  const [importing, setImporting] = useState(false);

  async function handleCsvImport(e: React.FormEvent) {
    e.preventDefault();
    setImporting(true);
    try {
      const response = await fetch("/api/import/csv", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ target: importTarget, csvText }),
      });
      const body = (await response.json()) as {
        ok?: boolean;
        created?: number;
        updated?: number;
        error?: string;
        errors?: { line: number; message: string }[];
      };
      if (!response.ok || !body.ok) {
        const details = body.errors
          ?.slice(0, 5)
          .map((e) => `Satır ${e.line}: ${e.message}`)
          .join("\n");
        toast.error(body.error ?? "İçe aktarma başarısız.", details ? { description: details } : undefined);
        return;
      }
      toast.success(`İçe aktarma tamamlandı: ${body.created ?? 0} yeni, ${body.updated ?? 0} güncellendi.`);
    } catch {
      toast.error("Sunucuya bağlanılamadı.");
    } finally {
      setImporting(false);
    }
  }

  function handleSaveTenant(e: React.FormEvent) {
    e.preventDefault();

    startTransition(async () => {
      const res = await updateTenantProfileAction({
        name,
        taxOffice,
        taxNumber,
        phone,
        email,
        address,
        baseCurrency,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Firma bilgileri güncellendi.");
    });
  }

  function handleSaveAccounting(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateAccountingSettingsAction({ invoiceSeries, allowNegativeStock });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Muhasebe ayarları kaydedildi.");
    });
  }

  function handleToggleModule(moduleId: string, visible: boolean) {
    const next = visible ? hiddenModules.filter((id) => id !== moduleId) : [...new Set([...hiddenModules, moduleId])];
    setHiddenModules(next);
  }

  function handleSaveMenu() {
    startTransition(async () => {
      await updateHiddenModulesAction(hiddenModules);
      toast.success("Menü görünürlüğü kaydedildi.");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Firma & Menü Yönetimi"
        description="Firma kimlik bilgilerini, sol menüde gösterilecek modülleri ve sistem işlem geçmişini yönetin."
      />

      <Tabs defaultValue="company" className="gap-4">
        <TabsList>
          <TabsTrigger value="company" className="gap-1.5">
            <Building2 className="size-3.5" />
            Firma Bilgileri
          </TabsTrigger>
          <TabsTrigger value="menu" className="gap-1.5">
            <SlidersHorizontal className="size-3.5" />
            Menü Yönetimi
          </TabsTrigger>
          <TabsTrigger value="audit" className="gap-1.5">
            <History className="size-3.5" />
            İşlem Geçmişi
          </TabsTrigger>
          <TabsTrigger value="backup" className="gap-1.5">
            <DatabaseBackup className="size-3.5" />
            Yedekleme & Veri Aktar
          </TabsTrigger>
        </TabsList>

        <TabsContent value="company">
          <Card>
            <CardHeader>
              <CardTitle>Kurumsal Kimlik ve İletişim</CardTitle>
              <CardDescription>
                Üst bar, fatura çıktıları ve cari ekstre başlıklarında kullanılan aktif firma bilgileri.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveTenant} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-name">Firma Unvanı</Label>
                  <Input id="tenant-name" value={name} onChange={(e) => setName(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-currency">Ana Para Birimi</Label>
                  <Select value={baseCurrency} onValueChange={(v) => setBaseCurrency(v as "TRY" | "USD" | "EUR")}>
                    <SelectTrigger id="tenant-currency">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="TRY">TRY — Türk Lirası</SelectItem>
                      <SelectItem value="USD">USD — Amerikan Doları</SelectItem>
                      <SelectItem value="EUR">EUR — Euro</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-tax-office">Vergi Dairesi</Label>
                  <Input id="tenant-tax-office" value={taxOffice} onChange={(e) => setTaxOffice(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-tax-number">VKN / TCKN</Label>
                  <Input id="tenant-tax-number" value={taxNumber} onChange={(e) => setTaxNumber(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-phone">Telefon</Label>
                  <Input id="tenant-phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-email">E-Posta</Label>
                  <Input id="tenant-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
                </div>
                <div className="space-y-1.5 md:col-span-2">
                  <Label htmlFor="tenant-address">Adres</Label>
                  <Input id="tenant-address" value={address} onChange={(e) => setAddress(e.target.value)} />
                </div>
                <div className="flex justify-end md:col-span-2">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Bilgileri Kaydet
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card className="mt-4">
            <CardHeader>
              <CardTitle>Muhasebe Ayarları</CardTitle>
              <CardDescription>
                Kestiğiniz faturaların numara serisi ve stok yetersizken satışa izin verilip verilmeyeceği.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSaveAccounting} className="grid grid-cols-1 gap-4 md:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="tenant-invoice-series">Fatura Serisi</Label>
                  <Input
                    id="tenant-invoice-series"
                    value={invoiceSeries}
                    maxLength={3}
                    className="font-mono uppercase"
                    onChange={(e) => setInvoiceSeries(e.target.value.toUpperCase())}
                    aria-describedby="tenant-invoice-series-hint"
                  />
                  <Typography id="tenant-invoice-series-hint" variant="caption">
                    Örnek numara: {invoiceSeries.padEnd(3, "_")}
                    {new Date().getFullYear()}000000001 · 3 karakter, büyük harf ya da rakam.
                  </Typography>
                </div>
                <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
                  <div className="space-y-1">
                    <Label htmlFor="tenant-negative-stock">Eksi stoka izin ver</Label>
                    <Typography variant="caption">
                      Kapalıyken stokta olmayan ürün satılamaz (önerilen). Açıkken stok eksiye düşebilir.
                    </Typography>
                  </div>
                  <Switch
                    id="tenant-negative-stock"
                    checked={allowNegativeStock}
                    onCheckedChange={setAllowNegativeStock}
                  />
                </div>
                <div className="flex justify-end md:col-span-2">
                  <Button type="submit" disabled={isPending}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Ayarları Kaydet
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="menu">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between gap-4">
              <div>
                <CardTitle>Modül Görünürlüğü</CardTitle>
                <CardDescription>
                  Firmanızda kullanılmayan modülleri sol menüden ve `Ctrl+K` hızlı aramasından gizleyebilirsiniz.
                </CardDescription>
              </div>
              <Button onClick={handleSaveMenu} disabled={isPending} size="sm">
                {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Menüyü Kaydet
              </Button>
            </CardHeader>
            <CardContent className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {MODULE_CATALOG.map((mod) => {
                const isVisible = !hiddenModules.includes(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="border-border flex items-center justify-between gap-4 rounded-lg border p-3"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <Typography variant="label" className="block truncate">
                        {mod.label}
                      </Typography>
                      <Typography variant="caption" className="block truncate">
                        {mod.description}
                      </Typography>
                    </div>
                    <Switch
                      checked={isVisible}
                      disabled={!mod.lockable}
                      onCheckedChange={(checked) => handleToggleModule(mod.id, checked)}
                      aria-label={`${mod.label} görünürlüğü`}
                    />
                  </div>
                );
              })}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="audit">
          <Card>
            <CardHeader>
              <CardTitle>Sistem İşlem Geçmişi (Audit Log)</CardTitle>
              <CardDescription>
                Son 50 işlem. Filtreleme ve tüm geçmiş için{" "}
                <Link href="/dashboard/audit" className="text-primary underline-offset-4 hover:underline">
                  Denetim Kaydı
                </Link>{" "}
                ekranını kullanın.
              </CardDescription>
            </CardHeader>
            <CardContent>
              {auditLogs.length === 0 ? (
                <Typography variant="muted" className="py-6 text-center">
                  Henüz işlem kaydı bulunmuyor.
                </Typography>
              ) : (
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
                    {auditLogs.map((log) => {
                      const badgeMeta = ACTION_TONE_MAP[log.action];
                      return (
                        <TableRow key={log.id}>
                          <TableCell className="text-caption font-mono whitespace-nowrap">{log.createdAt}</TableCell>
                          <TableCell>{log.actorName}</TableCell>
                          <TableCell className="capitalize">{log.module}</TableCell>
                          <TableCell>
                            <StatusBadge label={badgeMeta.label} tone={badgeMeta.tone} />
                          </TableCell>
                          <TableCell className="max-w-md truncate">{log.summary}</TableCell>
                        </TableRow>
                      );
                    })}
                  </TableBody>
                </Table>
              )}
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="backup" className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle>Veritabanı Yedekleme (JSON)</CardTitle>
              <CardDescription>
                Aktif firmanıza (`tenant_id`) ait tüm cari, stok, fatura, finans, personel ve varlık kayıtlarını
                indirin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <Button asChild variant="outline">
                <a href="/api/backup/export" download>
                  <Download className="size-4" />
                  Firma Yedeğini İndir (.json)
                </a>
              </Button>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Eski Verileri İçe Aktar (CSV)</CardTitle>
              <CardDescription>
                Cari kartlar (`kod;ad;tur;eposta;telefon`) veya Stok kartları (`kod;ad;tur;birim;alis;satis`) aktarın.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleCsvImport} className="space-y-3">
                <Select value={importTarget} onValueChange={(v) => setImportTarget(v as "counterparties" | "products")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="counterparties">Cari Hesaplar (Müşteri / Tedarikçi)</SelectItem>
                    <SelectItem value="products">Stok & Hizmet Kartları</SelectItem>
                  </SelectContent>
                </Select>
                <Textarea
                  rows={5}
                  value={csvText}
                  onChange={(e) => setCsvText(e.target.value)}
                  className="text-caption font-mono"
                />
                <Button type="submit" disabled={importing}>
                  {importing ? <Loader2 className="size-4 animate-spin" /> : <Upload className="size-4" />}
                  CSV Verisini İçe Aktar
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
