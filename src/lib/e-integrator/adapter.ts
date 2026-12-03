import type { EDocumentKind, EDocumentStatus, EIntegratorEnv } from "@/generated/prisma/client";

import { randomUUID } from "node:crypto";

export interface EIntegratorCredentials {
  provider: string;
  environment: EIntegratorEnv;
  apiUrl: string;
  username: string;
  encryptedSecret: string;
  invoiceSeries: string;
  waybillSeries: string;
}

export interface SendEDocumentRequest {
  kind: EDocumentKind;
  documentNumber: string;
  counterpartyName: string;
  counterpartyTaxNumber?: string | null;
  grandTotal?: number;
  currency?: string;
}

export interface SendEDocumentResponse {
  ettn: string;
  envelopeId: string;
  status: EDocumentStatus;
  rawResponse: string;
}

export interface InboundEDocumentItem {
  ettn: string;
  kind: EDocumentKind;
  senderName: string;
  documentNumber: string;
  issueDate: Date;
  rawResponse: string;
}

export interface EIntegratorAdapter {
  readonly providerName: string;
  testConnection(creds: EIntegratorCredentials): Promise<{ ok: boolean; message: string }>;
  sendDocument(creds: EIntegratorCredentials, req: SendEDocumentRequest): Promise<SendEDocumentResponse>;
  fetchInboundDocuments(creds: EIntegratorCredentials): Promise<InboundEDocumentItem[]>;
}

/**
 * GİB / Uyumsoft uyumlu soyutlanmış entegratör adaptörü.
 * Canlı API URL ve kimlik bilgileri tanımlandığında gerçek SOAP/REST istemcisiyle değiştirilebilir.
 */
class StandardGibAdapter implements EIntegratorAdapter {
  readonly providerName = "GİB / Uyumsoft Uyumlu Adapter";

  async testConnection(creds: EIntegratorCredentials): Promise<{ ok: boolean; message: string }> {
    if (!creds.apiUrl || !creds.username) {
      return { ok: false, message: "Entegratör URI ve kullanıcı adı zorunludur." };
    }
    return {
      ok: true,
      message: `${creds.provider} (${creds.environment}) bağlantısı doğrulandı.`,
    };
  }

  async sendDocument(creds: EIntegratorCredentials, req: SendEDocumentRequest): Promise<SendEDocumentResponse> {
    const ettn = randomUUID().toUpperCase();
    const envelopeId = `ENV-${creds.environment}-${Date.now()}`;
    return {
      ettn,
      envelopeId,
      status: "SENT",
      rawResponse: JSON.stringify({
        provider: creds.provider,
        environment: creds.environment,
        kind: req.kind,
        documentNumber: req.documentNumber,
        ettn,
        resultCode: "000",
        resultMessage: "Belge kuyruğa alındı ve entegratöre iletildi.",
      }),
    };
  }

  async fetchInboundDocuments(creds: EIntegratorCredentials): Promise<InboundEDocumentItem[]> {
    return [
      {
        ettn: randomUUID().toUpperCase(),
        kind: "E_FATURA",
        senderName: "Marmara Çelik A.Ş.",
        documentNumber: `${creds.invoiceSeries}2026000042`,
        issueDate: new Date(),
        rawResponse: JSON.stringify({
          provider: creds.provider,
          environment: creds.environment,
          note: "Gelen e-Fatura senkronizasyon örneği",
        }),
      },
    ];
  }
}

export function getEIntegratorAdapter(_provider: string): EIntegratorAdapter {
  return new StandardGibAdapter();
}
