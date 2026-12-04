import Link from "next/link";

import { Filter } from "lucide-react";

import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { NativeSelect, NativeSelectOption } from "@/components/ui/native-select";

import { type AuditFilters, moduleLabel } from "./audit-data";

interface AuditFiltersFormProps {
  filters: AuditFilters;
  modules: string[];
  users: { id: string; name: string }[];
}

/** JavaScript gerektirmeyen GET formu: filtreler adres çubuğunda tutulur, paylaşılabilir ve geri tuşuyla çalışır. */
export function AuditFiltersForm({ filters, modules, users }: AuditFiltersFormProps) {
  return (
    <Card>
      <CardContent>
        <form method="get" action="/dashboard/audit" className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-6">
          <Field className="gap-1.5 lg:col-span-2">
            <FieldLabel htmlFor="audit-modul">Modül</FieldLabel>
            <NativeSelect id="audit-modul" name="modul" defaultValue={filters.modul ?? ""} className="w-full">
              <NativeSelectOption value="">Tümü</NativeSelectOption>
              {modules.map((m) => (
                <NativeSelectOption key={m} value={m}>
                  {moduleLabel(m)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="audit-kullanici">Kullanıcı</FieldLabel>
            <NativeSelect
              id="audit-kullanici"
              name="kullanici"
              defaultValue={filters.kullanici ?? ""}
              className="w-full"
            >
              <NativeSelectOption value="">Tümü</NativeSelectOption>
              {users.map((u) => (
                <NativeSelectOption key={u.id} value={u.id}>
                  {u.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="audit-islem">İşlem</FieldLabel>
            <NativeSelect id="audit-islem" name="islem" defaultValue={filters.islem ?? ""} className="w-full">
              <NativeSelectOption value="">Tümü</NativeSelectOption>
              <NativeSelectOption value="CREATE">Oluşturma</NativeSelectOption>
              <NativeSelectOption value="UPDATE">Güncelleme</NativeSelectOption>
              <NativeSelectOption value="DELETE">Silme</NativeSelectOption>
            </NativeSelect>
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="audit-baslangic">Başlangıç</FieldLabel>
            <Input id="audit-baslangic" name="baslangic" type="date" defaultValue={filters.baslangic ?? ""} />
          </Field>
          <Field className="gap-1.5">
            <FieldLabel htmlFor="audit-bitis">Bitiş</FieldLabel>
            <Input id="audit-bitis" name="bitis" type="date" defaultValue={filters.bitis ?? ""} />
          </Field>
          <div className="flex items-end gap-2 sm:col-span-2 lg:col-span-6 lg:justify-end">
            <Button asChild variant="ghost">
              <Link href="/dashboard/audit">Temizle</Link>
            </Button>
            <Button type="submit">
              <Filter className="size-4" />
              Süz
            </Button>
          </div>
        </form>
      </CardContent>
    </Card>
  );
}
