import { describe, expect, it } from "vitest";

import { allowedChequeActions } from "./cheque-rules";

describe("allowedChequeActions", () => {
  it("portföydeki müşteri çeki tahsil, ciro ya da karşılıksız olabilir", () => {
    expect(allowedChequeActions("PORTFOLIO", "IN_PORTFOLIO")).toEqual(["COLLECT", "ENDORSE", "BOUNCE"]);
  });
  it("verilen çek ödenir ya da karşılıksız çıkar; ciro/tahsil edilemez", () => {
    expect(allowedChequeActions("GIVEN", "IN_PORTFOLIO")).toEqual(["PAY", "BOUNCE"]);
  });
  it("son durumlarda işlem yapılamaz", () => {
    for (const status of ["ENDORSED", "COLLECTED", "BOUNCED", "PAID"] as const) {
      expect(allowedChequeActions("PORTFOLIO", status)).toEqual([]);
      expect(allowedChequeActions("GIVEN", status)).toEqual([]);
    }
  });
});
