import type { ReactNode } from "react";

import AuthLayout from "../auth/v2/layout";

/** Firma kurulum sihirbazı, giriş/kayıt ekranlarıyla aynı iki sütunlu düzeni kullanır. */
export default function OnboardingLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <AuthLayout>{children}</AuthLayout>;
}
