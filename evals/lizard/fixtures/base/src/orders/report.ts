import { reportColumns } from "./reportColumns";

/** Build the default warehouse query for the selected report. */
export function reportQuery(report: "orders" | "returns"): string {
  return `SELECT ${reportColumns[report].join(", ")} FROM analytics.${report}`;
}
