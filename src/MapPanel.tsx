import { useEffect, useMemo, useRef, useState } from "react";
import {
  MapPin,
  Navigation,
  ExternalLink,
  RefreshCw,
  Info,
  TriangleAlert,
} from "lucide-react";
import type { Entity, Entry } from "./model";
import { api, demo } from "./store";
import { Notice, Button } from "./ui";
import FlightSketch from "./FlightSketch";
import MapPopover from "./MapPopover";
import {
  activityNumbers,
  activityMarkerUrl,
  ActivityMapSymbol,
} from "./activityIdentity";
import { flightConnections } from "./flights";
import {
  hasTransportLocation,
  resolveTransportLocation,
  transportMapEndpoints,
  transportMode,
  transportQuery,
} from "./transport";
import { useTransportRoutes } from "./transportRoutes";
import {
  activityLegs,
  formatRouteDistance,
  useActivityRoutes,
} from "./activityRoutes";
import { createCoordinateLookup } from "./placeCoordinates";
declare global {
  interface Window {
    google: any;
    wayfarerMapsReady: () => void;
    gm_authFailure: () => void;
  }
}
let mapsPromise: Promise<void> | undefined;
function loadMaps() {
  if (window.google?.maps) return Promise.resolve();
  if (mapsPromise) return mapsPromise;
  mapsPromise = new Promise((resolve, reject) => {
    const s = document.createElement("script");
    const fail = (message: string) => {
      clearTimeout(timeout);
      mapsPromise = undefined;
      s.remove();
      reject(Error(message));
    };
    const timeout = setTimeout(
      () =>
        fail(
          "Google Maps took too long to load. Check your connection and try again.",
        ),
      15000,
    );
    window.wayfarerMapsReady = () => {
      clearTimeout(timeout);
      resolve();
    };
    s.src = `https://maps.googleapis.com/maps/api/js?key=${import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY}&callback=wayfarerMapsReady&libraries=geometry&loading=async`;
    s.onerror = () =>
      fail(
        "Google Maps could not load. Check connectivity and key restrictions.",
      );
    document.head.appendChild(s);
  });
  return mapsPromise;
}
export default function MapPanel({
  entries,
  contextEntries = entries,
  selected,
  onSelect,
  tripId,
  mode = "WALK",
  expanded = false,
  lookupPlace,
}: {
  entries: Entity<Entry>[];
  contextEntries?: Entity<Entry>[];
  selected: string;
  onSelect: (id: string) => void;
  tripId: string;
  mode?: string;
  expanded?: boolean;
  lookupPlace?: (
    id: string,
  ) => Promise<{ location: { latitude: number; longitude: number } }>;
}) {
  const ref = useRef<HTMLDivElement>(null),
    map = useRef<any>(null),
    markers = useRef(new Map<string, any>()),
    paths = useRef<any[]>([]),
    groundPaths = useRef(new Map<string, any>()),
    selectedRef = useRef(selected),
    [error, setError] = useState(""),
    [ready, setReady] = useState(false),
    [retry, setRetry] = useState(0);
  const onSelectRef = useRef(onSelect);
  const fallbackLookup = useMemo(
    () => createCoordinateLookup(tripId, api),
    [tripId],
  );
  const resolvePlace = lookupPlace || fallbackLookup;
  onSelectRef.current = onSelect;
  selectedRef.current = selected;
  const flights = flightConnections(entries, contextEntries);
  const transportEstimates = useTransportRoutes(entries, contextEntries);
  const activityEstimates = useActivityRoutes(entries);
  const groundTrips = entries.filter(
    (entry) => entry.data.type === "Transportation",
  );
  const groundEndpoints = groundTrips.flatMap((entry) =>
    transportMapEndpoints(entry, contextEntries),
  );
  const mapEntries = [
    ...new Map(
      [
        ...entries.filter(
          (entry) =>
            entry.data.type !== "Transportation" || !entry.data.transport,
        ),
        ...groundEndpoints.map((endpoint) => endpoint.entry),
        ...flights.flatMap((flight) => [flight.from, flight.to]),
      ].map((entry) => [entry.id, entry]),
    ).values(),
  ];
  const numbers = activityNumbers(entries);
  const positions = useRef(new Map<string, { lat: number; lng: number }>());
  const locationKey = JSON.stringify(
    mapEntries.map((e) => [
      e.id,
      e.data.placeId,
      e.data.lat,
      e.data.lng,
      e.data.date,
      e.data.type,
      e.data.flight?.arrivalId,
      e.data.arrival?.fromId,
      e.data.arrival?.mode,
    ]),
  );
  const routeKey = JSON.stringify([
    groundTrips.map((entry) => [
      entry.id,
      transportQuery(entry, contextEntries)?.key,
      transportEstimates[entry.id],
    ]),
    Object.entries(activityEstimates)
      .filter(([, result]) => result.polyline)
      .map(([id, result]) => [
        id,
        result.polyline,
        result.distanceMeters,
        result.mode,
      ]),
  ]);
  const [mapVersion, setMapVersion] = useState(0);
  const [routeWarnings, setRouteWarnings] = useState<string[]>([]);
  const configured = !demo && !!import.meta.env.VITE_GOOGLE_MAPS_BROWSER_KEY;
  const located = mapEntries.filter(
    (e) => (e.data.lat != null && e.data.lng != null) || e.data.placeId,
  );
  useEffect(() => {
    if (!configured || !navigator.onLine) return;
    setReady(false);
    setError("");
    window.gm_authFailure = () =>
      setError(
        "Google Maps authorization or billing failed. Check key restrictions and enabled APIs. Your itinerary is still available.",
      );
    let canceled = false;
    // Reserve each map instance before loading Google's browser SDK. The public
    // browser key still requires Google-side restrictions and quotas.
    api("map", tripId)
      .then(() => {
        if (!canceled) return loadMaps();
      })
      .then(() => {
        if (canceled) return;
        map.current = new window.google.maps.Map(ref.current, {
          center: { lat: 0, lng: 0 },
          zoom: 2,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          gestureHandling: "cooperative",
          zoomControl: true,
        });
        setMapVersion((version) => version + 1);
        setReady(true);
      })
      .catch((e) => {
        if (!canceled) setError(e.message);
      });
    return () => {
      canceled = true;
    };
  }, [configured, retry, tripId]);
  useEffect(() => {
    if (!ready) return;
    let active = true;
    markers.current.forEach((m) => m.setMap(null));
    paths.current.forEach((p) => p.setMap(null));
    markers.current.clear();
    paths.current = [];
    groundPaths.current.clear();
    setRouteWarnings([]);
    positions.current.clear();
    const bounds = new window.google.maps.LatLngBounds();
    async function draw() {
      const routeLabel = (position: any, text: string, id: string) => {
        const label = new window.google.maps.Marker({
          position,
          map: map.current,
          icon: { path: "M 0,0", scale: 0 },
          label: {
            text,
            color: "#163d2c",
            fontSize: "12px",
            fontWeight: "600",
            className: "map-route-distance",
          },
          title: text,
          zIndex: 5,
        });
        label.addListener?.("click", () => onSelectRef.current(id));
        paths.current.push(label);
      };
      for (let i = 0; i < located.length; i++) {
        const e = located[i];
        let lat = e.data.lat,
          lng = e.data.lng;
        if (e.data.placeId && !demo) {
          try {
            const p = await resolvePlace(e.data.placeId);
            lat = p.location.latitude;
            lng = p.location.longitude;
          } catch (err: any) {
            if (active) setError(err.message);
            continue;
          }
        }
        if (!active) return;
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          setError(
            "A place has no usable coordinates. Edit its location or try searching for it again.",
          );
          continue;
        }
        const position = { lat: lat!, lng: lng! };
        positions.current.set(e.id, position);
        const marker = new window.google.maps.Marker({
          position,
          map: map.current,
          icon: {
            url: activityMarkerUrl(e.data.type, numbers[e.id]),
            scaledSize: new window.google.maps.Size(46, 46),
            anchor: new window.google.maps.Point(18, 18),
          },
          title: e.data.title,
          zIndex: e.id === selected ? 10 : 1,
        });
        marker.addListener("click", () =>
          onSelectRef.current(
            entries.some((entry) => entry.id === e.id)
              ? e.id
              : flights.find((flight) => flight.to.id === e.id)?.from.id ||
                  groundEndpoints.find((endpoint) => endpoint.entry.id === e.id)
                    ?.ownerId ||
                  e.id,
          ),
        );
        markers.current.set(e.id, marker);
        bounds.extend(position);
      }
      const points = [...positions.current.values()];
      if (points.length === 1) {
        map.current.setCenter(points[0]);
        map.current.setZoom(15);
      } else if (points.length > 1) map.current.fitBounds(bounds, 50);
      for (const flight of flights) {
        const from = positions.current.get(flight.from.id),
          to = positions.current.get(flight.to.id);
        if (!from || !to) {
          setRouteWarnings((w) => [
            ...new Set([
              ...w,
              "Flight connection needs a map location on both airport stops.",
            ]),
          ]);
          continue;
        }
        const path = new window.google.maps.Polyline({
          path: [from, to],
          geodesic: true,
          strokeColor: "#79b8de",
          strokeOpacity: 0,
          strokeWeight: 3,
          icons: [
            {
              icon: {
                path: "M 0,-1 0,1",
                strokeOpacity: 1,
                strokeColor: "#79b8de",
                strokeWeight: 2,
                scale: 3,
              },
              offset: "0",
              repeat: "14px",
            },
          ],
          map: map.current,
          clickable: true,
        });
        path.addListener?.("click", () =>
          onSelectRef.current(
            entries.some((entry) => entry.id === flight.from.id)
              ? flight.from.id
              : flight.to.id,
          ),
        );
        paths.current.push(path);
        if (numbers[flight.from.id] && numbers[flight.to.id])
          routeLabel(
            { lat: (from.lat + to.lat) / 2, lng: (from.lng + to.lng) / 2 },
            `${numbers[flight.from.id]} → ${numbers[flight.to.id]} · Flight`,
            flight.from.id,
          );
      }
      for (const transport of groundTrips) {
        const result = transportEstimates[transport.id];
        if (result?.warnings?.length)
          setRouteWarnings((w) => [...new Set([...w, ...result.warnings!])]);
        if (result?.state === "error")
          setRouteWarnings((w) => [
            ...new Set([...w, `${transport.data.title}: ${result.error}`]),
          ]);
        if (!result?.polyline) continue;
        const path = new window.google.maps.Polyline({
          path: window.google.maps.geometry.encoding.decodePath(
            result.polyline,
          ),
          strokeColor:
            selectedRef.current === transport.id ? "#278659" : "#69887b",
          strokeWeight: selectedRef.current === transport.id ? 6 : 3,
          strokeOpacity: selectedRef.current === transport.id ? 1 : 0.65,
          zIndex: selectedRef.current === transport.id ? 5 : 1,
          map: map.current,
        });
        groundPaths.current.set(transport.id, path);
        path.addListener?.("click", () => onSelectRef.current(transport.id));
        paths.current.push(path);
        const from = transport.data.transport?.from?.entryId,
          to = transport.data.transport?.to?.entryId;
        if (from && to && numbers[from] && numbers[to]) {
          const decoded = window.google.maps.geometry.encoding.decodePath(
            result.polyline,
          );
          if (decoded.length)
            routeLabel(
              decoded[Math.floor(decoded.length / 2)],
              `${numbers[from]} → ${numbers[to]}${result.distanceMeters !== undefined ? ` · ${formatRouteDistance(result.distanceMeters)}` : ""}`,
              transport.id,
            );
        }
      }
      for (const leg of activityLegs(entries)) {
        const result = activityEstimates[leg.entry.id];
        if (!result?.polyline) continue;
        const decoded = window.google.maps.geometry.encoding.decodePath(
          result.polyline,
        );
        const path = new window.google.maps.Polyline({
          path: decoded,
          strokeColor:
            selectedRef.current === leg.entry.id ? "#278659" : "#69887b",
          strokeWeight: selectedRef.current === leg.entry.id ? 6 : 3,
          strokeOpacity: result.mode === "WALK" ? 0 : 0.8,
          ...(result.mode === "WALK"
            ? {
                icons: [
                  {
                    icon: { path: "M 0,-1 0,1", strokeOpacity: 1, scale: 2 },
                    offset: "0",
                    repeat: "9px",
                  },
                ],
              }
            : {}),
          map: map.current,
        });
        groundPaths.current.set(leg.entry.id, path);
        path.addListener?.("click", () => onSelectRef.current(leg.entry.id));
        paths.current.push(path);
        if (result.distanceMeters !== undefined && decoded.length) {
          routeLabel(
            decoded[Math.floor(decoded.length / 2)],
            `${numbers[leg.previous.id]} → ${numbers[leg.entry.id]} · ${formatRouteDistance(result.distanceMeters)}`,
            leg.entry.id,
          );
        }
      }
    }
    void draw();
    return () => {
      active = false;
      markers.current.forEach((m) => m.setMap(null));
      paths.current.forEach((p) => p.setMap(null));
    };
  }, [ready, mapVersion, locationKey, routeKey, tripId, resolvePlace]);
  useEffect(() => {
    for (const [id, path] of groundPaths.current)
      path.setOptions?.({
        strokeColor: id === selected ? "#278659" : "#69887b",
        strokeWeight: id === selected ? 6 : 3,
        strokeOpacity:
          activityEstimates[id]?.mode === "WALK"
            ? 0
            : id === selected
              ? 1
              : 0.65,
        zIndex: id === selected ? 5 : 1,
      });
    for (const [id, marker] of markers.current)
      marker.setZIndex?.(
        id === selected ||
          groundEndpoints.some(
            (point) => point.ownerId === selected && point.entry.id === id,
          )
          ? 10
          : 1,
      );
    const endpoint = groundEndpoints.find(
      (point) => point.ownerId === selected,
    );
    const marker =
      markers.current.get(selected) ||
      (endpoint && markers.current.get(endpoint.entry.id));
    if (marker && window.google?.maps) {
      const position =
        positions.current.get(selected) ||
        (endpoint && positions.current.get(endpoint.entry.id));
      if (position) map.current?.panTo?.(position);
      marker.setAnimation(window.google.maps.Animation.BOUNCE);
      const timer = setTimeout(() => marker.setAnimation(null), 700);
      return () => clearTimeout(timer);
    }
  }, [selected, ready, routeKey, locationKey]);
  useEffect(() => {
    for (const entry of mapEntries)
      markers.current.get(entry.id)?.setTitle(entry.data.title);
  }, [mapEntries.map((e) => `${e.id}:${e.data.title}`).join()]);
  const unlinkedFlights = entries.filter(
    (entry) =>
      entry.data.type === "Flight" &&
      !flights.some((flight) => flight.from.id === entry.id),
  );
  const noteCount =
    routeWarnings.length +
    (error ? 1 : 0) +
    (!navigator.onLine ? 1 : 0) +
    (unlinkedFlights.length ? 1 : 0);
  const cardAlertCount = noteCount + (!configured ? 1 : 0);
  const mapNotices = (
    <>
      {unlinkedFlights.length > 0 && (
        <p className="flight-map-note">
          Link the flight’s arrival-airport stop in Edit plan to show its
          connection. Flights don’t use road directions.
        </p>
      )}
      {routeWarnings.map((warning) => (
        <Notice key={warning}>{warning}</Notice>
      ))}
      {configured && !navigator.onLine && (
        <Notice>
          Offline · live Google maps require internet. Saved itinerary details
          remain available.
        </Notice>
      )}
      {error && (
        <Notice tone="error">
          {error}
          <Button
            onClick={() => {
              setError("");
              setRetry(retry + 1);
            }}
          >
            <RefreshCw size={14} />
            Retry map
          </Button>
        </Notice>
      )}
      {!configured && (
        <p className="map-caption">
          Live map is not configured. Your saved places stay here offline. Live
          maps, directions, and place search need configured Google services.
        </p>
      )}
    </>
  );
  const routeLegend = (flights.length > 0 || groundTrips.length > 0) && (
    <div className="flight-map-legend">
      {flights.length > 0 && (
        <span>
          <i className="flight-line-key" />
          Flight connection
        </span>
      )}
      <span>
        <i className="ground-line-key" />
        Ground route
      </span>
    </div>
  );
  const activeGround =
    groundTrips.find((entry) => entry.id === selected) ||
    (groundTrips.length === 1 ? groundTrips[0] : undefined);
  const fromLocation = resolveTransportLocation(
    activeGround?.data.transport?.from,
    contextEntries,
  );
  const toLocation = resolveTransportLocation(
    activeGround?.data.transport?.to,
    contextEntries,
  );
  const directionsParams = new URLSearchParams({ api: "1" });
  const linkedRoute =
    activeGround &&
    hasTransportLocation(fromLocation) &&
    hasTransportLocation(toLocation);
  if (linkedRoute) {
    for (const [side, point] of [
      ["origin", fromLocation!],
      ["destination", toLocation!],
    ] as const) {
      directionsParams.set(
        side,
        point.placeId ? point.label : `${point.lat},${point.lng}`,
      );
      if (point.placeId)
        directionsParams.set(`${side}_place_id`, point.placeId);
    }
    const method = transportMode(activeGround.data.transport!.method);
    directionsParams.set(
      "travelmode",
      (
        {
          WALK: "walking",
          DRIVE: "driving",
          BICYCLE: "bicycling",
          TRANSIT: "transit",
        } as Record<string, string>
      )[method] || "driving",
    );
  } else {
    directionsParams.set(
      "destination",
      located.at(-1)?.data.address || located.at(-1)?.data.title || "",
    );
    directionsParams.set(
      "travelmode",
      (
        {
          WALK: "walking",
          DRIVE: "driving",
          BICYCLE: "bicycling",
          TRANSIT: "transit",
        } as Record<string, string>
      )[mode] || "walking",
    );
  }
  const destinationOnly =
    linkedRoute && !transportMode(activeGround.data.transport!.method);
  const destinationParams = new URLSearchParams({
    api: "1",
    query: toLocation?.placeId
      ? toLocation.label
      : `${toLocation?.lat},${toLocation?.lng}`,
  });
  if (toLocation?.placeId)
    destinationParams.set("query_place_id", toLocation.placeId);
  const directionsLabel = destinationOnly
    ? "Open destination in Google Maps"
    : "Open Google Maps directions";
  const directionsLink = located.length > 0 && (
    <a
      aria-label={directionsLabel}
      title={directionsLabel}
      target="_blank"
      rel="noreferrer"
      href={
        destinationOnly
          ? `https://www.google.com/maps/search/?${destinationParams}`
          : `https://www.google.com/maps/dir/?${directionsParams}`
      }
    >
      <ExternalLink size={18} />
    </a>
  );
  const mapDetails = (
    <>
      {mapNotices}
      {routeLegend}
      <div className="map-footer">
        <span className="small-icon">
          <Navigation size={15} />
          {configured
            ? "Live map · internet required"
            : "Live map is not configured"}
        </span>
        {directionsLink}
      </div>
    </>
  );
  return (
    <section
      className={
        "map-card" + (expanded ? " expanded map-focus-card" : " compact-map")
      }
      aria-label="Trip locations map"
    >
      {configured ? (
        <>
          <div ref={ref} className="google-map" />
          {!ready && !error && navigator.onLine && (
            <div className="notice map-loading" role="status">
              Loading live Google map…
            </div>
          )}
        </>
      ) : !tripId.startsWith("demo") && !(demo && flights.length) ? (
        <div className="empty">
          <MapPin size={28} />
          <h3>Your places, ready to connect</h3>
          <p>
            Configure Google Maps for a live view. Keep adding addresses and
            coordinates to your itinerary offline.
          </p>
        </div>
      ) : flights.length ? (
        <FlightSketch
          entries={mapEntries}
          numbers={numbers}
          flights={flights}
          focused={flights[0]}
          fitMode="all"
          localIds={[]}
          onSelect={(id) =>
            onSelectRef.current(
              entries.some((entry) => entry.id === id)
                ? id
                : flights[0]?.from.id || id,
            )
          }
        />
      ) : (
        <div className="sketch">
          <svg
            viewBox="0 0 440 310"
            aria-label="Illustrative Tokyo area sketch, not a navigational map"
            role="img"
          >
            <defs>
              <pattern
                id="grid"
                width="44"
                height="37"
                patternUnits="userSpaceOnUse"
                patternTransform="rotate(-12)"
              >
                <path
                  d="M 44 0 L 0 0 0 37"
                  fill="none"
                  stroke="var(--map-road)"
                  strokeWidth="8"
                />
              </pattern>
            </defs>
            <rect width="440" height="310" fill="var(--map-bg)" />
            <path
              d="M350 -20 Q280 70 348 155 T320 350"
              fill="none"
              stroke="var(--map-water)"
              strokeWidth="32"
            />
            <path
              d="M120 90 Q170 60 220 112 L242 190 156 205 105 160Z"
              fill="var(--map-park)"
            />
            <rect width="440" height="310" fill="url(#grid)" />
            <text x="61" y="67">
              SHINJUKU
            </text>
            <text x="180" y="224">
              SHIBUYA
            </text>
            <text x="277" y="128">
              CHIYODA
            </text>
            <text x="150" y="154" className="park-label">
              Gyoen garden
            </text>
            {located.slice(0, 8).map((e, i) => {
              const x = 80 + ((i * 97) % 290),
                y = 90 + ((i * 53) % 145);
              return (
                <g
                  key={e.id}
                  tabIndex={0}
                  role="button"
                  aria-label={`Select ${e.data.title}`}
                  onKeyDown={(ev) => {
                    if (ev.key === "Enter" || ev.key === " ") {
                      ev.preventDefault();
                      onSelect(e.id);
                    }
                  }}
                  onClick={() => onSelect(e.id)}
                  className="map-pin"
                >
                  <g transform={`translate(${x - 18} ${y - 18})`}>
                    <ActivityMapSymbol
                      type={e.data.type}
                      number={numbers[e.id]}
                    />
                  </g>
                </g>
              );
            })}
          </svg>
          <span className="sketch-label">
            Illustrative area sketch · not for navigation
          </span>
        </div>
      )}
      {expanded ? (
        <MapPopover
          label={
            error
              ? "Map issue"
              : noteCount
                ? `Route notes (${noteCount})`
                : "Map information"
          }
          className={`map-focus-notes ${error ? "has-map-error" : ""}`}
          attention={error}
          icon={
            <>
              <Info size={15} />
              <span>
                {error
                  ? "Map issue"
                  : noteCount
                    ? `${noteCount} ${noteCount === 1 ? "note" : "notes"}`
                    : "Info"}
              </span>
            </>
          }
        >
          {mapDetails}
        </MapPopover>
      ) : (
        <>
          {cardAlertCount > 0 && (
            <MapPopover
              label={error ? "Map issue" : `Route alerts (${cardAlertCount})`}
              className="map-alerts"
              attention={error}
              icon={<TriangleAlert size={21} aria-hidden="true" />}
            >
              <h3 className="map-alerts-title">
                <TriangleAlert size={17} aria-hidden="true" />
                Route alerts
              </h3>
              {mapNotices}
            </MapPopover>
          )}
          {(located.length > 0 || flights.length > 0) && (
            <div className="map-card-key">
              {routeLegend}
              {directionsLink}
            </div>
          )}
        </>
      )}
    </section>
  );
}
