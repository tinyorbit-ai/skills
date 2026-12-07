import { describe, expect, it } from "vitest";
import { configureClient, type DbClient } from "../db/client";
import { handlePartnerRedemption } from "./partner";

describe("handlePartnerRedemption", () => {
  it("records the partner's redemption against a partner-scoped order id", async () => {
    const params: unknown[][] = [];
    const client: DbClient = {
      async query<Row>(_sql: string, values?: unknown[]): Promise<{ rows: Row[] }> {
        params.push(values ?? []);
        return { rows: [] };
      },
    };
    configureClient(client);
    await handlePartnerRedemption({ partnerId: "acme", code: "GIFT-7Q2X", orderId: "t-991" });
    expect(params).toEqual([["GIFT-7Q2X", "acme:t-991"]]);
  });
});
