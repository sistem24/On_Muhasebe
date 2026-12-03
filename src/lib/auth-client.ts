import { createAuthClient } from "better-auth/react";

/**
 * baseURL verilmez: tarayıcıda istekler her zaman sayfanın kendi kökenine (`/api/auth`) gider.
 * Böylece alan adı, alt alan adı ya da geliştirme portu değişse de giriş bozulmaz.
 */
export const authClient = createAuthClient();
