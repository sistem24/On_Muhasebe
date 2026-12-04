import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { APIError, createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";

import { APP_CONFIG } from "@/config/app-config";
import { LEGAL_ACCEPT_HEADER, LEGAL_ACCEPTANCE_ERROR_CODE, LEGAL_VERSION } from "@/config/legal";
import { recordAuthEvent } from "@/lib/audit";
import { isMailConfigured, sendMail } from "@/lib/email/mailer";
import { renderActionEmail } from "@/lib/email/templates";
import { env } from "@/lib/env";
import { prismaUnscoped } from "@/lib/prisma";

const DEV_ORIGINS = [
  "http://localhost:3000",
  "http://localhost:3001",
  "http://localhost:3002",
  "http://localhost:3003",
];

/**
 * E-posta doğrulaması: production'da her zaman, geliştirmede yalnızca gerçek bir e-posta servisi tanımlıysa.
 * (Geliştirmede servis yoksa bağlantılar sunucu konsoluna yazılır.)
 */
const requireEmailVerification = env.NODE_ENV === "production" || isMailConfigured();

async function deliver(to: string, subject: string, content: ReturnType<typeof renderActionEmail>) {
  const result = await sendMail({ to, subject, html: content.html, text: content.text });
  if (!result.ok) {
    console.error(`E-posta gönderilemedi (${subject}):`, result.error);
  }
}

export const auth = betterAuth({
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.NEXT_PUBLIC_APP_URL, ...(env.NODE_ENV === "development" ? DEV_ORIGINS : [])],
  database: prismaAdapter(prismaUnscoped, {
    provider: "postgresql",
  }),
  emailAndPassword: {
    enabled: true,
    autoSignIn: !requireEmailVerification,
    requireEmailVerification,
    minPasswordLength: 8,
    maxPasswordLength: 128,
    resetPasswordTokenExpiresIn: 60 * 60,
    revokeSessionsOnPasswordReset: true,
    onPasswordReset: async ({ user }) => {
      await recordAuthEvent(user.id, "Şifre e-posta bağlantısıyla belirlendi/sıfırlandı");
    },
    sendResetPassword: async ({ user, url }) => {
      // Davetler de bu akışı kullanır (bkz. inviteUserAction): geri dönüş adresinde `davet=1` bulunur.
      const isInvite = decodeURIComponent(url).includes("davet=1");
      await deliver(
        user.email,
        isInvite ? `${APP_CONFIG.name} hesabınız oluşturuldu` : "Şifre belirleme bağlantınız",
        renderActionEmail({
          title: isInvite ? "Ekibe davet edildiniz" : "Şifrenizi belirleyin",
          paragraphs: isInvite
            ? [
                `Merhaba ${user.name},`,
                `Firmanız sizi ${APP_CONFIG.name} hesabına ekledi. Giriş yapabilmek için bir şifre belirleyin. Bağlantı 1 saat geçerlidir; süresi dolarsa giriş ekranındaki "Şifremi unuttum" ile yenisini isteyebilirsiniz.`,
              ]
            : [`Merhaba ${user.name},`, "Hesabınız için şifre belirleme isteği aldık. Bağlantı 1 saat geçerlidir."],
          actionLabel: isInvite ? "Şifremi belirle ve giriş yap" : "Şifremi belirle",
          actionUrl: url,
          footnote: isInvite
            ? undefined
            : "Bu isteği siz yapmadıysanız bu e-postayı yok sayabilirsiniz; şifreniz değişmez.",
        }),
      );
    },
  },
  emailVerification: {
    sendOnSignUp: requireEmailVerification,
    autoSignInAfterVerification: true,
    expiresIn: 60 * 60 * 24,
    sendVerificationEmail: async ({ user, url }) => {
      await deliver(
        user.email,
        "E-posta adresinizi doğrulayın",
        renderActionEmail({
          title: "E-posta adresinizi doğrulayın",
          paragraphs: [`Merhaba ${user.name},`, "Hesabınızı etkinleştirmek için e-posta adresinizi doğrulayın."],
          actionLabel: "E-postamı doğrula",
          actionUrl: url,
          footnote: "Bağlantı 24 saat geçerlidir.",
        }),
      );
    },
  },
  rateLimit: {
    enabled: env.NODE_ENV === "production",
    storage: "memory",
    window: 60,
    max: 100,
    customRules: {
      "/sign-in/email": { window: 60, max: 5 },
      "/sign-up/email": { window: 300, max: 3 },
      "/request-password-reset": { window: 300, max: 3 },
      "/send-verification-email": { window: 300, max: 3 },
      "/reset-password": { window: 300, max: 5 },
    },
  },
  user: {
    additionalFields: {
      // input: false → istemci kayıt/güncelleme isteğiyle bu alanları ASLA set edemez (firma/rol ele geçirme koruması).
      tenantId: {
        type: "string",
        required: false,
        input: false,
      },
      roleId: {
        type: "string",
        required: false,
        input: false,
      },
      isActive: {
        type: "boolean",
        required: false,
        defaultValue: true,
        input: false,
      },
      legalAcceptedAt: {
        type: "date",
        required: false,
        input: false,
      },
      legalVersion: {
        type: "string",
        required: false,
        input: false,
      },
    },
  },
  databaseHooks: {
    user: {
      create: {
        // Kayıt formunda yasal metinlerin okunduğu beyanı (hooks.before'da zorunlu tutulur) kullanıcıya işlenir.
        before: async (user, context) => {
          if (context?.path !== "/sign-up/email") return;
          return { data: { ...user, legalAcceptedAt: new Date(), legalVersion: LEGAL_VERSION } };
        },
      },
    },
    session: {
      create: {
        // Pasifleştirilmiş kullanıcı yeni oturum açamaz.
        before: async (session) => {
          const user = await prismaUnscoped.user.findUnique({
            where: { id: session.userId },
            select: { isActive: true },
          });
          return user?.isActive === false ? false : undefined;
        },
        after: async (session) => {
          await recordAuthEvent(session.userId, "Oturum açıldı");
        },
      },
    },
  },
  hooks: {
    before: createAuthMiddleware(async (ctx) => {
      const accepted = ctx.headers?.get(LEGAL_ACCEPT_HEADER) === LEGAL_VERSION;
      if (ctx.path === "/sign-up/email" && !accepted) {
        throw new APIError("BAD_REQUEST", { code: LEGAL_ACCEPTANCE_ERROR_CODE, message: LEGAL_ACCEPTANCE_ERROR_CODE });
      }
      if (ctx.path === "/reset-password") {
        // Davetle gelen (henüz şifresi olmayan) kullanıcı şifre belirlerken metinleri onaylamak zorundadır.
        const token = typeof ctx.body?.token === "string" ? ctx.body.token : ctx.query?.token;
        if (typeof token !== "string" || token === "") return;
        const verification = await prismaUnscoped.verification.findFirst({
          where: { identifier: `reset-password:${token}` },
          select: { value: true },
        });
        if (!verification) return;
        const user = await prismaUnscoped.user.findUnique({
          where: { id: verification.value },
          select: { id: true, legalAcceptedAt: true, _count: { select: { accounts: true } } },
        });
        if (!user) return;
        if (!user.legalAcceptedAt && user._count.accounts === 0 && !accepted) {
          throw new APIError("BAD_REQUEST", {
            code: LEGAL_ACCEPTANCE_ERROR_CODE,
            message: LEGAL_ACCEPTANCE_ERROR_CODE,
          });
        }
        if (accepted && !user.legalAcceptedAt) {
          await prismaUnscoped.user.update({
            where: { id: user.id },
            data: { legalAcceptedAt: new Date(), legalVersion: LEGAL_VERSION },
          });
        }
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (ctx.context.returned instanceof Error) return;
      if (ctx.path === "/change-password" || ctx.path === "/revoke-other-sessions" || ctx.path === "/revoke-sessions") {
        // Şifre değişiminde diğer oturumlar kapatılıp yeni oturum açılabilir; önce yeni oturuma bakılır.
        const userId = ctx.context.newSession?.user.id ?? (await getSessionFromCtx(ctx).catch(() => null))?.user.id;
        if (!userId) return;
        await recordAuthEvent(
          userId,
          ctx.path === "/change-password" ? "Şifre değiştirildi" : "Diğer oturumlar kapatıldı",
        );
      }
    }),
  },
  plugins: [nextCookies()],
});
