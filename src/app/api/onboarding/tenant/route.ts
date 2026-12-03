import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { provisionTenantForUser, TenantAlreadyProvisionedError } from "@/lib/tenant-provisioning";
import { onboardingSchema } from "@/lib/validation/onboarding";

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 });
    }

    // tenant-scope-scan: ok — oturum kullanıcısının kendi kaydı
    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { tenantId: true },
    });
    if (existingUser?.tenantId) {
      return NextResponse.json({ error: "Kullanıcı zaten bir firmaya bağlı." }, { status: 409 });
    }

    const parsed = onboardingSchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz veri." }, { status: 400 });
    }

    const tenant = await provisionTenantForUser({ userId: session.user.id, ...parsed.data });
    return NextResponse.json({ tenantId: tenant.id, name: tenant.name }, { status: 201 });
  } catch (error) {
    if (error instanceof TenantAlreadyProvisionedError) {
      return NextResponse.json({ error: error.message }, { status: 409 });
    }
    console.error("Tenant onboarding error:", error);
    return NextResponse.json({ error: "Firma kurulumu sırasında bir hata oluştu." }, { status: 500 });
  }
}
