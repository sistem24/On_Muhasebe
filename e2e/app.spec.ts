import { expect, type Page, test } from "@playwright/test";

import { cleanupUser, closeDb, markEmailVerified } from "./db";

const stamp = Date.now().toString(36);
const email = `e2e-${stamp}@onmuhasebe.test`;
const password = `E2e-${stamp}-Sifre!`;
const companyName = `E2E Test Firması ${stamp}`;

test.describe.configure({ mode: "serial" });

test.afterAll(async () => {
  await cleanupUser(email);
  await closeDb();
});

async function login(page: Page) {
  await page.goto("/auth/v2/login");
  await page.getByLabel("E-Posta Adresi").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Giriş Yap" }).click();
}

test("herkese açık sayfalar ve güvenlik başlıkları", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const headers = response?.headers() ?? {};
  expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(headers["x-frame-options"]).toBe("DENY");
  expect(headers["x-content-type-options"]).toBe("nosniff");

  await page.goto("/yasal/aydinlatma-metni");
  await expect(page.getByRole("heading", { level: 1, name: "KVKK Aydınlatma Metni" })).toBeVisible();
  await page.goto("/yasal/kullanim-kosullari");
  await expect(page.getByRole("heading", { level: 1, name: "Kullanım Koşulları" })).toBeVisible();
});

test("oturum olmadan panel açılmaz", async ({ page }) => {
  await page.goto("/dashboard/crm");
  await expect(page).toHaveURL(/\/auth\/v2\/login/);
});

test("kayıt → firma kurulumu → yeni firma yalnız kendi verisini görür", async ({ page }) => {
  await page.goto("/auth/v2/register");
  await page.getByLabel("Firma / İşletme Adı").fill(companyName);
  await page.getByLabel("Ad Soyad").fill("E2E Kullanıcı");
  await page.getByLabel("E-Posta Adresi").fill(email);
  await page.getByLabel("Şifre", { exact: true }).fill(password);
  await page.getByLabel("Şifre Tekrarı").fill(password);

  // Yasal metin onayı zorunlu
  await page.getByRole("button", { name: "Hesap Oluştur" }).click();
  await expect(page.getByText("Devam etmek için metinleri okuduğunuzu onaylayın.")).toBeVisible();
  await page.getByRole("checkbox", { name: /okudum, kabul ediyorum/ }).check();
  await page.getByRole("button", { name: "Hesap Oluştur" }).click();

  // Üretimde e-posta doğrulaması gerekir: bağlantıya tıklamanın yerine doğrulanmış işaretlenip giriş yapılır.
  const verify = page.getByText("Son bir adım: e-postanızı doğrulayın");
  await Promise.race([verify.waitFor(), page.waitForURL(/\/onboarding/)]);
  if (await verify.isVisible()) {
    await markEmailVerified(email);
    await login(page);
  }

  await expect(page).toHaveURL(/\/onboarding/);
  await page.getByLabel("Firma Unvanı").fill(companyName);
  await page.getByRole("button", { name: "Firmamı Kur" }).click();
  await expect(page).toHaveURL(/\/dashboard\/default/);
  await expect(page.getByRole("heading", { level: 1, name: "Kontrol Paneli" })).toBeVisible();

  // Yeni firma boş başlar: başka firmanın (demo) carileri görünmez
  await page.goto("/dashboard/crm");
  await expect(page.getByRole("heading", { level: 1, name: "Cari Hesaplar" })).toBeVisible();
  await expect(page.getByText("Anadolu Makine")).toHaveCount(0);

  // Cari kart oluşturma
  await page.getByPlaceholder("Unvan / Firma Adı").fill("E2E Müşteri A.Ş.");
  await page.getByRole("button", { name: "Cari Kart Kaydet" }).click();
  await expect(page.getByRole("cell", { name: "E2E Müşteri A.Ş." })).toBeVisible();

  // Denetim kaydı: cari oluşturma kayıt bırakır. (Kayıt anındaki oturum firma kurulmadan açıldığı için
  // "Oturum açıldı" bir sonraki girişte yazılır; bkz. sonraki test.)
  await page.goto("/dashboard/audit");
  await expect(page.getByText(/E2E Müşteri A\.Ş\./).first()).toBeVisible();
});

test("API korumaları: AI asistanı, boyut sınırı, kişisel veri dökümü", async ({ page }) => {
  await login(page);
  await expect(page).toHaveURL(/\/dashboard/);
  await page.goto("/dashboard/audit?modul=auth");
  await expect(page.getByText("Oturum açıldı").first()).toBeVisible();

  const ai = await page.request.post("/api/ai/assistant", { data: { question: "kasa bakiyeleri" } });
  expect(ai.status()).toBe(200);
  expect(["ai", "catalog"]).toContain((await ai.json()).mode);

  const tooBig = await page.request.post("/api/ai/assistant", {
    headers: { "Content-Type": "application/json" },
    data: "x".repeat(20_000),
  });
  expect(tooBig.status()).toBe(413);

  const exported = await page.request.get("/api/account/export");
  expect(exported.status()).toBe(200);
  const body = await exported.json();
  expect(body.user.email).toBe(email);
  expect(JSON.stringify(body)).not.toContain("token");
});
