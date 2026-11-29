import { describe, it, expect } from "vitest";
import { instant, entryBounds } from "../src/schedule";
import type { Entry } from "../src/model";
const entry = (over: Partial<Entry> = {}): Entry => ({
  title: "A",
  type: "Activity",
  date: "2027-04-12",
  endDate: "2027-04-12",
  start: "09:00",
  end: "",
  duration: 60,
  zone: "Asia/Tokyo",
  address: "",
  notes: "",
  link: "",
  reservation: "",
  cost: 0,
  currency: "JPY",
  fixed: false,
  order: 0,
  lat: 35.68,
  lng: 139.7,
  ...over,
});
describe("destination time", () => {
  it("resolves cross-zone instants", () => {
    expect(instant("2027-04-12", "09:00", "Asia/Tokyo")).toBe(
      instant("2027-04-11", "20:00", "America/New_York"),
    );
  });
  it("rejects nonexistent and ambiguous daylight saving local times", () => {
    expect(() => instant("2027-03-14", "02:30", "America/New_York")).toThrow();
    expect(() => instant("2027-11-07", "01:30", "America/New_York")).toThrow();
  });
  it("represents multi-day hotel stays", () => {
    const b = entryBounds(entry({ endDate: "2027-04-15", end: "09:00" }));
    expect(b.end - b.start).toBe(3 * 86400000);
  });
  it("represents a flight with different origin and arrival zones", () => {
    const b = entryBounds(
      entry({
        date: "2027-04-11",
        start: "13:00",
        zone: "America/New_York",
        endDate: "2027-04-12",
        end: "16:00",
        endZone: "Asia/Tokyo",
      }),
    );
    expect((b.end - b.start) / 3600000).toBe(14);
  });
});
