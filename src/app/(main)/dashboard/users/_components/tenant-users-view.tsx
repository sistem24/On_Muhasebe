"use client";

import { useTransition } from "react";

import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

import { resendInviteAction, toggleUserStatusAction, updateUserRoleAction } from "./actions";
import { InviteUserDialog } from "./invite-user-dialog";

export interface TenantUserRow {
  id: string;
  name: string;
  email: string;
  roleId: string | null;
  roleName: string;
  isActive: boolean;
  /** Davet edildi ama şifresini henüz belirlemedi. */
  pendingInvite: boolean;
  createdAt: string;
}

export interface RoleOption {
  id: string;
  name: string;
}

interface TenantUsersViewProps {
  users: TenantUserRow[];
  roles: RoleOption[];
  currentUserId: string;
}

export function TenantUsersView({ users, roles, currentUserId }: TenantUsersViewProps) {
  const [isPending, startTransition] = useTransition();

  function handleRoleChange(userId: string, roleId: string) {
    startTransition(async () => {
      const res = await updateUserRoleAction(userId, roleId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Kullanıcı rolü güncellendi.");
    });
  }

  function handleStatusToggle(userId: string, active: boolean) {
    startTransition(async () => {
      const res = await toggleUserStatusAction(userId, active);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Kullanıcı durumu güncellendi.");
    });
  }

  function handleResendInvite(userId: string) {
    startTransition(async () => {
      const res = await resendInviteAction(userId);
      if (!res.ok) {
        toast.error(res.error);
        return;
      }
      toast.success("Davet bağlantısı yeniden gönderildi.");
    });
  }

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader
        title="Kullanıcı Yönetimi"
        description="Aktif firmanıza bağlı kullanıcıları, rol atamalarını ve hesap durumlarını yönetin."
        badge={<StatusBadge label={`${users.length} Kullanıcı`} tone="info" />}
        actions={<InviteUserDialog roles={roles} />}
      />

      <Card>
        <CardHeader>
          <CardTitle>Firma Kullanıcıları</CardTitle>
          <CardDescription>Yalnızca firmanıza bağlı kullanıcılar listelenir.</CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad Soyad</TableHead>
                <TableHead>E-Posta</TableHead>
                <TableHead>Rol</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Kayıt Tarihi</TableHead>
                <TableHead className="text-right">Aktif</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {users.map((user) => (
                <TableRow key={user.id}>
                  <TableCell>
                    <Typography variant="label">{user.name}</Typography>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{user.email}</TableCell>
                  <TableCell>
                    <Select
                      value={user.roleId ?? ""}
                      disabled={isPending || roles.length === 0}
                      onValueChange={(value) => handleRoleChange(user.id, value)}
                    >
                      <SelectTrigger size="sm" className="text-caption w-48">
                        <SelectValue placeholder={user.roleName} />
                      </SelectTrigger>
                      <SelectContent>
                        {roles.map((role) => (
                          <SelectItem key={role.id} value={role.id} className="text-caption">
                            {role.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </TableCell>
                  <TableCell>
                    {user.pendingInvite ? (
                      <div className="flex items-center gap-2">
                        <StatusBadge label="Davet bekliyor" tone="warning" />
                        <Button
                          variant="link"
                          size="sm"
                          className="text-caption h-auto p-0"
                          disabled={isPending}
                          onClick={() => handleResendInvite(user.id)}
                        >
                          Yeniden gönder
                        </Button>
                      </div>
                    ) : (
                      <StatusBadge
                        label={user.isActive ? "Aktif" : "Pasif"}
                        tone={user.isActive ? "success" : "muted"}
                      />
                    )}
                  </TableCell>
                  <TableCell className="text-caption font-mono whitespace-nowrap">{user.createdAt}</TableCell>
                  <TableCell className="text-right">
                    <Switch
                      checked={user.isActive}
                      disabled={isPending || user.id === currentUserId}
                      onCheckedChange={(checked) => handleStatusToggle(user.id, checked)}
                      aria-label={`${user.name} hesap durumu`}
                    />
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  );
}
