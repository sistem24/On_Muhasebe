"use client";

import { useState } from "react";

import { Loader2, Lock, Send, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { ExportToolbar } from "@/components/shared/export-toolbar";
import { StatusBadge } from "@/components/shared/status-badge";
import { Typography } from "@/components/shared/typography";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";

const SAMPLE_PROMPTS = [
  "Son 6 aydaki alış faturalarımı göster",
  "Çalışanlarım kimlerdir",
  "Portföydeki çekler",
  "En çok satılan stok hangisi",
  "Kasa ve banka bakiyeleri",
] as const;

interface QueryResult {
  explanation: string;
  columns: string[];
  rows: string[][];
}

export function AiAssistantButton({ tenantName }: { tenantName: string }) {
  const [question, setQuestion] = useState("");
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<QueryResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function runQuestion(promptText: string) {
    if (!promptText.trim()) return;
    setLoading(true);
    setErrorMsg(null);
    try {
      const response = await fetch("/api/ai/assistant", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ question: promptText.trim() }),
      });
      const data = (await response.json()) as Partial<QueryResult> & { error?: string };
      if (!response.ok || !data.columns || !data.rows) {
        const msg = data.error ?? "Sorgu çalıştırılamadı.";
        setErrorMsg(msg);
        toast.error(msg);
        return;
      }
      setResult({
        explanation: data.explanation ?? "Sorgu sonucu",
        columns: data.columns,
        rows: data.rows,
      });
    } catch {
      setErrorMsg("AI asistan servisine bağlanılamadı.");
    } finally {
      setLoading(false);
    }
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const current = question.trim();
    if (!current) return;
    setQuestion("");
    void runQuestion(current);
  }

  return (
    <Sheet>
      <SheetTrigger asChild>
        <Button size="sm" variant="outline" className="gap-1.5">
          <Sparkles className="text-primary size-3.5" />
          <span className="hidden sm:inline">Akıllı Asistan</span>
        </Button>
      </SheetTrigger>
      <SheetContent side="right" className="flex w-full flex-col sm:max-w-2xl">
        <SheetHeader className="border-border border-b pb-4">
          <div className="flex items-center justify-between gap-2 pr-6">
            <SheetTitle className="text-card-title flex items-center gap-2">
              <Sparkles className="text-primary size-4" />
              Akıllı İşletme Asistanı
            </SheetTitle>
            <StatusBadge label="Salt-Okunur SQL" tone="info" />
          </div>
          <SheetDescription>
            {tenantName} verileri üzerinde yalnızca güvenli, salt-okunur analiz sorguları çalıştırır.
          </SheetDescription>
        </SheetHeader>

        <div className="flex flex-1 flex-col gap-4 overflow-y-auto py-4">
          <div className="border-border bg-muted/40 rounded-lg border p-3">
            <div className="text-foreground text-caption flex items-center gap-2 font-medium">
              <Lock className="text-primary size-3.5" />
              <span>Güvenlik ve İzolasyon Kuralı</span>
            </div>
            <Typography variant="caption" className="mt-1">
              Sorgular yalnızca aktif firma (`tenant_id`) kapsamıyla sınırlandırılır; sohbet geçmişi kaydedilmez ve
              muhasebe kayıtları asla değiştirilmez.
            </Typography>
          </div>

          <div className="space-y-2">
            <Typography variant="label">Hızlı İşletme Soruları</Typography>
            <div className="flex flex-wrap gap-1.5">
              {SAMPLE_PROMPTS.map((prompt) => (
                <Button
                  key={prompt}
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={loading}
                  className="text-caption h-auto py-1.5"
                  onClick={() => void runQuestion(prompt)}
                >
                  {prompt}
                </Button>
              ))}
            </div>
          </div>

          {errorMsg ? (
            <div className="border-destructive/40 bg-destructive/10 text-destructive text-caption rounded-lg border p-3">
              {errorMsg}
            </div>
          ) : null}

          {result ? (
            <div className="border-border bg-card space-y-3 rounded-lg border p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Typography variant="label">{result.explanation}</Typography>
                <ExportToolbar
                  title="AI İşletme Analizi Çıktısı"
                  subtitle={result.explanation}
                  fileName="ai-analiz-raporu"
                  enableEmail={false}
                  columns={result.columns}
                  rows={result.rows}
                />
              </div>
              {result.rows.length === 0 ? (
                <Typography variant="muted" className="py-4 text-center">
                  Sorgu kriterine uygun kayıt bulunamadı.
                </Typography>
              ) : (
                <div className="max-h-80 overflow-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        {result.columns.map((col) => (
                          <TableHead key={col}>{col}</TableHead>
                        ))}
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {result.rows.map((row, rowIdx) => (
                        <TableRow key={`ai-row-${rowIdx}`}>
                          {row.map((cell, cellIdx) => (
                            <TableCell key={`ai-cell-${rowIdx}-${cellIdx}`}>{cell}</TableCell>
                          ))}
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                </div>
              )}
            </div>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="border-border flex items-center gap-2 border-t pt-3">
          <Input
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="Doğal dilde soru sorun..."
            className="text-body"
            disabled={loading}
          />
          <Button type="submit" size="icon" aria-label="Sorgu gönder" disabled={loading}>
            {loading ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
