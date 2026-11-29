import { expect, it } from "vitest";
import { makeEntity, type Entry } from "../src/model";
import {
  activityNumbers,
  activityMarkerUrl,
  activityIcon,
} from "../src/activityIdentity";
import { Plane, Building2, Utensils, Car, MapPin } from "lucide-react";

it("numbers all visible activities without skipping unmapped places and updates after reordering", () => {
  const a = makeEntity<Entry>("entry", "trip", {
    title: "No location",
  } as Entry);
  const b = makeEntity<Entry>("entry", "trip", {
    title: "Lunch",
    type: "Restaurant",
    placeId: "lunch",
  } as Entry);
  const c = makeEntity<Entry>("entry", "trip", {
    title: "Hotel",
    type: "Lodging",
    lat: 10,
    lng: -75,
  } as Entry);
  expect(activityNumbers([a, b, c])).toEqual({
    [a.id]: 1,
    [b.id]: 2,
    [c.id]: 3,
  });
  expect(activityNumbers([c, a, b])).toEqual({
    [c.id]: 1,
    [a.id]: 2,
    [b.id]: 3,
  });
  expect(activityNumbers([{ ...a, deleted: true }, b, c])).toEqual({
    [b.id]: 1,
    [c.id]: 2,
  });
});
it.each([
  ["Flight", Plane],
  ["Lodging", Building2],
  ["Restaurant", Utensils],
  ["Transportation", Car],
  ["Activity", MapPin],
] as const)(
  "preserves the %s icon with a separate number badge in the map image",
  (type, Icon) => {
    expect(activityIcon(type)).toBe(Icon);
    const image = decodeURIComponent(activityMarkerUrl(type, 12));
    expect(image).toContain(`data-activity-type="${type}"`);
    expect(image).toContain('<path d="');
    expect(image).toContain(">12</text>");
    expect(image).toContain('cx="33" cy="33"');
  },
);
it("keeps context-only map endpoints unnumbered instead of inventing an activity number", () => {
  const image = decodeURIComponent(activityMarkerUrl("Activity"));
  expect(image).toContain('<path d="');
  expect(image).not.toContain("<text");
  expect(decodeURIComponent(activityMarkerUrl("<script>", 1))).not.toContain(
    "<script>",
  );
});
