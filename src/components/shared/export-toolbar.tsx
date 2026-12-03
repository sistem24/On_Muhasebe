"use client";

import { useState } from "react";

import { FileSpreadsheet, FileText, Loader2, Mail } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { downloadExportFile } from "@/lib/exports/client-download";
import { usePreferencesStore } from "@/stores/preferences/preferences-provider";

interface ExportToolbarProps {
  title: string;
  subtitle?: string;
  fileName: string;
  columns: string[];
  rows: string[][];
  defaultEmail?: string;
  enableEmail?: boolean;
}

export function ExportToolbar({
  title,
  subtitle,
  fileName,
  columns,
  rows,
  defaultEmail = "",
  enableEmail = true,
}: ExportToolbarProps) {
  const themePreset = usePreferencesStore((s) => s.values.theme_preset);
  const [busy, setBusy] = useState(false);
  const [emailOpen, setEmailOpen] = useState(false);
  const [toEmail, setToEmail] = useState(defaultEmail);
  const [subject, setSubject] = useState(title);
  const [message, setMessage] = useState("Sayın ilgili, belge PDF formatında ekte sunulmuştur.");

  async function handleExport(format: "pdf" | "xlsx", orientation?: "portrait" | "landscape", paperSize?: "a4" | "a5") {
    if (rows.length === 0) {
      toast.info("Dışa aktarılacak kayıt bulunmuyor.");
      return;
    }

    setBusy(true);
    try {
      await downloadExportFile(
        {
          format,
          title,
          subtitle,
          fileName,
          orientation,
          paperSize,
          themeKey: themePreset,
          columns,
          rows,
        },
        `${fileName}.${format}`,
      );
      toast.success(`${format.toUpperCase()} dosyası indirildi.`);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Dışa aktarma başarısız.");
    } finally {
      setBusy(false);
    }
  }

  async function handleSendEmail(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const response = await fetch("/api/email/send-document", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          to: toEmail,
          subject,
          message,
          title,
          fileName,
          themeKey: themePreset,
          columns,
          rows,
        }),
      });
      const body = (await response.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      if (!response.ok || !body.ok) {
        toast.error(body.error ?? "E-posta gönderilemedi.");
        return;
      }
      toast.success("PDF ekli e-posta gönderildi.");
      setEmailOpen(false);
    } catch {
      toast.error("E-posta sunucusuna bağlanılamadı.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-1.5">
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button type="button" size="sm" variant="outline" disabled={busy}>
            {busy ? <Loader2 className="size-3.5 animate-spin" /> : <FileText className="size-3.5" />}
            PDF
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onClick={() => handleExport("pdf", "portrait", "a4")}>A4 Dikey PDF</DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleExport("pdf", "landscape", "a4")}>A4 Yatay PDF</DropdownMenuItem>
          <DropdownMenuItem onClick={() => handleExport("pdf", "portrait", "a5")}>A5 Makbuz PDF</DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => handleExport("xlsx")}>
        <FileSpreadsheet className="size-3.5" />
        Excel
      </Button>

      {enableEmail ? (
        <Dialog open={emailOpen} onOpenChange={setEmailOpen}>
          <DialogTrigger asChild>
            <Button type="button" size="sm" variant="outline" disabled={busy}>
              <Mail className="size-3.5" />
              E-Posta
            </Button>
          </DialogTrigger>
          <DialogContent className="sm:max-w-md">
            <DialogHeader className="pr-6">
              <DialogTitle>PDF Belgesini E-Posta ile Gönder</DialogTitle>
              <DialogDescription>{title} belgesi PDF ekli olarak gönderilecektir.</DialogDescription>
            </DialogHeader>
            <form onSubmit={handleSendEmail} className="space-y-3">
              <div className="space-y-1">
                <Label>Alıcı E-Posta</Label>
                <Input
                  type="email"
                  value={toEmail}
                  onChange={(e) => setToEmail(e.target.value)}
                  placeholder="cari@firma.com"
                  required
                />
              </div>
              <div className="space-y-1">
                <Label>Konu</Label>
                <Input value={subject} onChange={(e) => setSubject(e.target.value)} required />
              </div>
              <div className="space-y-1">
                <Label>Mesaj</Label>
                <Input value={message} onChange={(e) => setMessage(e.target.value)} />
              </div>
              <DialogFooter>
                <Button type="submit" disabled={busy}>
                  {busy ? <Loader2 className="size-4 animate-spin" /> : null}
                  PDF Ekli Gönder
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      ) : null}
    </div>
  );
}
