"use client";

import { useMemo, useState, useTransition } from "react";

import { Calculator, Factory, Loader2, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

import { createBomRecipeAction, executeProductionOrderAction } from "./actions";

export interface ProductionProductOption {
  id: string;
  code: string;
  name: string;
  kind: string;
  unit: string;
  stockQuantity: number;
  purchasePrice: number;
}

export interface BomRecipeRow {
  id: string;
  name: string;
  productId: string;
  productName: string;
  productUnit: string;
  scrapRate: number;
  items: Array<{
    materialId: string;
    materialName: string;
    materialUnit: string;
    quantityPerUnit: number;
    availableStock: number;
    unitCost: number;
  }>;
}

export interface ProductionOrderRow {
  id: string;
  recipeName: string;
  productName: string;
  producedQty: number;
  totalMaterialCost: number;
  producedAt: string;
}

interface ProductionWorkspaceProps {
  dbReady: boolean;
  products: ProductionProductOption[];
  recipes: BomRecipeRow[];
  orders: ProductionOrderRow[];
}

export function ProductionWorkspace({ dbReady, products, recipes, orders }: ProductionWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const finishedProducts = products.filter((p) => p.kind === "FINISHED_GOOD" || p.kind === "COMMERCIAL_GOOD");
  const rawMaterials = products.filter((p) => p.kind !== "SERVICE");

  const [recipeProductId, setRecipeProductId] = useState(finishedProducts[0]?.id ?? "");
  const [recipeName, setRecipeName] = useState("");
  const [scrapRate, setScrapRate] = useState("2");
  const [bomItems, setBomItems] = useState<Array<{ materialId: string; quantity: number }>>([
    { materialId: rawMaterials[0]?.id ?? "", quantity: 1 },
  ]);

  const [selectedRecipeId, setSelectedRecipeId] = useState(recipes[0]?.id ?? "");
  const [plannedQty, setPlannedQty] = useState("10");
  const [produceNotes, setProduceNotes] = useState("");

  const selectedRecipe = recipes.find((r) => r.id === selectedRecipeId);

  const mrpAnalysis = useMemo(() => {
    if (!selectedRecipe) return { rows: [], totalCost: 0, hasShortage: false };
    const qty = Number(plannedQty || 0);
    const scrapFactor = 1 + selectedRecipe.scrapRate / 100;

    let totalCost = 0;
    let hasShortage = false;
    const rows = selectedRecipe.items.map((item) => {
      const required = item.quantityPerUnit * qty * scrapFactor;
      const missing = Math.max(0, required - item.availableStock);
      const lineCost = required * item.unitCost;
      totalCost += lineCost;
      if (missing > 0) hasShortage = true;
      return { ...item, required, missing, lineCost };
    });

    return { rows, totalCost, hasShortage };
  }, [selectedRecipe, plannedQty]);

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda veritabanı kaydı yapılmaz.");
      return false;
    }
    return true;
  }

  function onCreateRecipe(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createBomRecipeAction({
        productId: recipeProductId,
        name: recipeName,
        scrapRate: Number(scrapRate || 0),
        items: bomItems,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Üretim reçetesi kaydedildi.");
      setRecipeName("");
    });
  }

  function onExecuteProduction(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await executeProductionOrderAction({
        recipeId: selectedRecipeId,
        quantity: Number(plannedQty),
        notes: produceNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Üretim tamamlandı; hammadde ve mamul stokları güncellendi.");
      setProduceNotes("");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Üretim Yönetimi (MRP)"
        description="Üretim reçeteleri (BOM), fire oranı, malzeme ihtiyaç analizi ve atomik üretim fişleri."
        badge={<StatusBadge label={dbReady ? `${recipes.length} Reçete` : "Önizleme Modu"} tone="info" />}
      />

      <Tabs defaultValue="mrp" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="mrp" className="gap-1.5">
            <Calculator className="size-3.5" />
            Üretim Yap & İhtiyaç Analizi
          </TabsTrigger>
          <TabsTrigger value="recipes" className="gap-1.5">
            <Factory className="size-3.5" />
            Reçeteler (BOM)
          </TabsTrigger>
          <TabsTrigger value="history">Üretim Hareketleri</TabsTrigger>
        </TabsList>

        <TabsContent value="mrp" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Malzeme İhtiyaç Analizi ve Üretim Onayı</CardTitle>
              <CardDescription>
                Planlanan üretim adedini girerek mevcut depo stoğu, eksik hammadde ve maliyeti görün.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={onExecuteProduction} className="grid grid-cols-1 gap-3 md:grid-cols-4">
                <div className="space-y-1 md:col-span-2">
                  <Label>Üretim Reçetesi</Label>
                  <Select value={selectedRecipeId} onValueChange={setSelectedRecipeId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Reçete seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {recipes.map((r) => (
                        <SelectItem key={r.id} value={r.id}>
                          {r.name} ({r.productName} — Fire %{r.scrapRate})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label>Üretim Adedi</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={plannedQty}
                    onChange={(e) => setPlannedQty(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1">
                  <Label>Üretim Notu</Label>
                  <Input
                    placeholder="Parti / vardiya no"
                    value={produceNotes}
                    onChange={(e) => setProduceNotes(e.target.value)}
                  />
                </div>

                {selectedRecipe ? (
                  <div className="md:col-span-4">
                    <Table>
                      <TableHeader>
                        <TableRow>
                          <TableHead>Hammadde</TableHead>
                          <TableHead className="text-right">Mevcut Stok</TableHead>
                          <TableHead className="text-right">Gereken (Fire Dahil)</TableHead>
                          <TableHead className="text-right">Eksik Miktar</TableHead>
                          <TableHead className="text-right">Tahmini Maliyet</TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {mrpAnalysis.rows.map((row) => (
                          <TableRow key={row.materialId}>
                            <TableCell className="font-medium">{row.materialName}</TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {row.availableStock.toFixed(2)} {row.materialUnit}
                            </TableCell>
                            <TableCell className="text-right font-mono tabular-nums">
                              {row.required.toFixed(2)} {row.materialUnit}
                            </TableCell>
                            <TableCell className="text-right">
                              {row.missing > 0 ? (
                                <StatusBadge
                                  label={`-${row.missing.toFixed(2)} ${row.materialUnit}`}
                                  tone="destructive"
                                />
                              ) : (
                                <StatusBadge label="Yeterli" tone="success" />
                              )}
                            </TableCell>
                            <TableCell className="text-right">
                              <MoneyText amount={row.lineCost} />
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                ) : null}

                <div className="border-border flex flex-wrap items-center justify-between gap-3 border-t pt-3 md:col-span-4">
                  <div className="flex items-center gap-2 text-sm">
                    <Typography variant="muted">Toplam Malzeme Maliyeti:</Typography>
                    <MoneyText amount={mrpAnalysis.totalCost} className="text-base" />
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <ExportToolbar
                      title="Malzeme İhtiyaç Analizi"
                      subtitle={selectedRecipe?.name}
                      fileName="malzeme-ihtiyac-analizi"
                      enableEmail={false}
                      columns={["Hammadde", "Mevcut Stok", "Gereken", "Eksik", "Maliyet"]}
                      rows={mrpAnalysis.rows.map((r) => [
                        r.materialName,
                        `${r.availableStock.toFixed(2)} ${r.materialUnit}`,
                        `${r.required.toFixed(2)} ${r.materialUnit}`,
                        r.missing > 0 ? `-${r.missing.toFixed(2)}` : "0",
                        r.lineCost.toFixed(2),
                      ])}
                    />
                    <Button type="submit" disabled={isPending || !selectedRecipe || mrpAnalysis.hasShortage}>
                      {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                      Üretimi Gerçekleştir
                    </Button>
                  </div>
                </div>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="recipes" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Üretim Reçetesi (BOM)</CardTitle>
              <CardDescription>Mamul ürün için hammadde reçetesi ve fire oranı tanımlayın.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onCreateRecipe} className="space-y-4">
                <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
                  <div className="space-y-1">
                    <Label>Üretilecek Mamul</Label>
                    <Select value={recipeProductId} onValueChange={setRecipeProductId}>
                      <SelectTrigger>
                        <SelectValue placeholder="Mamul seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {finishedProducts.map((p) => (
                          <SelectItem key={p.id} value={p.id}>
                            {p.code} — {p.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <Label>Reçete Adı</Label>
                    <Input
                      placeholder="Örn: X200 Pompa Standart Reçete"
                      value={recipeName}
                      onChange={(e) => setRecipeName(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1">
                    <Label>Fire Oranı (%)</Label>
                    <Input
                      type="number"
                      step="0.5"
                      min="0"
                      max="90"
                      value={scrapRate}
                      onChange={(e) => setScrapRate(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Typography variant="label">Kullanılacak Hammaddeler (1 Birim Mamul İçin)</Typography>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() =>
                        setBomItems((prev) => [...prev, { materialId: rawMaterials[0]?.id ?? "", quantity: 1 }])
                      }
                    >
                      <Plus className="size-3.5" />
                      Hammadde Ekle
                    </Button>
                  </div>

                  {bomItems.map((line, index) => (
                    <div key={`bom-${index}`} className="flex items-center gap-2">
                      <Select
                        value={line.materialId}
                        onValueChange={(value) =>
                          setBomItems((prev) => prev.map((it, i) => (i === index ? { ...it, materialId: value } : it)))
                        }
                      >
                        <SelectTrigger className="flex-1">
                          <SelectValue placeholder="Hammadde seçin" />
                        </SelectTrigger>
                        <SelectContent>
                          {rawMaterials.map((m) => (
                            <SelectItem key={m.id} value={m.id}>
                              {m.code} — {m.name} ({m.unit})
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <Input
                        type="number"
                        step="0.01"
                        min="0.01"
                        className="w-32"
                        value={line.quantity}
                        onChange={(e) =>
                          setBomItems((prev) =>
                            prev.map((it, i) => (i === index ? { ...it, quantity: Number(e.target.value) } : it)),
                          )
                        }
                      />
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        disabled={bomItems.length <= 1}
                        onClick={() => setBomItems((prev) => prev.filter((_, i) => i !== index))}
                        aria-label="Hammadde satırını sil"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  ))}
                </div>

                <Button type="submit" disabled={isPending}>
                  Reçeteyi Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="history">
          <Card>
            <CardHeader>
              <CardTitle>Tamamlanan Üretim Hareketleri</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Reçete</TableHead>
                    <TableHead>Mamul</TableHead>
                    <TableHead className="text-right">Üretilen</TableHead>
                    <TableHead className="text-right">Malzeme Maliyeti</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {orders.map((ord) => (
                    <TableRow key={ord.id}>
                      <TableCell className="font-mono text-xs">{ord.producedAt}</TableCell>
                      <TableCell className="font-medium">{ord.recipeName}</TableCell>
                      <TableCell>{ord.productName}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{ord.producedQty}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={ord.totalMaterialCost} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
