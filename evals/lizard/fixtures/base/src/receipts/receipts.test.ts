import { describe, expect, it } from "vitest";
import { configureClient, type DbClient } from "../db/client";
import { findOrdersByBuyerEmail } from "./receipts";

function recordingClient(rows: unknown[]): { client: DbClient; params: unknown[][] } {
  const params: unknown[][] = [];
  const client: DbClient = {
    async query<Row>(_sql: string, values?: unknown[]): Promise<{ rows: Row[] }> {
      params.push(values ?? []);
      return { rows: rows as Row[] };
    },
  };
  return { client, params };
}

describe("findOrdersByBuyerEmail", () => {
  it("looks the email up without its surrounding spaces", async () => {
    const { client, params } = recordingClient([]);
    configureClient(client);
    await findOrdersByBuyerEmail("  ada@example.com ");
    expect(params).toEqual([["ada@example.com"]]);
  });

  it("returns the rows the client yields", async () => {
    const order = { id: "o1", buyerEmail: "ada@example.com", totalCents: 1200 };
    configureClient(recordingClient([order]).client);
    expect(await findOrdersByBuyerEmail("ada@example.com")).toEqual([order]);
  });
});
