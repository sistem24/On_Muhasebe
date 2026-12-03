"use client";

import { useState, useTransition } from "react";

import { Loader2, Plus, ShieldCheck } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { PERMISSION_CATALOG } from "@/lib/rbac";

import { createRoleAction, toggleRolePermissionAction } from "./actions";

export interface TenantRoleRow {
  id: string;
  name: string;
  description: string | null;
  isSystem: boolean;
  userCount: number;
  permissionCodes: string[];
}

interface RbacManagerProps {
  roles: TenantRoleRow[];
  dbReady: boolean;
}

export function RbacManager({ roles, dbReady }: RbacManagerProps) {
  const [isPending, startTransition] = useTransition();
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [selectedCodes, setSelectedCodes] = useState<string[]>(["dashboard:read"]);

  function handleCreateRole(e: React.FormEvent) {
    e.preventDefault();
    if (!dbReady) {
      toast.info("Önizleme modunda rol oluşturulamaz.");
      return;
    }

    startTransition(async () => {
      const res = await createRoleAction({
        name,
        description,
        permissionCodes: selectedCodes,
      });
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Rol oluşturuldu.");
      setOpen(false);
      setName("");
      setDescription("");
      setSelectedCodes(["dashboard:read"]);
    });
  }

  function handlePermissionToggle(roleId: string, code: string, enabled: boolean) {
    if (!dbReady) {
      toast.info("Önizleme modunda yetki güncellenemez.");
      return;
    }
    startTransition(async () => {
      const res = await toggleRolePermissionAction(roleId, code, enabled);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Yetki güncellendi.");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Roller & Yetkiler (RBAC)"
        description="Modül bazlı erişim yetkilerini firma rolleri üzerinden yönetin."
        badge={<StatusBadge label={dbReady ? "Canlı RBAC" : "Önizleme Modu"} tone={dbReady ? "success" : "warning"} />}
        actions={
          <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
              <Button size="sm">
                <Plus className="size-4" />
                Yeni Rol Ekle
              </Button>
            </DialogTrigger>
            <DialogContent className="max-h-[85dvh] overflow-y-auto sm:max-w-lg">
              <DialogHeader className="pr-6">
                <DialogTitle>Yeni Rol Oluştur</DialogTitle>
                <DialogDescription>Rol adı ve erişebileceği modül yetkilerini belirleyin.</DialogDescription>
              </DialogHeader>
              <form onSubmit={handleCreateRole} className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="role-name">Rol Adı</Label>
                  <Input
                    id="role-name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Örn: Ön Muhasebe Uzmanı"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="role-desc">Açıklama</Label>
                  <Input
                    id="role-desc"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Kısa görev tanımı"
                  />
                </div>
                <div className="space-y-2">
                  <Label>Modül Yetkileri</Label>
                  <div className="border-border grid max-h-56 grid-cols-1 gap-2 overflow-y-auto rounded-md border p-3">
                    {PERMISSION_CATALOG.map((perm) => {
                      const checked = selectedCodes.includes(perm.code);
                      const permId = `perm-${perm.code}`;
                      return (
                        <div key={perm.code} className="text-caption flex items-start gap-2">
                          <Checkbox
                            id={permId}
                            checked={checked}
                            onCheckedChange={(state) => {
                              setSelectedCodes((prev) =>
                                state ? [...prev, perm.code] : prev.filter((item) => item !== perm.code),
                              );
                            }}
                          />
                          <label htmlFor={permId} className="cursor-pointer">
                            <span className="text-foreground font-medium">{perm.code}</span>
                            <span className="text-muted-foreground block">{perm.description}</span>
                          </label>
                        </div>
                      );
                    })}
                  </div>
                </div>
                <DialogFooter>
                  <Button type="submit" disabled={isPending}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : null}
                    Kaydet
                  </Button>
                </DialogFooter>
              </form>
            </DialogContent>
          </Dialog>
        }
      />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <ShieldCheck className="text-primary size-4" />
            Yetki Matrisi
          </CardTitle>
          <CardDescription>Her rol için izin verilen operasyonları işaretleyin.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Rol</TableHead>
                <TableHead>Tip</TableHead>
                <TableHead>Kullanıcı</TableHead>
                {PERMISSION_CATALOG.map((perm) => (
                  <TableHead key={perm.code} className="text-caption text-center">
                    {perm.module}
                  </TableHead>
                ))}
              </TableRow>
            </TableHeader>
            <TableBody>
              {roles.map((role) => (
                <TableRow key={role.id}>
                  <TableCell>
                    <Typography variant="label" className="block">
                      {role.name}
                    </Typography>
                    {role.description ? <Typography variant="caption">{role.description}</Typography> : null}
                  </TableCell>
                  <TableCell>
                    <StatusBadge label={role.isSystem ? "Sistem" : "Özel"} tone={role.isSystem ? "info" : "muted"} />
                  </TableCell>
                  <TableCell className="font-mono tabular-nums">{role.userCount}</TableCell>
                  {PERMISSION_CATALOG.map((perm) => {
                    const has = role.permissionCodes.includes(perm.code);
                    return (
                      <TableCell key={perm.code} className="text-center">
                        <Checkbox
                          checked={has}
                          disabled={role.isSystem || isPending}
                          onCheckedChange={(checked) => handlePermissionToggle(role.id, perm.code, Boolean(checked))}
                          aria-label={`${role.name} - ${perm.code}`}
                        />
                      </TableCell>
                    );
                  })}
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
