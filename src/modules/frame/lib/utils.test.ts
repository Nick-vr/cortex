import { describe, expect, it } from "vitest";
import {
  formatScore,
  fromLocalDateInput,
  localDateInputValue,
  relativeDayLabel,
  toDate,
} from "./utils";

describe("date utilities", () => {
  it("parses date-only, ISO, and PocketBase space-separated timestamps", () => {
    expect(toDate("2026-05-10")?.getFullYear()).toBe(2026);
    expect(toDate("2026-05-10T14:30:00.000Z")?.toISOString()).toBe("2026-05-10T14:30:00.000Z");
    expect(toDate("2026-05-10 14:30:00.000Z")?.toISOString()).toBe("2026-05-10T14:30:00.000Z");
    expect(toDate("")).toBeNull();
    expect(toDate("not-a-date")).toBeNull();
  });

  it("round-trips local date picker values safely without throwing on empty input", () => {
    expect(fromLocalDateInput("")).toBeNull();
    expect(fromLocalDateInput("   ")).toBeNull();
    expect(fromLocalDateInput("2026-02-31")).toBeNull();

    const iso = fromLocalDateInput("2026-05-10");
    expect(iso).not.toBeNull();
    expect(localDateInputValue(iso)).toBe("2026-05-10");
  });

  it("formats Today, Yesterday, and Tomorrow labels", () => {
    const now = new Date(2026, 4, 15, 12, 0, 0);
    expect(relativeDayLabel(new Date(2026, 4, 15, 22, 0, 0), now)).toBe("Today");
    expect(relativeDayLabel(new Date(2026, 4, 14, 9, 0, 0), now)).toBe("Yesterday");
    expect(relativeDayLabel(new Date(2026, 4, 16, 9, 0, 0), now)).toBe("Tomorrow");
  });

  it("formats scores with a comma and dash fallback", () => {
    expect(formatScore(8.7)).toBe("8,7");
    expect(formatScore(0)).toBe("–");
    expect(formatScore(null)).toBe("–");
  });
});
