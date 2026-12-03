import { APP_CONFIG } from "@/config/app-config";

export function Footer() {
  return (
    <footer>
      <div className="text-muted-foreground flex flex-row items-center justify-between gap-6 text-sm">
        <p>{APP_CONFIG.copyright}</p>
        <p className="text-xs">v{APP_CONFIG.version}</p>
      </div>
    </footer>
  );
}
