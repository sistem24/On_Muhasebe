"use client";

import { useState, useTransition } from "react";

import { useRouter } from "next/navigation";

import { KeyRound, Loader2, LogOut, Save } from "lucide-react";
import { toast } from "sonner";

import { PageHeader } from "@/components/shared/page-header";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { authClient } from "@/lib/auth-client";
import { authErrorMessage } from "@/lib/auth-errors";
import { getInitials } from "@/lib/utils";

import { PrivacyCard } from "./privacy-card";

interface ProfileViewProps {
  user: {
    name: string;
    email: string;
    emailVerified: boolean;
    memberSince: string;
    roleName: string;
    tenantName: string;
    legalAcceptedAt: string | null;
    legalVersion: string | null;
  };
  sessions: { id: string; device: string; ipAddress: string; lastActive: string; isCurrent: boolean }[];
}

export function ProfileView({ user, sessions }: ProfileViewProps) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(user.name);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  function onSaveName(e: React.FormEvent) {
    e.preventDefault();
    if (name.trim().length < 2) {
      toast.error("Ad soyad en az 2 karakter olmalıdır.");
      return;
    }
    startTransition(async () => {
      const res = await authClient.updateUser({ name: name.trim() });
      if (res.error) {
        toast.error(authErrorMessage(res.error, "Ad güncellenemedi."));
        return;
      }
      toast.success("Adınız güncellendi.");
      router.refresh();
    });
  }

  function onChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("Yeni şifre en az 8 karakter olmalıdır.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("Yeni şifreler eşleşmiyor.");
      return;
    }
    startTransition(async () => {
      const res = await authClient.changePassword({ currentPassword, newPassword, revokeOtherSessions: true });
      if (res.error) {
        toast.error(authErrorMessage(res.error, "Şifre değiştirilemedi. Mevcut şifrenizi kontrol edin."));
        return;
      }
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      toast.success("Şifreniz değiştirildi; diğer cihazlardaki oturumlar kapatıldı.");
      router.refresh();
    });
  }

  function onRevokeOthers() {
    startTransition(async () => {
      const res = await authClient.revokeOtherSessions();
      if (res.error) {
        toast.error(authErrorMessage(res.error, "Oturumlar kapatılamadı."));
        return;
      }
      toast.success("Diğer cihazlardaki oturumlar kapatıldı.");
      router.refresh();
    });
  }

  const otherSessions = sessions.filter((s) => !s.isCurrent).length;

  return (
    <div className="flex flex-col gap-[var(--page-gap)]">
      <PageHeader title="Profilim" description="Hesap bilgileriniz, şifreniz ve açık oturumlarınız." />

      <Card>
        <CardContent className="flex flex-col gap-4 sm:flex-row sm:items-center">
          <Avatar className="size-16">
            <AvatarFallback className="text-section-title">{getInitials(user.name).slice(0, 2)}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1 space-y-1">
            <Typography as="h2" variant="sectionTitle" className="truncate">
              {user.name}
            </Typography>
            <Typography variant="muted" className="truncate">
              {user.email}
            </Typography>
            <div className="flex flex-wrap gap-2 pt-1">
              <StatusBadge label={user.roleName} tone="info" />
              <StatusBadge label={user.tenantName} tone="muted" />
              <StatusBadge
                label={user.emailVerified ? "E-posta doğrulandı" : "E-posta doğrulanmadı"}
                tone={user.emailVerified ? "success" : "warning"}
              />
            </div>
          </div>
          {user.memberSince ? (
            <Typography variant="caption" className="sm:text-right">
              Üyelik: {user.memberSince}
            </Typography>
          ) : null}
        </CardContent>
      </Card>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Kişisel Bilgiler</CardTitle>
            <CardDescription>
              E-posta adresi giriş kimliğinizdir; değiştirmek için firma yöneticinize başvurun.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onSaveName}>
              <FieldGroup className="gap-3.5">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="profile-name">Ad Soyad</FieldLabel>
                  <Input id="profile-name" value={name} onChange={(e) => setName(e.target.value)} autoComplete="name" />
                </Field>
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="profile-email">E-Posta</FieldLabel>
                  <Input id="profile-email" value={user.email} disabled readOnly />
                </Field>
                <div className="flex justify-end">
                  <Button type="submit" disabled={isPending || name.trim() === user.name}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
                    Kaydet
                  </Button>
                </div>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Şifre Değiştir</CardTitle>
            <CardDescription>Şifre değişince diğer cihazlardaki oturumlarınız kapatılır.</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={onChangePassword}>
              <FieldGroup className="gap-3.5">
                <Field className="gap-1.5">
                  <FieldLabel htmlFor="profile-current-password">Mevcut Şifre</FieldLabel>
                  <Input
                    id="profile-current-password"
                    type="password"
                    autoComplete="current-password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </Field>
                <div className="grid gap-3.5 sm:grid-cols-2">
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="profile-new-password">Yeni Şifre</FieldLabel>
                    <Input
                      id="profile-new-password"
                      type="password"
                      autoComplete="new-password"
                      placeholder="En az 8 karakter"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                    />
                  </Field>
                  <Field className="gap-1.5">
                    <FieldLabel htmlFor="profile-confirm-password">Yeni Şifre Tekrarı</FieldLabel>
                    <Input
                      id="profile-confirm-password"
                      type="password"
                      autoComplete="new-password"
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                    />
                  </Field>
                </div>
                <div className="flex justify-end">
                  <Button type="submit" disabled={isPending || !currentPassword || !newPassword}>
                    {isPending ? <Loader2 className="size-4 animate-spin" /> : <KeyRound className="size-4" />}
                    Şifreyi Değiştir
                  </Button>
                </div>
              </FieldGroup>
            </form>
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle>Açık Oturumlar</CardTitle>
            <CardDescription>Hesabınıza giriş yapılmış cihazlar.</CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={onRevokeOthers} disabled={isPending || otherSessions === 0}>
            <LogOut className="size-4" />
            Diğer oturumları kapat ({otherSessions})
          </Button>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cihaz</TableHead>
                <TableHead>IP Adresi</TableHead>
                <TableHead>Son Etkinlik</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sessions.map((s) => (
                <TableRow key={s.id}>
                  <TableCell className="font-medium">{s.device}</TableCell>
                  <TableCell className="text-caption font-mono">{s.ipAddress}</TableCell>
                  <TableCell className="text-muted-foreground text-caption">{s.lastActive}</TableCell>
                  <TableCell className="text-right">
                    {s.isCurrent ? <StatusBadge label="Bu cihaz" tone="success" /> : null}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <PrivacyCard legalAcceptedAt={user.legalAcceptedAt} legalVersion={user.legalVersion} />
    </div>
  );
}
