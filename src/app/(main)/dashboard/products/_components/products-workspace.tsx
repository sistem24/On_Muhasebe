"use client";

import { useState, useTransition } from "react";

import { AlertTriangle, History, Loader2, Package, Pencil, Plus, RefreshCw } from "lucide-react";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { createProductAction, recordStockCountAction, updateProductPriceAction } from "./actions";
import { ProductEditDialog } from "./product-edit-dialog";

export interface ProductRow {
  id: string;
  code: string;
  name: string;
  kind: "COMMERCIAL_GOOD" | "RAW_MATERIAL" | "FINISHED_GOOD" | "SERVICE";
  unit: string;
  purchasePrice: number;
  salePrice: number;
  vatRate: number;
  currency: string;
  stockQuantity: number;
  criticalLevel: number;
  isActive: boolean;
}

export interface PriceHistoryRow {
  id: string;
  productCode: string;
  productName: string;
  oldSalePrice: number;
  newSalePrice: number;
  oldPurchasePrice: number;
  newPurchasePrice: number;
  changedBy: string;
  changedAt: string;
}

export interface MovementRow {
  id: string;
  productCode: string;
  productName: string;
  type: string;
  quantity: number;
  notes: string | null;
  movementDate: string;
}

interface ProductsWorkspaceProps {
  products: ProductRow[];
  priceHistory: PriceHistoryRow[];
  movements: MovementRow[];
}

const KIND_META: Record<ProductRow["kind"], { label: string; tone: StatusTone }> = {
  COMMERCIAL_GOOD: { label: "Ticari Mal", tone: "info" },
  RAW_MATERIAL: { label: "Hammadde", tone: "warning" },
  FINISHED_GOOD: { label: "Mamul", tone: "success" },
  SERVICE: { label: "Hizmet", tone: "muted" },
};

export function ProductsWorkspace({ products, priceHistory, movements }: ProductsWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [kind, setKind] = useState<ProductRow["kind"]>("COMMERCIAL_GOOD");
  const [unit, setUnit] = useState("Adet");
  const [purchasePrice, setPurchasePrice] = useState("0");
  const [salePrice, setSalePrice] = useState("0");
  const [vatRate, setVatRate] = useState("20");
  const [openingStock, setOpeningStock] = useState("0");
  const [criticalLevel, setCriticalLevel] = useState("5");

  const activeProducts = products.filter((p) => p.isActive);
  const [editing, setEditing] = useState<ProductRow | null>(null);
  const [priceProductId, setPriceProductId] = useState(activeProducts[0]?.id ?? "");
  const [nextPurchase, setNextPurchase] = useState("");
  const [nextSale, setNextSale] = useState("");

  const [countProductId, setCountProductId] = useState(activeProducts.find((p) => p.kind !== "SERVICE")?.id ?? "");
  const [countedQty, setCountedQty] = useState("");
  const [countNotes, setCountNotes] = useState("");

  const criticalProducts = activeProducts.filter((p) => p.kind !== "SERVICE" && p.stockQuantity < p.criticalLevel);

  function onAddProduct(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await createProductAction({
        code,
        name,
        kind,
        unit,
        purchasePrice: Number(purchasePrice),
        salePrice: Number(salePrice),
        vatRate: Number(vatRate),
        currency: "TRY",
        openingStock: Number(openingStock),
        criticalLevel: Number(criticalLevel),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Stok / hizmet kartı oluşturuldu.");
      setCode("");
      setName("");
    });
  }

  function onUpdatePrice(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await updateProductPriceAction({
        productId: priceProductId,
        purchasePrice: Number(nextPurchase),
        salePrice: Number(nextSale),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Fiyat güncellendi ve geçmişe loglandı.");
      setNextPurchase("");
      setNextSale("");
    });
  }

  function onRecordCount(e: React.FormEvent) {
    e.preventDefault();
    startTransition(async () => {
      const res = await recordStockCountAction({
        productId: countProductId,
        countedQty: Number(countedQty),
        notes: countNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Stok sayım düzeltmesi işlendi.");
      setCountedQty("");
      setCountNotes("");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Stok & Hizmet Yönetimi"
        description="Ticari mal, hammadde, mamul ve hizmet kartları, fiyat değişiklik geçmişi, sayım ve kritik stok takibi."
        badge={<StatusBadge label={`${activeProducts.length} aktif kart`} tone="info" />}
      />

      {criticalProducts.length > 0 ? (
        <Alert className="border-warning/40 bg-warning/10">
          <AlertTriangle className="text-warning size-4" />
          <AlertTitle>Kritik Stok Uyarısı ({criticalProducts.length} Ürün)</AlertTitle>
          <AlertDescription>
            {criticalProducts
              .map((p) => `${p.name} (Eksik: ${(p.criticalLevel - p.stockQuantity).toFixed(2)} ${p.unit})`)
              .join(" • ")}
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="catalog" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="catalog" className="gap-1.5">
            <Package className="size-3.5" />
            Stok & Hizmet Kartları
          </TabsTrigger>
          <TabsTrigger value="prices" className="gap-1.5">
            <History className="size-3.5" />
            Fiyat Güncelleme & Geçmiş
          </TabsTrigger>
          <TabsTrigger value="movements" className="gap-1.5">
            <RefreshCw className="size-3.5" />
            Sayım & Hareket Ekstresi
          </TabsTrigger>
        </TabsList>

        <TabsContent value="catalog" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Stok / Hizmet Kartı</CardTitle>
              <CardDescription>Açılış stoğu ve kritik seviye eşiği ile yeni kart tanımlayın.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddProduct} className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <Input placeholder="Kod (STK-001)" value={code} onChange={(e) => setCode(e.target.value)} required />
                <Input
                  placeholder="Ürün veya Hizmet Adı"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="md:col-span-2"
                  required
                />
                <Select value={kind} onValueChange={(v) => setKind(v as ProductRow["kind"])}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="COMMERCIAL_GOOD">Ticari Mal</SelectItem>
                    <SelectItem value="RAW_MATERIAL">Hammadde</SelectItem>
                    <SelectItem value="FINISHED_GOOD">Mamul</SelectItem>
                    <SelectItem value="SERVICE">Hizmet</SelectItem>
                  </SelectContent>
                </Select>
                <Input placeholder="Birim (Adet, Kg, Saat)" value={unit} onChange={(e) => setUnit(e.target.value)} />
                <div className="space-y-1">
                  <Label className="text-caption">Alış Fiyatı</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={purchasePrice}
                    onChange={(e) => setPurchasePrice(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-caption">Satış Fiyatı</Label>
                  <Input type="number" step="0.01" value={salePrice} onChange={(e) => setSalePrice(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-caption">KDV %</Label>
                  <Input type="number" step="1" value={vatRate} onChange={(e) => setVatRate(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-caption">Başlangıç Stoğu</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={openingStock}
                    disabled={kind === "SERVICE"}
                    onChange={(e) => setOpeningStock(e.target.value)}
                  />
                </div>
                <div className="space-y-1">
                  <Label className="text-caption">Kritik Eşik</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={criticalLevel}
                    disabled={kind === "SERVICE"}
                    onChange={(e) => setCriticalLevel(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={isPending} className="md:col-span-5">
                  <Plus className="size-4" />
                  Kartı Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Stok & Hizmet Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kod</TableHead>
                    <TableHead>Ad</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead className="text-right">Alış</TableHead>
                    <TableHead className="text-right">Satış</TableHead>
                    <TableHead className="text-right">KDV</TableHead>
                    <TableHead className="text-right">Stok</TableHead>
                    <TableHead>Durum</TableHead>
                    <TableHead className="w-24" />
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {products.map((p) => {
                    const meta = KIND_META[p.kind];
                    const isCritical = p.kind !== "SERVICE" && p.stockQuantity < p.criticalLevel;
                    return (
                      <TableRow key={p.id}>
                        <TableCell className="text-caption font-mono">{p.code}</TableCell>
                        <TableCell className="font-medium">
                          {p.name}
                          {p.isActive ? null : <StatusBadge label="Pasif" tone="muted" className="ml-2" />}
                        </TableCell>
                        <TableCell>
                          <StatusBadge label={meta.label} tone={meta.tone} />
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={p.purchasePrice} currency={p.currency} />
                        </TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={p.salePrice} currency={p.currency} />
                        </TableCell>
                        <TableCell className="text-right font-mono tabular-nums">%{p.vatRate}</TableCell>
                        <TableCell className="text-right font-mono tabular-nums">
                          {p.kind === "SERVICE" ? "—" : `${p.stockQuantity} ${p.unit}`}
                        </TableCell>
                        <TableCell>
                          {p.kind === "SERVICE" ? (
                            <StatusBadge label="Hizmet" tone="muted" />
                          ) : isCritical ? (
                            <StatusBadge
                              label={`Kritik (-${(p.criticalLevel - p.stockQuantity).toFixed(0)})`}
                              tone="destructive"
                            />
                          ) : (
                            <StatusBadge label="Yeterli" tone="success" />
                          )}
                        </TableCell>
                        <TableCell className="text-right">
                          <Button type="button" variant="ghost" size="sm" onClick={() => setEditing(p)}>
                            <Pencil className="size-3.5" />
                            Düzenle
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="prices" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Fiyat Güncelle</CardTitle>
              <CardDescription>Her değişiklik otomatik olarak Fiyat Geçmişi tablosuna kaydedilir.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onUpdatePrice} className="space-y-3">
                <div className="space-y-1">
                  <Label>Ürün / Hizmet</Label>
                  <Select value={priceProductId} onValueChange={setPriceProductId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seçiniz" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeProducts.map((p) => (
                        <SelectItem key={p.id} value={p.id}>
                          {p.code} — {p.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Yeni Alış Fiyatı</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={nextPurchase}
                    onChange={(e) => setNextPurchase(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Yeni Satış Fiyatı</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={nextSale}
                    onChange={(e) => setNextSale(e.target.value)}
                    required
                  />
                </div>
                <Button type="submit" disabled={isPending} className="w-full">
                  {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                  Fiyatı Güncelle
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Fiyat Değişiklik Geçmişi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Stok</TableHead>
                    <TableHead className="text-right">Eski Satış</TableHead>
                    <TableHead className="text-right">Yeni Satış</TableHead>
                    <TableHead>Değiştiren</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {priceHistory.map((h) => (
                    <TableRow key={h.id}>
                      <TableCell className="text-caption font-mono">{h.changedAt}</TableCell>
                      <TableCell>
                        <Typography variant="label">{h.productCode}</Typography>
                        <Typography variant="caption" className="block">
                          {h.productName}
                        </Typography>
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={h.oldSalePrice} />
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={h.newSalePrice} tone="positive" />
                      </TableCell>
                      <TableCell>{h.changedBy}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="movements" className="grid grid-cols-1 gap-4 lg:grid-cols-3">
          <Card>
            <CardHeader>
              <CardTitle>Stok Sayım Düzeltmesi</CardTitle>
              <CardDescription>Depo fiili sayım sonucunu girerek stok bakiyesini güncelleyin.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onRecordCount} className="space-y-3">
                <div className="space-y-1">
                  <Label>Stok Kartı</Label>
                  <Select value={countProductId} onValueChange={setCountProductId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Seçiniz" />
                    </SelectTrigger>
                    <SelectContent>
                      {activeProducts
                        .filter((p) => p.kind !== "SERVICE")
                        .map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.code} — {p.name} ({p.stockQuantity} {p.unit})
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Fiili Sayılan Miktar</Label>
                  <Input
                    type="number"
                    step="0.01"
                    value={countedQty}
                    onChange={(e) => setCountedQty(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Sayım Notu</Label>
                  <Input
                    placeholder="Örn: Yıl sonu depo sayımı"
                    value={countNotes}
                    onChange={(e) => setCountNotes(e.target.value)}
                  />
                </div>
                <Button type="submit" disabled={isPending} className="w-full">
                  Sayımı İşle
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card className="lg:col-span-2">
            <CardHeader>
              <CardTitle>Stok Hareket Ekstresi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Ürün</TableHead>
                    <TableHead>Hareket</TableHead>
                    <TableHead className="text-right">Miktar</TableHead>
                    <TableHead>Açıklama</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {movements.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-caption font-mono">{m.movementDate}</TableCell>
                      <TableCell className="font-medium">
                        {m.productCode} — {m.productName}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={m.type} tone="info" />
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {m.quantity > 0 ? `+${m.quantity}` : m.quantity}
                      </TableCell>
                      <TableCell className="text-muted-foreground text-caption">{m.notes ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>

      <ProductEditDialog product={editing} onClose={() => setEditing(null)} />
    </div>
  );
}
