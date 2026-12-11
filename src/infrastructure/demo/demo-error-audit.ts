import type { ErrorAuditRepository, ErrorReporter } from "@/application/error-reporting";
import type { ClientErrorReport, ErrorEvent } from "@/domain/error-audit";
import { newId, type DemoDatabase } from "./demo-database";

const MAX_DEMO_EVENTS = 500;

/** Mesmo agrupamento do `error_fingerprint` do banco: números e ids viram "#". */
const fingerprintOf = (source: string, area: string, message: string) =>
  `${source}|${area}|${message.toLowerCase().replace(/[0-9a-f]{8}-[0-9a-f-]{27,}|\d+/g, "#")}`;

export class DemoErrorReporter implements ErrorReporter {
  constructor(private readonly db: DemoDatabase) {}

  async report(report: ClientErrorReport): Promise<void> {
    this.db.write((state) => {
      const event: ErrorEvent = { ...report, id: newId("err"), fingerprint: fingerprintOf(report.source, report.area, report.message), createdAt: new Date().toISOString() };
      state.errorEvents = [event, ...(state.errorEvents ?? [])].slice(0, MAX_DEMO_EVENTS);
    });
  }
}

export class DemoErrorAuditRepository implements ErrorAuditRepository {
  constructor(private readonly db: DemoDatabase) {}

  async listSince(sinceIso: string): Promise<ErrorEvent[]> {
    return (this.db.read().errorEvents ?? []).filter((event) => event.createdAt >= sinceIso).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
}
