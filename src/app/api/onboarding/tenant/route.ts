import { headers } from "next/headers";
import { NextResponse } from "next/server";

import { z } from "zod";

import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { provisionTenantForUser } from "@/lib/tenant-provisioning";

const bodySchema = z.object({
  companyName: z.string().min(2, "Firma adı en az 2 karakter olmalıdır."),
  taxNumber: z.string().optional(),
  phone: z.string().optional(),
  address: z.string().optional(),
});

export async function POST(req: Request) {
  try {
    const session = await auth.api.getSession({ headers: await headers() });
    if (!session?.user) {
      return NextResponse.json({ error: "Oturum bulunamadı." }, { status: 401 });
    }

    const existingUser = await prisma.user.findUnique({
      where: { id: session.user.id },
      select: { tenantId: true },
    });

    if (existingUser?.tenantId) {
      return NextResponse.json({ error: "Kullanıcı zaten bir firmaya bağlı." }, { status: 409 });
    }

    const json = (await req.json()) as unknown;
    const parsed = bodySchema.safeParse(json);
    if (!parsed.success) {
      return NextResponse.json({ error: parsed.error.issues[0]?.message ?? "Geçersiz veri." }, { status: 400 });
    }

    const tenant = await provisionTenantForUser({
      userId: session.user.id,
      companyName: parsed.data.companyName,
      taxNumber: parsed.data.taxNumber,
      phone: parsed.data.phone,
      address: parsed.data.address,
    });

    return NextResponse.json({ tenantId: tenant.id, name: tenant.name }, { status: 201 });
  } catch (error) {
    console.error("Tenant onboarding error:", error);
    return NextResponse.json({ error: "Firma kurulumu sırasında bir hata oluştu." }, { status: 500 });
  }
}
