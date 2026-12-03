"use client";

import { useMemo, useState, useTransition } from "react";

import { Banknote, CalendarCheck2, Loader2, Palmtree, Plus, Users } from "lucide-react";
import { toast } from "sonner";

import { MoneyText } from "@/components/shared/money-text";
import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge, type StatusTone } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import type { AttendanceStatus, EmployeePaymentType, LeaveType } from "@/generated/prisma/client";

import {
  createEmployeeAction,
  createEmployeePaymentAction,
  createLeaveRecordAction,
  recordBulkAttendanceAction,
} from "./actions";

export interface EmployeeRow {
  id: string;
  fullName: string;
  title: string | null;
  hireDate: string;
  netSalary: number;
  entitledDays: number;
  carryOverDays: number;
  usedAnnualDays: number;
  remainingLeaveDays: number;
}

export interface PaymentRow {
  id: string;
  employeeName: string;
  type: EmployeePaymentType;
  amount: number;
  paymentDate: string;
  method: string;
}

export interface AttendanceRow {
  id: string;
  employeeId: string;
  employeeName: string;
  isoDate: string;
  dayOfMonth: number;
  status: AttendanceStatus;
  workedHours: number;
  overtimeHours: number;
}

export interface LeaveRow {
  id: string;
  employeeName: string;
  leaveType: LeaveType;
  startDate: string;
  endDate: string;
  daysCount: number;
}

interface HrWorkspaceProps {
  dbReady: boolean;
  employees: EmployeeRow[];
  payments: PaymentRow[];
  attendance: AttendanceRow[];
  leaves: LeaveRow[];
  cashRegisters: Array<{ id: string; name: string }>;
  bankAccounts: Array<{ id: string; bankName: string }>;
}

const ATTENDANCE_SHORT: Record<AttendanceStatus, { code: string; label: string; tone: StatusTone }> = {
  WORKED: { code: "Ç", label: "Çalıştı", tone: "success" },
  HOLIDAY: { code: "T", label: "Tatil", tone: "info" },
  ANNUAL_LEAVE: { code: "İ", label: "Yıllık İzin", tone: "warning" },
  SICK_LEAVE: { code: "R", label: "Raporlu", tone: "muted" },
  ABSENT: { code: "E", label: "Eksik Gün", tone: "destructive" },
};

export function HrWorkspace({
  dbReady,
  employees,
  payments,
  attendance,
  leaves,
  cashRegisters,
  bankAccounts,
}: HrWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [title, setTitle] = useState("");
  const [hireDate, setHireDate] = useState(new Date().toISOString().slice(0, 10));
  const [netSalary, setNetSalary] = useState("35000");
  const [carryOver, setCarryOver] = useState("0");

  const [payEmpId, setPayEmpId] = useState(employees[0]?.id ?? "");
  const [payType, setPayType] = useState<EmployeePaymentType>("SALARY");
  const [payAmount, setPayAmount] = useState(String(employees[0]?.netSalary ?? 0));
  const [payDate, setPayDate] = useState(new Date().toISOString().slice(0, 10));
  const [payMethod, setPayMethod] = useState<"CASH" | "EFT_WIRE" | "CREDIT_CARD">("EFT_WIRE");
  const [payCashId, setPayCashId] = useState(cashRegisters[0]?.id ?? "");
  const [payBankId, setPayBankId] = useState(bankAccounts[0]?.id ?? "");

  const [attDate, setAttDate] = useState(new Date().toISOString().slice(0, 10));
  const [attStatus, setAttStatus] = useState<AttendanceStatus>("WORKED");
  const [attHours, setAttHours] = useState("8");
  const [attOvertime, setAttOvertime] = useState("0");
  const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));

  const [leaveEmpId, setLeaveEmpId] = useState(employees[0]?.id ?? "");
  const [leaveStart, setLeaveStart] = useState(new Date().toISOString().slice(0, 10));
  const [leaveEnd, setLeaveEnd] = useState(new Date().toISOString().slice(0, 10));
  const [leaveDays, setLeaveDays] = useState("1");
  const [leaveType, setLeaveType] = useState<LeaveType>("ANNUAL");

  const monthlySummary = useMemo(() => {
    const monthRecords = attendance.filter((a) => a.isoDate.startsWith(selectedMonth));
    return employees.map((emp) => {
      const empRecs = monthRecords.filter((r) => r.employeeId === emp.id);
      const dayMap = new Map(empRecs.map((r) => [r.dayOfMonth, r]));
      const totalHours = empRecs.reduce((s, r) => s + r.workedHours, 0);
      const totalOvertime = empRecs.reduce((s, r) => s + r.overtimeHours, 0);
      const absentDays = empRecs.filter((r) => r.status === "ABSENT").length;
      return { emp, dayMap, totalHours, totalOvertime, absentDays };
    });
  }, [attendance, employees, selectedMonth]);

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda veritabanı kaydı yapılmaz.");
      return false;
    }
    return true;
  }

  function onAddEmployee(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createEmployeeAction({
        firstName,
        lastName,
        title,
        hireDate,
        netSalary: Number(netSalary),
        leaveCarryOver: Number(carryOver),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Personel kartı eklendi.");
      setFirstName("");
      setLastName("");
      setTitle("");
    });
  }

  function onAddPayment(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createEmployeePaymentAction({
        employeeId: payEmpId,
        type: payType,
        amount: Number(payAmount),
        paymentDate: payDate,
        method: payMethod,
        cashRegisterId: payMethod === "CASH" ? payCashId : undefined,
        bankAccountId: payMethod !== "CASH" ? payBankId : undefined,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Personel ödemesi kaydedildi.");
    });
  }

  function onBulkAttendance(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await recordBulkAttendanceAction({
        date: attDate,
        status: attStatus,
        workedHours: Number(attHours),
        overtimeHours: Number(attOvertime),
        employeeIds: employees.map((emp) => emp.id),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success(`${employees.length} personel için toplu yoklama işlendi.`);
    });
  }

  function onAddLeave(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createLeaveRecordAction({
        employeeId: leaveEmpId,
        startDate: leaveStart,
        endDate: leaveEnd,
        daysCount: Number(leaveDays),
        leaveType,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("İzin kaydı oluşturuldu.");
    });
  }

  const daysInGrid = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Personel, Bordro & Puantaj"
        description="Personel kartları, maaş/avans ödemeleri, tek tuşla toplu yoklama, 1–31 aylık puantaj ve yıllık izin yönetimi."
        badge={<StatusBadge label={dbReady ? `${employees.length} Personel` : "Önizleme Modu"} tone="info" />}
      />

      <Tabs defaultValue="employees" className="gap-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="employees" className="gap-1.5">
            <Users className="size-3.5" />
            Personel Kartları
          </TabsTrigger>
          <TabsTrigger value="payments" className="gap-1.5">
            <Banknote className="size-3.5" />
            Maaş & Avans Ödemeleri
          </TabsTrigger>
          <TabsTrigger value="attendance" className="gap-1.5">
            <CalendarCheck2 className="size-3.5" />
            Toplu Yoklama & Aylık Puantaj
          </TabsTrigger>
          <TabsTrigger value="leaves" className="gap-1.5">
            <Palmtree className="size-3.5" />
            Yıllık İzinler
          </TabsTrigger>
        </TabsList>

        <TabsContent value="employees" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yeni Personel Kartı</CardTitle>
              <CardDescription>İşe giriş tarihine göre yıllık izin hakkı otomatik hesaplanır.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddEmployee} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Input placeholder="Ad" value={firstName} onChange={(e) => setFirstName(e.target.value)} required />
                <Input placeholder="Soyad" value={lastName} onChange={(e) => setLastName(e.target.value)} required />
                <Input placeholder="Görev / Ünvan" value={title} onChange={(e) => setTitle(e.target.value)} />
                <Input type="date" value={hireDate} onChange={(e) => setHireDate(e.target.value)} required />
                <Input
                  type="number"
                  step="0.01"
                  value={netSalary}
                  onChange={(e) => setNetSalary(e.target.value)}
                  placeholder="Net Maaş"
                />
                <Input
                  type="number"
                  step="0.5"
                  value={carryOver}
                  onChange={(e) => setCarryOver(e.target.value)}
                  placeholder="Devir İzin (Gün)"
                />
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  <Plus className="size-4" />
                  Personeli Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personel Listesi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Ad Soyad</TableHead>
                    <TableHead>Görev</TableHead>
                    <TableHead>İşe Giriş</TableHead>
                    <TableHead className="text-right">Net Maaş</TableHead>
                    <TableHead className="text-right">Kalan Yıllık İzin</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium">{emp.fullName}</TableCell>
                      <TableCell>{emp.title ?? "—"}</TableCell>
                      <TableCell className="font-mono text-xs">{emp.hireDate}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={emp.netSalary} />
                      </TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{emp.remainingLeaveDays} Gün</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="payments" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Maaş / Avans / Prim Ödemesi</CardTitle>
              <CardDescription>Ödeme kaydedildiğinde seçili kasa veya banka bakiyesi otomatik düşülür.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onAddPayment} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Select value={payEmpId} onValueChange={setPayEmpId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Personel" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={payType} onValueChange={(v) => setPayType(v as EmployeePaymentType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="SALARY">Maaş</SelectItem>
                    <SelectItem value="ADVANCE">Avans</SelectItem>
                    <SelectItem value="BONUS">Prim</SelectItem>
                  </SelectContent>
                </Select>
                <Input
                  type="number"
                  step="0.01"
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  placeholder="Tutar"
                  required
                />
                <Input type="date" value={payDate} onChange={(e) => setPayDate(e.target.value)} required />
                <Select value={payMethod} onValueChange={(v) => setPayMethod(v as "CASH" | "EFT_WIRE" | "CREDIT_CARD")}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="EFT_WIRE">EFT / Havale</SelectItem>
                    <SelectItem value="CASH">Nakit (Kasa)</SelectItem>
                    <SelectItem value="CREDIT_CARD">Kredi Kartı</SelectItem>
                  </SelectContent>
                </Select>
                {payMethod === "CASH" ? (
                  <Select value={payCashId} onValueChange={setPayCashId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Kasa" />
                    </SelectTrigger>
                    <SelectContent>
                      {cashRegisters.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Select value={payBankId} onValueChange={setPayBankId}>
                    <SelectTrigger>
                      <SelectValue placeholder="Banka" />
                    </SelectTrigger>
                    <SelectContent>
                      {bankAccounts.map((b) => (
                        <SelectItem key={b.id} value={b.id}>
                          {b.bankName}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
                <Button type="submit" disabled={isPending} className="md:col-span-6">
                  Ödemeyi Kaydet
                </Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Personel Ödeme Geçmişi</CardTitle>
            </CardHeader>
            <CardContent>
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead>
                    <TableHead>Personel</TableHead>
                    <TableHead>Tür</TableHead>
                    <TableHead>Yöntem</TableHead>
                    <TableHead className="text-right">Tutar</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {payments.map((p) => (
                    <TableRow key={p.id}>
                      <TableCell className="font-mono text-xs">{p.paymentDate}</TableCell>
                      <TableCell className="font-medium">{p.employeeName}</TableCell>
                      <TableCell>
                        <StatusBadge label={p.type} tone="info" />
                      </TableCell>
                      <TableCell>{p.method}</TableCell>
                      <TableCell className="text-right">
                        <MoneyText amount={p.amount} />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="attendance" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Tek Tuşla Toplu Günlük Yoklama</CardTitle>
              <CardDescription>
                Tüm aktif personel için seçilen günün çalışma / mesai kaydını tek seferde işleyin.
              </CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={onBulkAttendance} className="grid grid-cols-1 gap-3 md:grid-cols-5">
                <div className="space-y-1">
                  <Label className="text-xs">Yoklama Tarihi</Label>
                  <Input type="date" value={attDate} onChange={(e) => setAttDate(e.target.value)} required />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Durum</Label>
                  <Select value={attStatus} onValueChange={(v) => setAttStatus(v as AttendanceStatus)}>
                    <SelectTrigger>
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="WORKED">Çalıştı</SelectItem>
                      <SelectItem value="HOLIDAY">Resmi Tatil</SelectItem>
                      <SelectItem value="ANNUAL_LEAVE">Yıllık İzinli</SelectItem>
                      <SelectItem value="SICK_LEAVE">Raporlu</SelectItem>
                      <SelectItem value="ABSENT">Devamsız / Eksik Gün</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Normal Saat</Label>
                  <Input type="number" step="0.5" value={attHours} onChange={(e) => setAttHours(e.target.value)} />
                </div>
                <div className="space-y-1">
                  <Label className="text-xs">Fazla Mesai (Saat)</Label>
                  <Input
                    type="number"
                    step="0.5"
                    value={attOvertime}
                    onChange={(e) => setAttOvertime(e.target.value)}
                  />
                </div>
                <div className="flex items-end">
                  <Button type="submit" disabled={isPending || employees.length === 0} className="w-full">
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    Toplu Yoklama Al
                  </Button>
                </div>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <CardTitle>Aylık Puantaj Çizelgesi (1–31)</CardTitle>
                <CardDescription>Ç: Çalıştı • T: Tatil • İ: İzinli • R: Raporlu • E: Eksik Gün</CardDescription>
              </div>
              <Input
                type="month"
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-44"
              />
            </CardHeader>
            <CardContent className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Personel</TableHead>
                    {daysInGrid.map((d) => (
                      <TableHead key={`h-${d}`} className="px-1 text-center font-mono text-[length:var(--fs-caption)]">
                        {d}
                      </TableHead>
                    ))}
                    <TableHead className="text-right">Saat</TableHead>
                    <TableHead className="text-right">Mesai</TableHead>
                    <TableHead className="text-right">Eksik</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {monthlySummary.map(({ emp, dayMap, totalHours, totalOvertime, absentDays }) => (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium whitespace-nowrap">{emp.fullName}</TableCell>
                      {daysInGrid.map((d) => {
                        const rec = dayMap.get(d);
                        const meta = rec ? ATTENDANCE_SHORT[rec.status] : null;
                        return (
                          <TableCell
                            key={`${emp.id}-${d}`}
                            className="px-1 text-center font-mono text-[length:var(--fs-caption)]"
                          >
                            {meta ? meta.code : "·"}
                          </TableCell>
                        );
                      })}
                      <TableCell className="text-right font-mono tabular-nums">{totalHours}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{totalOvertime}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{absentDays}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="leaves" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Yıllık İzin Bakiyeleri & İzin Girişi</CardTitle>
              <CardDescription>
                Hak edilen izin (kıdeme göre), devir, kullanılan ve kalan izin günlerini yönetin.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form onSubmit={onAddLeave} className="grid grid-cols-1 gap-3 md:grid-cols-6">
                <Select value={leaveEmpId} onValueChange={setLeaveEmpId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Personel" />
                  </SelectTrigger>
                  <SelectContent>
                    {employees.map((e) => (
                      <SelectItem key={e.id} value={e.id}>
                        {e.fullName}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select value={leaveType} onValueChange={(v) => setLeaveType(v as LeaveType)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ANNUAL">Yıllık İzin</SelectItem>
                    <SelectItem value="SICK">Hastalık / Rapor</SelectItem>
                    <SelectItem value="EXCUSE">Mazeret İzni</SelectItem>
                    <SelectItem value="UNPAID">Ücretsiz İzin</SelectItem>
                  </SelectContent>
                </Select>
                <Input type="date" value={leaveStart} onChange={(e) => setLeaveStart(e.target.value)} required />
                <Input type="date" value={leaveEnd} onChange={(e) => setLeaveEnd(e.target.value)} required />
                <Input
                  type="number"
                  step="0.5"
                  value={leaveDays}
                  onChange={(e) => setLeaveDays(e.target.value)}
                  placeholder="Gün"
                  required
                />
                <Button type="submit" disabled={isPending}>
                  İzni Kaydet
                </Button>
              </form>

              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Personel</TableHead>
                    <TableHead className="text-right">Hak Edilen</TableHead>
                    <TableHead className="text-right">Devir</TableHead>
                    <TableHead className="text-right">Kullanılan</TableHead>
                    <TableHead className="text-right">Kalan Bakiye</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {employees.map((emp) => (
                    <TableRow key={emp.id}>
                      <TableCell className="font-medium">{emp.fullName}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{emp.entitledDays}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{emp.carryOverDays}</TableCell>
                      <TableCell className="text-right font-mono tabular-nums">{emp.usedAnnualDays}</TableCell>
                      <TableCell className="text-right">
                        <StatusBadge
                          label={`${emp.remainingLeaveDays} Gün`}
                          tone={emp.remainingLeaveDays > 0 ? "success" : "warning"}
                        />
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>

              {leaves.length > 0 ? (
                <div className="border-border space-y-2 border-t pt-3">
                  <Typography variant="label">Son İzin Hareketleri</Typography>
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Personel</TableHead>
                        <TableHead>Tür</TableHead>
                        <TableHead>Tarih Aralığı</TableHead>
                        <TableHead className="text-right">Gün</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {leaves.map((l) => (
                        <TableRow key={l.id}>
                          <TableCell>{l.employeeName}</TableCell>
                          <TableCell>
                            <StatusBadge label={l.leaveType} tone="info" />
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            {l.startDate} — {l.endDate}
                          </TableCell>
                          <TableCell className="text-right font-mono tabular-nums">{l.daysCount}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              ) : null}
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
}
