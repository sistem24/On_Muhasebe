"use client";

import { useState, useTransition } from "react";

import { CalendarDays, Clock, Loader2, Plus, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { createHolidayAction, deleteHolidayAction, updateWorkScheduleAction } from "./actions";

const DAYS = [
  { code: "MON", label: "Pazartesi" },
  { code: "TUE", label: "Salı" },
  { code: "WED", label: "Çarşamba" },
  { code: "THU", label: "Perşembe" },
  { code: "FRI", label: "Cuma" },
  { code: "SAT", label: "Cumartesi" },
  { code: "SUN", label: "Pazar" },
] as const;

export interface HolidayRow {
  id: string;
  date: string;
  name: string;
  isFullDay: boolean;
}

interface WorkCalendarWorkspaceProps {
  dbReady: boolean;
  schedule: {
    workDays: string[];
    dailyHours: number;
    breakMinutes: number;
    overtimeMultiplier: number;
  };
  holidays: HolidayRow[];
}

export function WorkCalendarWorkspace({ dbReady, schedule, holidays }: WorkCalendarWorkspaceProps) {
  const [isPending, startTransition] = useTransition();

  const [workDays, setWorkDays] = useState<string[]>(schedule.workDays);
  const [dailyHours, setDailyHours] = useState(String(schedule.dailyHours));
  const [breakMinutes, setBreakMinutes] = useState(String(schedule.breakMinutes));
  const [overtimeMultiplier, setOvertimeMultiplier] = useState(String(schedule.overtimeMultiplier));

  const [holidayDate, setHolidayDate] = useState(new Date().toISOString().slice(0, 10));
  const [holidayName, setHolidayName] = useState("");
  const [isFullDay, setIsFullDay] = useState(true);

  function guardPreview(): boolean {
    if (!dbReady) {
      toast.info("Önizleme modunda veritabanı kaydı yapılmaz.");
      return false;
    }
    return true;
  }

  function onSaveSchedule(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await updateWorkScheduleAction({
        workDays,
        dailyHours: Number(dailyHours),
        breakMinutes: Number(breakMinutes),
        overtimeMultiplier: Number(overtimeMultiplier),
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Çalışma takvimi güncellendi.");
    });
  }

  function onAddHoliday(e: React.FormEvent) {
    e.preventDefault();
    if (!guardPreview()) return;
    startTransition(async () => {
      const res = await createHolidayAction({
        date: holidayDate,
        name: holidayName,
        isFullDay,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Resmi tatil eklendi.");
      setHolidayName("");
    });
  }

  function onDeleteHoliday(id: string) {
    if (!guardPreview()) return;
    startTransition(async () => {
      await deleteHolidayAction(id);
      toast.success("Tatil kaydı silindi.");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Çalışma Takvimi & Resmi Tatiller"
        description="Haftalık normal mesai günleri, günlük saat, mola süresi, fazla mesai katsayısı ve resmi tatil takvimi."
        badge={<StatusBadge label={dbReady ? `${holidays.length} Tatil Günü` : "Önizleme Modu"} tone="info" />}
      />

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Clock className="text-primary size-4" />
              Mesai ve Fazla Mesai Tarifesi
            </CardTitle>
            <CardDescription>Puantaj ve maaş hesaplamalarında baz alınan çalışma kuralları.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSaveSchedule} className="space-y-4">
              <div className="space-y-2">
                <Label>Çalışma Günleri</Label>
                <div className="grid grid-cols-2 gap-2">
                  {DAYS.map((day) => {
                    const checked = workDays.includes(day.code);
                    const id = `workday-${day.code}`;
                    return (
                      <div key={day.code} className="text-caption flex items-center gap-2">
                        <Checkbox
                          id={id}
                          checked={checked}
                          onCheckedChange={(state) =>
                            setWorkDays((prev) =>
                              state ? [...new Set([...prev, day.code])] : prev.filter((item) => item !== day.code),
                            )
                          }
                        />
                        <label htmlFor={id} className="cursor-pointer">
                          {day.label}
                        </label>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1">
                <Label>Günlük Normal Mesai (Saat)</Label>
                <Input type="number" step="0.5" value={dailyHours} onChange={(e) => setDailyHours(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Mola Süresi (Dakika)</Label>
                <Input type="number" step="5" value={breakMinutes} onChange={(e) => setBreakMinutes(e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Fazla Mesai Katsayısı (Örn: 1.5x)</Label>
                <Input
                  type="number"
                  step="0.1"
                  value={overtimeMultiplier}
                  onChange={(e) => setOvertimeMultiplier(e.target.value)}
                />
              </div>

              <Button type="submit" disabled={isPending} className="w-full">
                {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                Takvimi Kaydet
              </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <CalendarDays className="text-primary size-4" />
              Resmi Tatil ve Özel Günler
            </CardTitle>
            <CardDescription>
              Toplu yoklama ve aylık puantajda otomatik tatil olarak dikkate alınan günler.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={onAddHoliday} className="grid grid-cols-1 gap-3 md:grid-cols-4">
              <Input type="date" value={holidayDate} onChange={(e) => setHolidayDate(e.target.value)} required />
              <Input
                placeholder="Resmi tatil / özel gün adı"
                value={holidayName}
                onChange={(e) => setHolidayName(e.target.value)}
                className="md:col-span-2"
                required
              />
              <div className="border-border flex items-center justify-between gap-2 rounded-md border px-3">
                <Label htmlFor="full-day-switch" className="text-caption">
                  Tam Gün
                </Label>
                <Switch id="full-day-switch" checked={isFullDay} onCheckedChange={setIsFullDay} />
              </div>
              <Button type="submit" disabled={isPending} className="md:col-span-4">
                <Plus className="size-4" />
                Tatil Günü Ekle
              </Button>
            </form>

            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Tarih</TableHead>
                  <TableHead>Tatil / Özel Gün</TableHead>
                  <TableHead>Kapsam</TableHead>
                  <TableHead className="text-right">Sil</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {holidays.map((h) => (
                  <TableRow key={h.id}>
                    <TableCell className="text-caption font-mono">{h.date}</TableCell>
                    <TableCell className="font-medium">{h.name}</TableCell>
                    <TableCell>
                      <StatusBadge label={h.isFullDay ? "Tam Gün" : "Yarım Gün"} tone="info" />
                    </TableCell>
                    <TableCell className="text-right">
                      <Button
                        type="button"
                        size="icon-sm"
                        variant="ghost"
                        disabled={isPending}
                        onClick={() => onDeleteHoliday(h.id)}
                        aria-label="Tatili sil"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
