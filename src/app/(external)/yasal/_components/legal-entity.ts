import { APP_CONFIG } from "@/config/app-config";
import { env } from "@/lib/env";

/** Veri sorumlusu kimliği: ortam değişkenlerinden (LEGAL_*), tanımlı değilse uygulama adı. */
export function legalEntity() {
  return {
    name: env.LEGAL_ENTITY_NAME ?? APP_CONFIG.name,
    address: env.LEGAL_ENTITY_ADDRESS ?? null,
    email: env.LEGAL_CONTACT_EMAIL ?? null,
    site: APP_CONFIG.url.replace(/^https?:\/\//, ""),
  };
}
