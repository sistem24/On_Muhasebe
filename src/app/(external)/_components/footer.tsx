import Link from "next/link";

import { APP_CONFIG } from "@/config/app-config";
import { LEGAL_ROUTES } from "@/config/legal";

export function Footer() {
  return (
    <footer>
      <div className="text-muted-foreground text-body flex flex-row items-center justify-between gap-6">
        <p>{APP_CONFIG.copyright}</p>
        <nav aria-label="Yasal metinler" className="text-caption flex flex-wrap items-center gap-4">
          <Link href={LEGAL_ROUTES.privacy} className="hover:text-foreground">
            KVKK Aydınlatma Metni
          </Link>
          <Link href={LEGAL_ROUTES.terms} className="hover:text-foreground">
            Kullanım Koşulları
          </Link>
          <span>v{APP_CONFIG.version}</span>
        </nav>
      </div>
    </footer>
  );
}
