// @vitest-environment jsdom
import { useState } from "react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { makeEntity, type Entry } from "../src/model";
import { formatTime } from "../src/schedule";
import TimeInput from "../src/TimeInput";
const service = vi.hoisted(() => ({ api: vi.fn(), save: vi.fn() }));
vi.mock("../src/store", () => ({
  demo: false,
  api: (...args: any[]) => service.api(...args),
  save: (...args: any[]) => service.save(...args),
}));
afterEach(cleanup);
beforeEach(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
  service.api.mockReset();
  service.save.mockReset();
});
function entry(title: string, start: string) {
  return makeEntity<Entry>("entry", "trip", {
    title,
    start,
    type: "Activity",
    date: "2026-10-28",
    endDate: "2026-10-28",
    end: "",
    duration: 60,
    zone: "America/New_York",
    address: "",
    placeId: title,
    notes: "",
    link: "",
    reservation: "",
    cost: 0,
    currency: "USD",
    fixed: false,
    order: 0,
  });
}
const first = entry("Cafe", "09:00");
const second = entry("Museum", "10:10");
it("formats midnight, noon, and afternoon and edits explicit AM/PM values", async () => {
  expect(["00:00", "12:00", "13:30", ""].map(formatTime)).toEqual([
    "12:00 AM",
    "12:00 PM",
    "1:30 PM",
    "Any time",
  ]);
  const u = userEvent.setup();
  function Time() {
    const [v, setV] = useState("09:15");
    return (
      <>
        <TimeInput label="Start time" value={v} onChange={setV} />
        <output>{v}</output>
      </>
    );
  }
  render(<Time />);
  await u.selectOptions(screen.getByLabelText("Start time AM or PM"), "PM");
  await u.selectOptions(screen.getByLabelText("Start time hour"), "12");
  expect(screen.getByText("12:15")).toBeTruthy();
});

it("keeps advanced activity details collapsed and preserves them when basic fields are saved", async () => {
  const { EntryForm } = await import("../src/Forms");
  const u = userEvent.setup();
  const original = {
    ...second,
    data: {
      ...second.data,
      reservation: "ABC123",
      cost: 1250,
      endZone: "America/Chicago",
      notes: "Keep this note",
    },
  };
  service.save.mockResolvedValue(undefined);
  const trip = {
    title: "NYC",
    destinations: "New York",
    start: "2026-10-28",
    end: "2026-10-30",
    zone: "America/New_York",
    currency: "USD",
    budget: 0,
    categoryBudgets: {},
    people: [],
    description: "",
  };
  const { container } = render(
    <EntryForm entity={original} trip={trip} onDone={() => {}} />,
  );
  expect(container.querySelector("details")?.open).toBe(false);
  expect(screen.getByRole("group", { name: "Start time" })).toBeTruthy();
  await u.clear(screen.getByLabelText("Title"));
  await u.type(screen.getByLabelText("Title"), "New museum");
  await u.click(screen.getByRole("button", { name: "Save to itinerary" }));
  await waitFor(() => expect(service.save).toHaveBeenCalled());
  expect(service.save.mock.calls[0][0].data).toMatchObject({
    title: "New museum",
    reservation: "ABC123",
    cost: 1250,
    notes: "Keep this note",
    endZone: "America/Chicago",
  });
  await u.click(screen.getByText(/More details · reservation/));
  expect(container.querySelector("details")?.open).toBe(true);
  expect(screen.getByLabelText("Reservation reference")).toBeTruthy();
});
it("keeps saved transfers connected when checking a reordered day", async () => {
  const { preservesTransfers, transferDeparture } =
    await import("../src/transfers");
  const booking = {
    title: "Taxi",
    transport: "Taxi" as const,
    status: "Booked" as const,
    company: "",
    meetingPoint: "",
    reference: "",
    contact: "",
    notes: "",
  };
  const destination = {
    ...second,
    data: {
      ...second.data,
      arrival: { fromId: first.id, mode: "DRIVE", booking },
    },
  };
  expect(preservesTransfers([first, destination])).toBe(true);
  expect(preservesTransfers([destination, first])).toBe(false);
  const stay = { ...first, data: { ...first.data, endDate: "2026-10-30" } };
  expect(transferDeparture(stay, destination)).toBeUndefined();
  destination.data.arrival.booking = {
    ...booking,
    pickup: { date: "2026-10-28", time: "12:00" },
  } as any;
  expect(transferDeparture(stay, destination)).toBe(
    Date.parse("2026-10-28T16:00:00Z"),
  );
});

it("edits explicit flight endpoints and flight number without saving Google place content", async () => {
  const { EntryForm } = await import("../src/Forms");
  const u = userEvent.setup();
  const trip = {
    title: "Flight trip",
    destinations: "Miami, Barranquilla",
    start: first.data.date,
    end: second.data.date,
    zone: first.data.zone,
    currency: "USD",
    budget: 0,
    categoryBudgets: {},
    people: [],
    description: "",
  };
  service.save.mockImplementation(async (entity) => entity);
  render(
    <EntryForm
      entity={{ ...first, data: { ...first.data, type: "Flight" } }}
      entries={[first, second]}
      trip={trip}
      onDone={() => {}}
    />,
  );
  await u.selectOptions(
    screen.getByLabelText("Arrival airport stop"),
    second.id,
  );
  await u.type(screen.getByLabelText("Flight number (optional)"), "AA123");
  await u.click(screen.getByRole("button", { name: "Save to itinerary" }));
  await waitFor(() => expect(service.save).toHaveBeenCalled());
  expect(service.save.mock.calls[0][0].data.flight).toEqual({
    arrivalId: second.id,
    number: "AA123",
  });
});
