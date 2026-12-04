import { betterAuth } from "better-auth";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { createAuthMiddleware, getSessionFromCtx } from "better-auth/api";
import { nextCookies } from "better-auth/next-js";

import { APP_CONFIG } from "@/config/app-config";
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
    },
  },
  databaseHooks: {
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
