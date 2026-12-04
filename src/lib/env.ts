import { z } from "zod";

/**
 * Sunucu tarafı ortam değişkenlerinin tek doğrulama noktası.
 * Eksik ya da hatalı bir değişken varsa uygulama açılışta anlaşılır bir hatayla durur.
 * Yalnızca sunucu kodundan (server action, route handler, lib) içe aktarılmalıdır.
 */
const optionalString = z
  .string()
  .trim()
  .transform((value) => (value === "" ? undefined : value))
  .optional();

const serverEnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z.string().trim().min(1, "DATABASE_URL zorunludur.").startsWith("postgres", {
    message: "DATABASE_URL bir PostgreSQL bağlantı adresi olmalıdır.",
  }),
  BETTER_AUTH_SECRET: z.string().trim().min(32, "BETTER_AUTH_SECRET en az 32 karakter olmalıdır."),
  BETTER_AUTH_URL: z.url("BETTER_AUTH_URL geçerli bir URL olmalıdır."),
  NEXT_PUBLIC_APP_URL: z.url("NEXT_PUBLIC_APP_URL geçerli bir URL olmalıdır."),
  MAIL_FROM: optionalString,
  RESEND_API_KEY: optionalString,
  SMTP_HOST: optionalString,
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SMTP_USER: optionalString,
  SMTP_PASS: optionalString,
  GEMINI_API_KEY: optionalString,
  /** KVKK veri sorumlusu kimliği (Aydınlatma Metni ve Kullanım Koşulları'nda gösterilir) */
  LEGAL_ENTITY_NAME: optionalString,
  LEGAL_ENTITY_ADDRESS: optionalString,
  LEGAL_CONTACT_EMAIL: z.preprocess(
    (value) => (typeof value === "string" && value.trim() === "" ? undefined : value),
    z.email("LEGAL_CONTACT_EMAIL geçerli bir e-posta olmalıdır.").optional(),
  ),
  /** --- SEO --- */
  /** Ön yayın / kapalı beta sırasında siteyi arama motorlarına kapatır (robots + meta noindex). */
  SEO_BLOCK_INDEXING: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  /** Search Console / Bing Webmaster / Yandex Webmaster doğrulama kodları (opsiyonel). */
  GOOGLE_SITE_VERIFICATION: optionalString,
  YANDEX_VERIFICATION: optionalString,
  BING_SITE_VERIFICATION: optionalString,
});

export type ServerEnv = z.infer<typeof serverEnvSchema>;

function parseServerEnv(): ServerEnv {
  const result = serverEnvSchema.safeParse(process.env);

  if (!result.success) {
    const issues = result.error.issues.map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`).join("\n");
    throw new Error(`Ortam değişkenleri geçersiz:\n${issues}\n.env.example dosyasına bakın.`);
  }

  return result.data;
}

export const env = parseServerEnv();
