"use client";

import { useState, useTransition } from "react";

import { AlertTriangle, Car, Laptop, Loader2, Plus, Wrench } from "lucide-react";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AssetAssignmentAction, AssetStatus } from "@/generated/prisma/client";

import {
  createAssetAction,
  createVehicleAction,
  executeAssetAssignmentAction,
  recordVehicleMaintenanceAction,
} from "./actions";

export interface VehicleRow {
  id: string;
  plate: string;
  brandModel: string;
  currentKm: number;
  trafficInsuranceDue: string | null;
  kaskoDue: string | null;
  inspectionDue: string | null;
  upcomingAlerts: string[];
}

export interface MaintenanceRow {
  id: string;
  plate: string;
  maintenanceDate: string;
  kmAtService: number;
  cost: number;
  serviceProvider: string | null;
  description: string | null;
}

export interface AssetRow {
  id: string;
  code: string;
  name: string;
  category: string | null;
  serialNumber: string | null;
  purchasePrice: number;
  status: AssetStatus;
  currentHolder: string | null;
}

export interface AssignmentLogRow {
  id: string;
  assetCode: string;
  assetName: string;
  action: AssetAssignmentAction;
  employeeName: string | null;
  actionDate: string;
  notes: string | null;
}

interface AssetsWorkspaceProps {
  dbReady: boolean;
  vehicles: VehicleRow[];
  maintenances: MaintenanceRow[];
  assets: AssetRow[];
  assignmentLogs: AssignmentLogRow[];
  employees: Array<{ id: string; fullName: string }>;
}

const ASSET_STATUS_META: Record<AssetStatus, { label: string; tone: StatusTone }> = {
  IN_STOCK: { label: "Depoda", tone: "info" },
  ASSIGNED: { label: "Zimmetli", tone: "success" },
  SCRAPPED: { label: "Hurda", tone: "destructive" },
};

export function AssetsWorkspace({
  dbReady,
  vehicles,
  maintenances,
  assets,
  assignmentLogs,
  employees,
}: AssetsWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [plate, setPlate] = useState("");
  const [brandModel, setBrandModel] = useState("");
  const [currentKm, setCurrentKm] = useState("0");
  const [trafficDue, setTrafficDue] = useState("");
  const [kaskoDue, setKaskoDue] = useState("");
  const [inspectionDue, setInspectionDue] = useState("");

  const [mVehicleId, setMVehicleId] = useState(vehicles[0]?.id ?? "");
  const [mDate, setMDate] = useState(new Date().toISOString().slice(0, 10));
  const [mKm, setMKm] = useState("0");
  const [mCost, setMCost] = useState("0");
  const [mProvider, setMProvider] = useState("");
  const [mDesc, setMDesc] = useState("");

  const [assetCode, setAssetCode] = useState("");
  const [assetName, setAssetName] = useState("");
  const [assetCategory, setAssetCategory] = useState("Bilgisayar & BT");
  const [assetSerial, setAssetSerial] = useState("");
  const [assetPrice, setAssetPrice] = useState("0");

  const [assignAssetId, setAssignAssetId] = useState(assets[0]?.id ?? "");
  const [assignAction, setAssignAction] = useState<AssetAssignmentAction>("ASSIGN");
  const [assignEmpId, setAssignEmpId] = useState(employees[0]?.id ?? "");
  const [assignNotes, setAssignNotes] = useState("");

  const upcomingVehicleAlerts = vehicles.filter((v) => v.upcomingAlerts.length > 0);
  const scrappedAssets = assets.filter((a) => a.status === "SCRAPPED");

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda veritabanı kaydı yapılmaz.");
      return false;
    }
    return true;
  }

  function onAddVehicle(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createVehicleAction({
        plate,
        brandModel,
        currentKm: Number(currentKm),
        trafficInsuranceDue: trafficDue || undefined,
        kaskoDue: kaskoDue || undefined,
        inspectionDue: inspectionDue || undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Araç kaydedildi.");
      setPlate("");
      setBrandModel("");
    });
  }

  function onAddMaintenance(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await recordVehicleMaintenanceAction({
        vehicleId: mVehicleId,
        maintenanceDate: mDate,
        kmAtService: Number(mKm),
        cost: Number(mCost),
        serviceProvider: mProvider,
        description: mDesc,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Bakım kaydı eklendi.");
      setMDesc("");
      setMProvider("");
    });
  }

  function onAddAsset(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createAssetAction({
        code: assetCode,
        name: assetName,
        category: assetCategory,
        serialNumber: assetSerial,
        purchasePrice: Number(assetPrice),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Demirbaş eklendi.");
      setAssetCode("");
      setAssetName("");
      setAssetSerial("");
    });
  }

  function onExecuteAssignment(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await executeAssetAssignmentAction({
        assetId: assignAssetId,
        action: assignAction,
        employeeId: assignAction === "ASSIGN" || assignAction === "TRANSFER" ? assignEmpId : undefined,
        notes: assignNotes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Zimmet işlemi kaydedildi.");
      setAssignNotes("");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Şirket Varlıkları (Filo & Demirbaş Zimmet)"
        description="Araç bakım/sigorta 30 gün uyarıları, demirbaş zimmetleme, devretme, depoya iade ve hurda takibi."
        badge={<StatusBadge label={`${vehicles.length} Araç / ${assets.length} Demirbaş`} tone="info" />}
      />

      {upcomingVehicleAlerts.length > 0 ? (
        <Alert className="border-warning/40 bg-warning/10">
          <AlertTriangle className="text-warning size-4" />
          <AlertTitle>Yaklaşan Filo İşlemleri (30 Gün İçinde)</AlertTitle>
          <AlertDescription>
            {upcomingVehicleAlerts.map((v) => `${v.plate}: ${v.upcomingAlerts.join(", ")}`).join(" • ")}
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs defaultValue="fleet" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="fleet" className="gap-1.5">
            <Car className="size-3.5" />
            Araç Filosu & Bakım
          </TabsTrigger>
          <TabsTrigger value="assets" className="gap-1.5">
            <Laptop className="size-3.5" />
            Demirbaş & Zimmet
          </TabsTrigger>
          <TabsTrigger value="scrap">Hurda Listesi ({scrappedAssets.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="fleet" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Yeni Araç Ekle</CardTitle>
                <CardDescription>Poliçe ve muayene tarihleri 30 gün önceden uyarı üretir.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={onAddVehicle} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Plaka (34 ABC 123)"
                    value={plate}
                    onChange={(e) => setPlate(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Marka / Model"
                    value={brandModel}
                    onChange={(e) => setBrandModel(e.target.value)}
                    required
                  />
                  <div className="space-y-1">
                    <Label className="text-caption">Güncel KM</Label>
                    <Input type="number" value={currentKm} onChange={(e) => setCurrentKm(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-caption">Trafik Sigortası Bitiş</Label>
                    <Input type="date" value={trafficDue} onChange={(e) => setTrafficDue(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-caption">Kasko Bitiş</Label>
                    <Input type="date" value={kaskoDue} onChange={(e) => setKaskoDue(e.target.value)} />
                  </div>
                  <div className="space-y-1">
                    <Label className="text-caption">Muayene Bitiş</Label>
                    <Input type="date" value={inspectionDue} onChange={(e) => setInspectionDue(e.target.value)} />
                  </div>
                  <Button type="submit" disabled={isPending} className="sm:col-span-2">
                    <Plus className="size-4" />
                    Aracı Kaydet
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <Wrench className="text-primary size-4" />
                  Bakım / Onarım Kaydı
                </CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={onAddMaintenance} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select value={mVehicleId} onValueChange={setMVehicleId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Araç seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {vehicles.map((v) => (
                        <SelectItem key={v.id} value={v.id}>
                          {v.plate} — {v.brandModel}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Input type="date" value={mDate} onChange={(e) => setMDate(e.target.value)} required />
                  <Input type="number" placeholder="Servis KM" value={mKm} onChange={(e) => setMKm(e.target.value)} />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Tutar (TRY)"
                    value={mCost}
                    onChange={(e) => setMCost(e.target.value)}
                  />
                  <Input
                    placeholder="Servis Firması"
                    value={mProvider}
                    onChange={(e) => setMProvider(e.target.value)}
                  />
                  <Input
                    placeholder="Yapılan işlem"
                    value={mDesc}
                    onChange={(e) => setMDesc(e.target.value)}
                    required
                  />
                  <Button type="submit" disabled={isPending} className="sm:col-span-2">
                    Bakımı Kaydet
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Araç Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Plaka</TableHead>
                    <TableHead>Araç</TableHead>
                    <TableHead className="text-right">KM</TableHead>
                    <TableHead>Trafik Sig.</TableHead>
                    <TableHead>Kasko</TableHead>
                    <TableHead>Muayene</TableHead>
                    <TableHead>30 Gün Uyarı</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {vehicles.map((v) => (
                    <TableRow key={v.id}>
                      <TableCell className="font-mono font-semibold">{v.plate}</TableCell>
                      <TableCell>{v.brandModel}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {v.currentKm.toLocaleString("tr-TR")}
                      </TableCell>
                      <TableCell className="text-caption font-mono">{v.trafficInsuranceDue ?? "—"}</TableCell>
                      <TableCell className="text-caption font-mono">{v.kaskoDue ?? "—"}</TableCell>
                      <TableCell className="text-caption font-mono">{v.inspectionDue ?? "—"}</TableCell>
                      <TableCell>
                        {v.upcomingAlerts.length > 0 ? (
                          <StatusBadge label={v.upcomingAlerts.join(", ")} tone="warning" />
                        ) : (
                          <StatusBadge label="Güncel" tone="success" />
                        )}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Son Bakım & Onarım Kayıtları</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Plaka</TableHead>
                    <TableHead>Servis</TableHead>
                    <TableHead>Açıklama</TableHead>
                    <TableHead className="text-right">KM</TableHead>
                    <TableHead className="text-right">Masraf</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {maintenances.map((m) => (
                    <TableRow key={m.id}>
                      <TableCell className="text-caption font-mono">{m.maintenanceDate}</TableCell>
                      <TableCell className="font-mono font-medium">{m.plate}</TableCell>
                      <TableCell>{m.serviceProvider ?? "—"}</TableCell>
                      <TableCell>{m.description ?? "—"}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">
                        {m.kmAtService.toLocaleString("tr-TR")}
                      </TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={m.cost} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="assets" className="space-y-4">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle>Yeni Demirbaş Kartı</CardTitle>
              </CardHeader>
              <CardContent>
                <form onSubmit={onAddAsset} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Input
                    placeholder="Kod (DMB-001)"
                    value={assetCode}
                    onChange={(e) => setAssetCode(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Demirbaş Adı"
                    value={assetName}
                    onChange={(e) => setAssetName(e.target.value)}
                    required
                  />
                  <Input
                    placeholder="Kategori"
                    value={assetCategory}
                    onChange={(e) => setAssetCategory(e.target.value)}
                  />
                  <Input placeholder="Seri No" value={assetSerial} onChange={(e) => setAssetSerial(e.target.value)} />
                  <Input
                    type="number"
                    step="0.01"
                    placeholder="Alış Değeri"
                    value={assetPrice}
                    onChange={(e) => setAssetPrice(e.target.value)}
                    className="sm:col-span-2"
                  />
                  <Button type="submit" disabled={isPending} className="sm:col-span-2">
                    Demirbaşı Kaydet
                  </Button>
                </form>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Zimmet / Devir / Depoya İade / Hurda</CardTitle>
                <CardDescription>Tüm devir ve iade işlemleri açıklama ile tarihçeye kaydedilir.</CardDescription>
              </CardHeader>
              <CardContent>
                <form onSubmit={onExecuteAssignment} className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <Select value={assignAssetId} onValueChange={setAssignAssetId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Demirbaş seçin" />
                    </SelectTrigger>
                    <SelectContent>
                      {assets.map((a) => (
                        <SelectItem key={a.id} value={a.id}>
                          {a.code} — {a.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <Select value={assignAction} onValueChange={(v) => setAssignAction(v as AssetAssignmentAction)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="ASSIGN">Personele Zimmetle</SelectItem>
                      <SelectItem value="TRANSFER">Başka Personele Devret</SelectItem>
                      <SelectItem value="RETURN">Depoya İade Al</SelectItem>
                      <SelectItem value="SCRAP">Hurdaya Ayır</SelectItem>
                    </SelectContent>
                  </Select>
                  {(assignAction === "ASSIGN" || assignAction === "TRANSFER") && (
                    <Select value={assignEmpId} onValueChange={setAssignEmpId}>
                      <SelectTrigger className="sm:col-span-2">
                        <SelectValue placeholder="Personel seçin" />
                      </SelectTrigger>
                      <SelectContent>
                        {employees.map((e) => (
                          <SelectItem key={e.id} value={e.id}>
                            {e.fullName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                  <Input
                    placeholder="Zimmet / iade açıklaması"
                    value={assignNotes}
                    onChange={(e) => setAssignNotes(e.target.value)}
                    className="sm:col-span-2"
                    required
                  />
                  <Button type="submit" disabled={isPending} className="sm:col-span-2">
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    İşlemi Uygula
                  </Button>
                </form>
              </CardContent>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Demirbaş Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kod</TableHead>
                    <TableHead>Demirbaş</TableHead>
                    <TableHead>Kategori</TableHead>
                    <TableHead>Zimmetli Personel</TableHead>
                    <TableHead className="text-right">Değer</TableHead>
                    <TableHead>Durum</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assets.map((a) => {
                    const meta = ASSET_STATUS_META[a.status];
                    return (
                      <TableRow key={a.id}>
                        <TableCell className="text-caption font-mono">{a.code}</TableCell>
                        <TableCell className="font-medium">{a.name}</TableCell>
                        <TableCell>{a.category ?? "—"}</TableCell>
                        <TableCell>{a.currentHolder ?? "Depoda"}</TableCell>
                        <TableCell className="text-right">
                          <MoneyText amount={a.purchasePrice} />
                        </TableCell>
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

          <Card>
            <CardHeader>
              <CardTitle>Zimmet İşlem Geçmişi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Demirbaş</TableHead>
                    <TableHead>İşlem</TableHead>
                    <TableHead>Personel</TableHead>
                    <TableHead>Açıklama</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {assignmentLogs.map((log) => (
                    <TableRow key={log.id}>
                      <TableCell className="text-caption font-mono">{log.actionDate}</TableCell>
                      <TableCell className="font-medium">
                        {log.assetCode} — {log.assetName}
                      </TableCell>
                      <TableCell>
                        <StatusBadge label={log.action} tone="info" />
                      </TableCell>
                      <TableCell>{log.employeeName ?? "Depo"}</TableCell>
                      <TableCell className="text-muted-foreground text-caption">{log.notes ?? "—"}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="scrap">
          <Card>
            <CardHeader>
              <CardTitle>Hurdaya Ayrılan Varlıklar</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Kod</TableHead>
                    <TableHead>Demirbaş</TableHead>
                    <TableHead>Seri No</TableHead>
                    <TableHead className="text-right">Alış Değeri</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {scrappedAssets.map((a) => (
                    <TableRow key={a.id}>
                      <TableCell className="text-caption font-mono">{a.code}</TableCell>
                      <TableCell>{a.name}</TableCell>
                      <TableCell className="text-caption font-mono">{a.serialNumber ?? "—"}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={a.purchasePrice} />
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
