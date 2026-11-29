import { Building2, Car, MapPin, Plane, Utensils } from "lucide-react";
import type { Entity, Entry } from "./model";

export const activityIcon = (type: string) =>
  type === "Flight"
    ? Plane
    : type === "Lodging"
      ? Building2
      : type === "Restaurant"
        ? Utensils
        : type === "Transportation"
          ? Car
          : MapPin;

/** Count every visible activity, including those without map locations. */
export function activityNumbers(entries: Entity<Entry>[]) {
  return Object.fromEntries(
    entries
      .filter((entry) => !entry.deleted)
      .map((entry, index) => [entry.id, index + 1]),
  );
}
export function ActivityMapSymbol({
  type,
  number,
}: {
  type: string;
  number?: number;
}) {
  const Icon = activityIcon(type);
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width="46"
      height="46"
      viewBox="0 0 46 46"
      aria-hidden="true"
      data-activity-type={type}
    >
      <circle
        cx="18"
        cy="18"
        r="16"
        fill="#20372b"
        stroke="#a0e7b9"
        strokeWidth="1.5"
      />
      <Icon
        x={8}
        y={8}
        width={20}
        height={20}
        color="#d7f2df"
        strokeWidth={1.8}
      />
      {number !== undefined && (
        <>
          <circle
            cx="33"
            cy="33"
            r={number >= 100 ? 11 : 9}
            fill="#b9edc6"
            stroke="#20372b"
            strokeWidth="1.5"
          />
          <text
            x="33"
            y="33"
            dy=".35em"
            textAnchor="middle"
            fill="#143523"
            fontFamily="Arial,sans-serif"
            fontSize={number >= 100 ? 9 : 11}
            fontWeight="700"
            style={{
              fill: "#143523",
              fontSize: number >= 100 ? 9 : 11,
              fontWeight: 700,
            }}
          >
            {number}
          </text>
        </>
      )}
    </svg>
  );
}
// Icon geometry from lucide-react (ISC), matching the existing activity icons.
// Keep map images lightweight; serializing React on the client adds a server-renderer bundle.
const markerGeometry: Record<string, string> = {
  Activity:
    '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>',
  Flight:
    '<path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.1-1.1.5l-.3.5c-.2.5-.1 1 .3 1.3L9 12l-2 3H4l-1 1 3 2 2 3 1-1v-3l3-2 3.5 5.3c.3.4.8.5 1.3.3l.5-.2c.4-.3.6-.7.5-1.2z"/>',
  Lodging:
    '<path d="M6 22V4a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v18Z"/><path d="M6 12H4a2 2 0 0 0-2 2v6a2 2 0 0 0 2 2h2"/><path d="M18 9h2a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-2"/><path d="M10 6h4"/><path d="M10 10h4"/><path d="M10 14h4"/><path d="M10 18h4"/>',
  Restaurant:
    '<path d="M3 2v7c0 1.1.9 2 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6c0 1.1.9 2 2 2h3Zm0 0v7"/>',
  Transportation:
    '<path d="M19 17h2c.6 0 1-.4 1-1v-3c0-.9-.7-1.7-1.5-1.9C18.7 10.6 16 10 16 10s-1.3-1.4-2.2-2.3c-.5-.4-1.1-.7-1.8-.7H5c-.6 0-1.1.4-1.4.9l-1.4 2.9A3.7 3.7 0 0 0 2 12v4c0 .6.4 1 1 1h2"/><path d="M9 17h6"/><circle cx="7" cy="17" r="2"/><circle cx="17" cy="17" r="2"/>',
};
export function activityMarkerUrl(type: string, number?: number) {
  const kind = Object.hasOwn(markerGeometry, type) ? type : "Activity";
  const badge =
    number !== undefined && Number.isSafeInteger(number) && number > 0
      ? `<circle cx="33" cy="33" r="${number >= 100 ? 11 : 9}" fill="#b9edc6" stroke="#20372b" stroke-width="1.5"/><text x="33" y="33" dy=".35em" text-anchor="middle" fill="#143523" font-family="Arial,sans-serif" font-size="${number >= 100 ? 9 : 11}" font-weight="700">${number}</text>`
      : "";
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="46" height="46" viewBox="0 0 46 46" data-activity-type="${kind}"><circle cx="18" cy="18" r="16" fill="#20372b" stroke="#a0e7b9" stroke-width="1.5"/><svg x="8" y="8" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#d7f2df" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${markerGeometry[kind]}</svg>${badge}</svg>`;
  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}
