import { describe, expect, it } from "vitest";
import { configureClient, type DbClient } from "../db/client";
import { resendReceipt, type Mailer } from "./resend";

function clientReturning(order: unknown): { client: DbClient; writes: unknown[][] } {
  const writes: unknown[][] = [];
  const client: DbClient = {
    async query<Row>(sql: string, values?: unknown[]): Promise<{ rows: Row[] }> {
      if (sql.startsWith("update")) {
        writes.push(values ?? []);
        return { rows: [] };
      }
      return { rows: (order ? [order] : []) as Row[] };
    },
  };
  return { client, writes };
}

function recordingMailer(): { mailer: Mailer; sent: string[] } {
  const sent: string[] = [];
  return { mailer: { async sendReceipt(orderId) { sent.push(orderId); } }, sent };
}

const now = new Date("2026-03-01T12:00:00Z");

describe("resendReceipt", () => {
  it("sends and records the time when no receipt was sent before", async () => {
    const { client, writes } = clientReturning({ buyerEmail: "ada@example.com", receiptSentAt: null });
    configureClient(client);
    const { mailer, sent } = recordingMailer();
    expect(await resendReceipt("o1", mailer, now)).toBe("sent");
    expect(sent).toEqual(["o1"]);
    expect(writes).toEqual([["o1", now]]);
  });

  it("skips a resend within a minute of the last one", async () => {
    const lastSent = new Date(now.getTime() - 30_000);
    configureClient(clientReturning({ buyerEmail: "ada@example.com", receiptSentAt: lastSent }).client);
    const { mailer, sent } = recordingMailer();
    expect(await resendReceipt("o1", mailer, now)).toBe("skipped");
    expect(sent).toEqual([]);
  });

  it("sends again once the minute has passed", async () => {
    const lastSent = new Date(now.getTime() - 61_000);
    configureClient(clientReturning({ buyerEmail: "ada@example.com", receiptSentAt: lastSent }).client);
    const { mailer, sent } = recordingMailer();
    expect(await resendReceipt("o1", mailer, now)).toBe("sent");
    expect(sent).toEqual(["o1"]);
  });

  it("throws for an unknown order", async () => {
    configureClient(clientReturning(null).client);
    await expect(resendReceipt("missing", recordingMailer().mailer, now)).rejects.toThrow("not found");
  });
});
