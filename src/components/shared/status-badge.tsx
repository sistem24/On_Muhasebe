import { cn } from "cn";

import { Badge } from "@/components/ui/badge";

export type StatusTone = "success" | "warning" | "destructive" | "info" | "muted";

const TONE_CLASS_MAP: Record<StatusTone, string> = {
  success: "border-success/30 bg-success/10 text-success",
  warning: "border-warning/30 bg-warning/10 text-warning",
  destructive: "border-destructive/30 bg-destructive/10 text-destructive",
  info: "border-primary/30 bg-primary/10 text-primary",
  muted: "border-border bg-muted text-muted-foreground",
};

interface StatusBadgeProps {
  label: string;
  tone?: StatusTone;
  className?: string;
}

/**
 * Belge, fatura, stok ve onay durumları için semantik rozet bileşeni.
 */
export function StatusBadge({ label, tone = "muted", className }: StatusBadgeProps) {
  return (
    <Badge variant="outline" className={cn("font-medium", TONE_CLASS_MAP[tone], className)}>
      {label}
    </Badge>
  );
}
