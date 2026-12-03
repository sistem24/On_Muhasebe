import { PrismaPg } from "@prisma/adapter-pg";

import { PrismaClient } from "@/generated/prisma/client";
import { env } from "@/lib/env";

/**
 * Firmaya (tenant) ait modeller: bu modellerde her sorgu `where` içinde, her oluşturma `data` içinde `tenantId`
 * taşımak zorundadır. `User` Better Auth ile paylaşıldığı için burada değildir; `scripts/tenant-scope-scan.mjs`
 * onu ve bu listeyi statik olarak da denetler. Şemaya `tenantId` taşıyan yeni model eklenince buraya da ekleyin.
 */
const TENANT_SCOPED_MODELS = new Set([
  "Role",
  "TenantUiConfig",
  "UserUiPreference",
  "AuditLog",
  "CurrencyRate",
  "CashRegister",
  "BankAccount",
  "FinancialTransaction",
  "Cheque",
  "ExpenseCategory",
  "Expense",
  "Counterparty",
  "AccountReconciliation",
  "Product",
  "ProductPriceHistory",
  "StockMovement",
  "BomRecipe",
  "ProductionOrder",
  "Quote",
  "Order",
  "Waybill",
  "Invoice",
  "InvoiceDraft",
  "EIntegratorConfig",
  "EDocument",
  "Employee",
  "EmployeePayment",
  "WorkScheduleConfig",
  "Holiday",
  "AttendanceRecord",
  "LeaveRecord",
  "Vehicle",
  "VehicleMaintenance",
  "Asset",
  "AssetAssignment",
  "DocumentSequence",
]);

const WHERE_OPERATIONS = new Set([
  "findUnique",
  "findUniqueOrThrow",
  "findFirst",
  "findFirstOrThrow",
  "findMany",
  "update",
  "updateMany",
  "updateManyAndReturn",
  "delete",
  "deleteMany",
  "upsert",
  "count",
  "aggregate",
  "groupBy",
]);

const CREATE_OPERATIONS = new Set(["create", "createMany", "createManyAndReturn"]);

export class TenantScopeError extends Error {
  constructor(model: string, operation: string) {
    super(`Firma izolasyonu ihlali: ${model}.${operation} çağrısı tenantId olmadan çalıştırılamaz.`);
    this.name = "TenantScopeError";
  }
}

type Json = Record<string, unknown>;

function isObject(value: unknown): value is Json {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** `where` içinde tenantId (doğrudan, `tenantId_x` bileşik anahtarında ya da AND içinde) var mı? */
function whereHasTenant(where: unknown): boolean {
  if (!isObject(where)) return false;
  for (const [key, value] of Object.entries(where)) {
    if (key === "tenantId" && value !== undefined) return true;
    if (key.includes("tenantId") && isObject(value) && value.tenantId !== undefined) return true;
  }
  const and = where.AND;
  if (Array.isArray(and)) return and.some(whereHasTenant);
  return whereHasTenant(and);
}

function dataHasTenant(data: unknown): boolean {
  if (Array.isArray(data)) return data.length > 0 && data.every(dataHasTenant);
  if (!isObject(data)) return false;
  if (data.tenantId !== undefined) return true;
  // İlişki üzerinden bağlama: tenant: { connect: { id } }
  return isObject(data.tenant);
}

function createClients() {
  const base = new PrismaClient({ adapter: new PrismaPg({ connectionString: env.DATABASE_URL }) });

  const scoped = base.$extends({
    name: "tenant-scope-guard",
    query: {
      $allModels: {
        $allOperations({ model, operation, args, query }) {
          if (model && TENANT_SCOPED_MODELS.has(model)) {
            const input = (args ?? {}) as Json;
            if (WHERE_OPERATIONS.has(operation) && !whereHasTenant(input.where)) {
              throw new TenantScopeError(model, operation);
            }
            if (operation === "upsert" && !dataHasTenant(input.create)) {
              throw new TenantScopeError(model, operation);
            }
            if (CREATE_OPERATIONS.has(operation) && !dataHasTenant(input.data)) {
              throw new TenantScopeError(model, operation);
            }
          }
          return query(args);
        },
      },
    },
  });

  return { base, scoped };
}

const globalForPrisma = globalThis as unknown as {
  prismaClients?: ReturnType<typeof createClients>;
};

const clients = globalForPrisma.prismaClients ?? createClients();

if (env.NODE_ENV !== "production") {
  globalForPrisma.prismaClients = clients;
}

/** Uygulama kodunun kullandığı istemci: firma izolasyonu koruması açık. */
export const prisma = clients.scoped;

/**
 * Korumasız istemci. YALNIZCA tenant bağımsız altyapı için: Better Auth adaptörü, oturumdan firma çözümleme,
 * yeni firma kurulumu (provisioning) ve ileride Platform Admin. Ekran/action kodunda kullanmayın.
 */
export const prismaUnscoped = clients.base;

export type ScopedTransactionClient = Parameters<Parameters<typeof prisma.$transaction>[0]>[0];
