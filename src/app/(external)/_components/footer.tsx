import { APP_CONFIG } from "@/config/app-config";

export function Footer() {
  return (
    <footer>
      <div className="text-muted-foreground text-body flex flex-row items-center justify-between gap-6">
        <p>{APP_CONFIG.copyright}</p>
        <p className="text-caption">v{APP_CONFIG.version}</p>
      </div>
    </footer>
  );
}
