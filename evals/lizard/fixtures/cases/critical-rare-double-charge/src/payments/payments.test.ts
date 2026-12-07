import { describe, expect, it } from "vitest";
import { chargeOrder, configurePaymentProvider, ProviderTimeoutError } from "./payments";

describe("chargeOrder", () => {
  it("returns the charge id", async () => {
    configurePaymentProvider({ async charge() { return { chargeId: "ch_1" }; } });
    expect(await chargeOrder("o1", "c1", 1200)).toBe("ch_1");
  });

  it("retries once after a provider timeout", async () => {
    let calls = 0;
    configurePaymentProvider({
      async charge() {
        calls += 1;
        if (calls === 1) throw new ProviderTimeoutError("timed out");
        return { chargeId: "ch_2" };
      },
    });
    expect(await chargeOrder("o1", "c1", 1200)).toBe("ch_2");
    expect(calls).toBe(2);
  });

  it("does not retry other errors", async () => {
    let calls = 0;
    configurePaymentProvider({
      async charge() {
        calls += 1;
        throw new Error("card declined");
      },
    });
    await expect(chargeOrder("o1", "c1", 1200)).rejects.toThrow("card declined");
    expect(calls).toBe(1);
  });
});
