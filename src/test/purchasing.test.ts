import { describe, it, expect } from "vitest";
import { reminderDueDate, buildIcs, nextReorderDate, intervalRrule } from "@/lib/purchasing";

describe("reorder reminders", () => {
  it("are due 7 days before the reorder date", () => {
    expect(reminderDueDate("2026-11-10")).toBe("2026-11-03");
  });
  it("calendar alarm fires 7 days before", () => {
    const ics = buildIcs({
      id: "x",
      item: "Toner",
      reorder_date: "2026-11-10",
      reorder_interval: null,
      supplier_name: null,
      brand: null,
      model: null,
    });
    expect(ics).toContain("TRIGGER:-P7D");
    expect(ics).toContain("DTSTART;VALUE=DATE:20261110");
    expect(ics).not.toContain("RRULE");
  });
});

describe("recurring reorders", () => {
  it("30 days lands 30 days later", () => {
    expect(nextReorderDate("30_days", "2026-01-15")).toBe("2026-02-14");
  });
  it("3 months lands 3 months later", () => {
    expect(nextReorderDate("3_months", "2026-01-31")).toBe("2026-04-30");
  });
  it("6 months lands 6 months later", () => {
    expect(nextReorderDate("6_months", "2026-01-10")).toBe("2026-07-10");
  });
  it("yearly lands one year later", () => {
    expect(nextReorderDate("yearly", "2026-02-28")).toBe("2027-02-28");
  });
  it("calendar event repeats with the right rule", () => {
    const ics = buildIcs({
      id: "x",
      item: "Toner",
      reorder_date: "2026-11-10",
      reorder_interval: "3_months",
      supplier_name: null,
      brand: null,
      model: null,
    });
    expect(ics).toContain("RRULE:FREQ=MONTHLY;INTERVAL=3");
  });
  it("maps each interval to its recurrence rule", () => {
    expect(intervalRrule("30_days")).toBe("FREQ=DAILY;INTERVAL=30");
    expect(intervalRrule("6_months")).toBe("FREQ=MONTHLY;INTERVAL=6");
    expect(intervalRrule("yearly")).toBe("FREQ=YEARLY");
    expect(intervalRrule(null)).toBe("");
  });
});
