import { z } from "zod";

/** 10 haneli VKN ya da 11 haneli TCKN (yalnız rakam; boş bırakılabilir). */
const taxNumber = z
  .string()
  .trim()
  .refine((value) => value === "" || /^\d{10,11}$/.test(value), {
    message: "VKN 10, TCKN 11 haneli olmalı ve yalnız rakam içermelidir.",
  });

/** Firma kurulum sihirbazı: istemci formu ve API aynı şemayı kullanır. */
export const onboardingSchema = z.object({
  companyName: z.string().trim().min(2, "Firma unvanı en az 2 karakter olmalıdır.").max(160),
  taxOffice: z.string().trim().max(80),
  taxNumber,
  phone: z.string().trim().max(30),
  email: z.union([z.literal(""), z.email("Geçerli bir e-posta adresi giriniz.")]),
  address: z.string().trim().max(400),
  baseCurrency: z.enum(["TRY", "USD", "EUR"]),
});

export type OnboardingInput = z.infer<typeof onboardingSchema>;
