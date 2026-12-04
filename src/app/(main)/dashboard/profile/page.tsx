import { headers } from "next/headers";

import type { Metadata } from "next";

import { APP_CONFIG } from "@/config/app-config";
import { auth } from "@/lib/auth";
import { prisma, prismaUnscoped } from "@/lib/prisma";
import { requireTenantContext } from "@/lib/tenant-context";

import { ProfileView } from "./_components/profile-view";

export const metadata: Metadata = {
  title: `Profilim | ${APP_CONFIG.name}`,
  description: "Hesap bilgileriniz, şifreniz ve açık oturumlarınız.",
  robots: { index: false },
};

const fmtDateTime = (d: Date) =>
  new Intl.DateTimeFormat("tr-TR", { dateStyle: "medium", timeStyle: "short" }).format(d);

/** Tarayıcı bilgisinden okunabilir kısa bir cihaz etiketi. */
function describeAgent(ua: string | null): string {
  if (!ua) return "Bilinmeyen cihaz";
  let browser = "Tarayıcı";
  if (ua.includes("Edg/")) browser = "Edge";
  else if (ua.includes("Chrome/")) browser = "Chrome";
  else if (ua.includes("Firefox/")) browser = "Firefox";
  else if (ua.includes("Safari/")) browser = "Safari";
  let os = "";
  if (ua.includes("Windows")) os = "Windows";
  else if (ua.includes("Android")) os = "Android";
  else if (ua.includes("iPhone") || ua.includes("iPad")) os = "iOS";
  else if (ua.includes("Mac OS")) os = "macOS";
  else if (ua.includes("Linux")) os = "Linux";
  return os ? `${browser} · ${os}` : browser;
}

function describeIp(ip: string | null): string {
  if (!ip) return "—";
  const isLoopback = ip === "::1" || ip.startsWith("127.") || /^[0:]+1?$/.test(ip);
  return isLoopback ? "Yerel" : ip;
}

export default async function ProfilePage() {
  // Her kullanıcı kendi profilini görür; ek izin gerekmez.
  const ctx = await requireTenantContext();
  const current = await auth.api.getSession({ headers: await headers() });

  const [user, sessions] = await Promise.all([
    // tenant-scope-scan: ok — oturum kullanıcısının kendi kaydı
    prisma.user.findUnique({
      where: { id: ctx.user.id },
      select: {
        name: true,
        email: true,
        emailVerified: true,
        createdAt: true,
        legalAcceptedAt: true,
        legalVersion: true,
      },
    }),
    prismaUnscoped.session.findMany({
      where: { userId: ctx.user.id, expiresAt: { gt: new Date() } },
      select: { id: true, createdAt: true, updatedAt: true, ipAddress: true, userAgent: true },
      orderBy: { updatedAt: "desc" },
    }),
  ]);

  return (
    <ProfileView
      user={{
        name: user?.name ?? ctx.user.name,
        email: user?.email ?? ctx.user.email,
        emailVerified: user?.emailVerified ?? false,
        memberSince: user ? fmtDateTime(user.createdAt) : "",
        roleName: ctx.user.roleName,
        tenantName: ctx.tenant.name,
        legalAcceptedAt: user?.legalAcceptedAt ? fmtDateTime(user.legalAcceptedAt) : null,
        legalVersion: user?.legalVersion ?? null,
      }}
      sessions={sessions.map((s) => ({
        id: s.id,
        device: describeAgent(s.userAgent),
        ipAddress: describeIp(s.ipAddress),
        lastActive: fmtDateTime(s.updatedAt),
        isCurrent: s.id === current?.session.id,
      }))}
    />
  );
}
