"use client";

import "leaflet/dist/leaflet.css";
import { useEffect, useMemo, useRef, useState } from "react";
import type * as Leaflet from "leaflet";
import { LocateFixed, MapPin, Search, X } from "lucide-react";
import type { BoxNowLocker } from "@/lib/checkout-options";
import { LockerPhoto } from "@/features/checkout/components/locker-photo";

/** BOX NOW's public list of Greek lockers (the one its own map widget loads). */
const LOCKERS_URL =
  "https://globallockersprod.z28.web.core.windows.net/PROD/greece/lockers/all.json";
/** Compartment size BOX NOW's widget asks for by default (fits any of our parcels). */
const PARCEL_SIZE = "3";
const GREECE: [[number, number], [number, number]] = [
  [34.8, 19.3],
  [41.8, 28.3],
];
const LIST_LIMIT = 40;
/** Above this many lockers on screen the list asks to zoom or search instead. */
const TOO_MANY = 400;

const CORAL = "#d97757";
const INK = "#1c1b1a";
const SAGE = "#7e8f7c";

type Locker = {
  id: string;
  lat: number;
  lng: number;
  name: string;
  address: string;
  postalCode: string;
  search: string;
  /** Normalised town and name, to rank lockers in the place searched first. */
  citySearch: string;
  nameSearch: string;
};

type RawLocker = {
  id?: string | number;
  lat?: string | number;
  lng?: string | number;
  title?: string;
  address?: string;
  postalCode?: string;
  sizes?: (string | number)[];
};

/** Lowercase, no accents, final sigma as sigma: "Καλαμαριά" ~ "καλαμαρια". */
function normalize(text: string) {
  return text
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/ς/g, "σ");
}

type LockerDetails = { image: string | null; note: string | null };
const detailsCache = new Map<string, Promise<LockerDetails>>();

/** One locker's photo and directions ("left of the shop entrance"). */
function loadDetails(id: string): Promise<LockerDetails> {
  let pending = detailsCache.get(id);
  if (!pending) {
    pending = fetch(LOCKERS_URL.replace(/all\.json$/, `${encodeURIComponent(id)}.json`))
      .then((res) => (res.ok ? res.json() : {}))
      .then((data: { image?: unknown; note?: unknown }) => ({
        image:
          typeof data.image === "string" && data.image.startsWith("https://") ? data.image : null,
        note: typeof data.note === "string" && data.note.trim() ? data.note.trim() : null,
      }))
      .catch(() => {
        detailsCache.delete(id);
        return { image: null, note: null };
      });
    detailsCache.set(id, pending);
  }
  return pending;
}

let lockersPromise: Promise<Locker[]> | null = null;

function loadLockers(): Promise<Locker[]> {
  lockersPromise ??= fetch(LOCKERS_URL)
    .then((res) => {
      if (!res.ok) throw new Error(`BOX NOW lockers: HTTP ${res.status}`);
      return res.json() as Promise<Record<string, RawLocker>>;
    })
    .then((data) =>
      Object.values(data).flatMap((raw): Locker[] => {
        const lat = Number(raw.lat);
        const lng = Number(raw.lng);
        if (raw.id == null || raw.id === "" || !Number.isFinite(lat) || !Number.isFinite(lng)) {
          return [];
        }
        if (!raw.sizes?.some((size) => String(size) === PARCEL_SIZE)) return [];
        const postalCode = String(raw.postalCode ?? "").trim();
        // "Street 1, City, 12345": the postcode is shown separately.
        const address = String(raw.address ?? "")
          .replace(new RegExp(`,\\s*${postalCode}\\s*$`), "")
          .trim();
        const name = String(raw.title ?? "").trim() || `BOX NOW #${raw.id}`;
        return [
          {
            id: String(raw.id),
            lat,
            lng,
            name,
            address,
            postalCode,
            search: normalize(`${name} ${address} ${postalCode}`),
            citySearch: normalize(address.split(",").at(-1) ?? ""),
            nameSearch: normalize(name),
          },
        ];
      })
    )
    .catch((error) => {
      lockersPromise = null; // allow a retry
      throw error;
    });
  return lockersPromise;
}

/** Rough distance, good enough to sort nearby lockers. */
function distance(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const x = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * (Math.PI / 180));
  const y = b.lat - a.lat;
  return Math.sqrt(x * x + y * y) * 111.32;
}

/** Lockers matching every search word: in that town first, then named after
 *  it (a street elsewhere can share the name), then the rest; nearest first. */
function searchLockers(
  lockers: Locker[],
  query: string,
  origin: { lat: number; lng: number }
) {
  const terms = query.split(/\s+/);
  return lockers
    .filter((l) => terms.every((t) => l.search.includes(t)))
    .map((l) => ({
      l,
      named: terms.every((t) => l.citySearch.includes(t))
        ? 0
        : terms.every((t) => l.nameSearch.includes(t))
          ? 1
          : 2,
      km: distance(origin, l),
    }))
    .sort((a, b) => a.named - b.named || a.km - b.km)
    .map((x) => x.l);
}

function formatKm(km: number) {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0)} km`;
}

export type BoxNowMapLabels = {
  title: string;
  search: string;
  nearMe: string;
  select: string;
  close: string;
  zoomHint: string;
  noResults: string;
  loading: string;
  loadError: string;
  retry: string;
};

export default function BoxNowMap({
  initialLockerId,
  onSelect,
  onClose,
  labels,
}: {
  initialLockerId?: string | null;
  onSelect: (locker: BoxNowLocker) => void;
  onClose: () => void;
  labels: BoxNowMapLabels;
}) {
  const mapEl = useRef<HTMLDivElement>(null);
  const listEl = useRef<HTMLDivElement>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const markersRef = useRef(new Map<string, Leaflet.CircleMarker>());
  const userMarkerRef = useRef<Leaflet.CircleMarker | null>(null);

  const [lockers, setLockers] = useState<Locker[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [selectedId, setSelectedId] = useState<string | null>(initialLockerId ?? null);
  const [query, setQuery] = useState("");
  const [view, setView] = useState<{
    bounds: Leaflet.LatLngBounds;
    center: Leaflet.LatLng;
    zoom: number;
  } | null>(null);
  const [userPos, setUserPos] = useState<{ lat: number; lng: number } | null>(null);
  const [locating, setLocating] = useState(false);

  // Load the lockers (once per visit; cached for later openings).
  useEffect(() => {
    let alive = true;
    loadLockers()
      .then((list) => {
        if (!alive) return;
        setLockers(list);
        setFailed(false);
      })
      .catch((error) => {
        console.error(error);
        if (alive) setFailed(true);
      });
    return () => {
      alive = false;
    };
  }, [attempt]);

  // Create the map.
  useEffect(() => {
    let cancelled = false;
    let map: Leaflet.Map | null = null;
    const markers = markersRef.current;
    void import("leaflet").then((L) => {
      if (cancelled || !mapEl.current) return;
      leafletRef.current = L;
      map = L.map(mapEl.current, {
        zoomControl: false,
        preferCanvas: true,
        attributionControl: true,
      });
      L.control.zoom({ position: "bottomright" }).addTo(map);
      // OpenStreetMap, toned down to warm greys by `.boxnow-map` in
      // globals.css so only the lockers carry colour.
      L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
        maxZoom: 19,
        attribution:
          '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
      }).addTo(map);
      map.fitBounds(GREECE);
      const update = () =>
        map && setView({ bounds: map.getBounds(), center: map.getCenter(), zoom: map.getZoom() });
      map.on("moveend", update);
      mapRef.current = map;
      update();
    });
    return () => {
      cancelled = true;
      map?.remove();
      mapRef.current = null;
      markers.clear();
      userMarkerRef.current = null;
    };
  }, []);

  // Plot the lockers.
  // The map exists once it has reported its first view.
  const mapReady = view !== null;

  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!L || !map || !lockers || !mapReady) return;
    const renderer = L.canvas({ padding: 0.3 });
    const markers = markersRef.current;
    for (const locker of lockers) {
      const marker = L.circleMarker([locker.lat, locker.lng], {
        renderer,
        radius: 5,
        color: "#ffffff",
        weight: 1.5,
        fillColor: CORAL,
        fillOpacity: 0.9,
      })
        .on("click", () => setSelectedId(locker.id))
        .addTo(map);
      markers.set(locker.id, marker);
    }
    // A locker chosen earlier: show it.
    const initial = initialLockerId ? lockers.find((l) => l.id === initialLockerId) : null;
    if (initial) map.setView([initial.lat, initial.lng], 15);
    return () => {
      for (const marker of markers.values()) marker.remove();
      markers.clear();
    };
  }, [lockers, mapReady, initialLockerId]);

  // Highlight the selected locker; smaller dots when the whole country shows.
  const zoom = view?.zoom ?? 6;
  useEffect(() => {
    const base = zoom < 8 ? 3.5 : zoom < 11 ? 4.5 : 6;
    for (const [id, marker] of markersRef.current) {
      const selected = id === selectedId;
      marker.setStyle({
        radius: selected ? 9 : base,
        fillColor: selected ? INK : CORAL,
        weight: selected ? 3 : 1.5,
      });
      if (selected) marker.bringToFront();
    }
  }, [selectedId, lockers, mapReady, zoom]);

  const selected = useMemo(
    () => lockers?.find((l) => l.id === selectedId) ?? null,
    [lockers, selectedId]
  );

  const origin = useMemo(
    () => userPos ?? (view ? { lat: view.center.lat, lng: view.center.lng } : null),
    [userPos, view]
  );
  const normalizedQuery = normalize(query.trim());

  const { items, tooMany } = useMemo(() => {
    if (!lockers || !view || !origin) return { items: [] as Locker[], tooMany: false };
    const byDistance = (a: Locker, b: Locker) => distance(origin, a) - distance(origin, b);
    if (normalizedQuery.length >= 2) {
      return {
        items: searchLockers(lockers, normalizedQuery, origin).slice(0, LIST_LIMIT),
        tooMany: false,
      };
    }
    const visible = lockers.filter((l) => view.bounds.contains([l.lat, l.lng]));
    if (visible.length > TOO_MANY && !userPos) return { items: [], tooMany: true };
    return { items: visible.sort(byDistance).slice(0, LIST_LIMIT), tooMany: false };
  }, [lockers, view, origin, normalizedQuery, userPos]);

  // Searching moves the map to the matches.
  useEffect(() => {
    const map = mapRef.current;
    const L = leafletRef.current;
    if (!map || !L || normalizedQuery.length < 2 || !lockers) return;
    const timer = window.setTimeout(() => {
      const center = map.getCenter();
      const ranked = searchLockers(lockers, normalizedQuery, { lat: center.lat, lng: center.lng });
      // Frame the area of the best match (other towns can share a street name).
      const best = ranked[0];
      if (!best) return;
      const matches = ranked.filter((l) => distance(best, l) < 25).slice(0, 40);
      map.fitBounds(L.latLngBounds(matches.map((l) => [l.lat, l.lng])), {
        padding: [40, 40],
        maxZoom: 15,
      });
    }, 450);
    return () => window.clearTimeout(timer);
  }, [normalizedQuery, lockers]);

  function choose(locker: Locker) {
    setSelectedId(locker.id);
    mapRef.current?.setView([locker.lat, locker.lng], Math.max(mapRef.current.getZoom(), 15));
  }

  function locate() {
    if (!navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        const here = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(here);
        setQuery("");
        const L = leafletRef.current;
        const map = mapRef.current;
        if (!L || !map) return;
        userMarkerRef.current?.remove();
        userMarkerRef.current = L.circleMarker([here.lat, here.lng], {
          radius: 7,
          color: "#ffffff",
          weight: 3,
          fillColor: SAGE,
          fillOpacity: 1,
        }).addTo(map);
        map.setView([here.lat, here.lng], 14);
      },
      () => setLocating(false),
      { enableHighAccuracy: false, timeout: 10_000, maximumAge: 300_000 }
    );
  }

  // Photo and directions of the selected locker.
  const [details, setDetails] = useState<{ id: string } & LockerDetails>();
  useEffect(() => {
    if (!selectedId) return;
    let alive = true;
    void loadDetails(selectedId).then((d) => {
      if (alive) setDetails({ id: selectedId, ...d });
    });
    return () => {
      alive = false;
    };
  }, [selectedId]);
  const selectedDetails = details && details.id === selectedId ? details : null;

  function confirm() {
    if (!selected) return;
    onSelect({
      id: selected.id,
      name: selected.name,
      address: selected.address,
      postalCode: selected.postalCode,
      image: selectedDetails?.image ?? null,
      note: selectedDetails?.note ?? null,
    });
  }

  // Bring the picked locker into view in the list.
  useEffect(() => {
    if (!selectedId) return;
    listEl.current
      ?.querySelector(`[data-locker="${CSS.escape(selectedId)}"]`)
      ?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [selectedId]);

  const listBody = failed ? (
    <div className="px-5 py-8 text-center text-sm text-ink-muted">
      <p>{labels.loadError}</p>
      <button
        type="button"
        onClick={() => setAttempt((n) => n + 1)}
        className="mt-3 rounded-full border border-ink px-4 py-2 text-[13px] text-ink hover:bg-ink hover:text-white"
      >
        {labels.retry}
      </button>
    </div>
  ) : !lockers ? (
    <p className="px-5 py-8 text-center text-sm text-ink-muted">{labels.loading}</p>
  ) : tooMany ? (
    <p className="px-5 py-8 text-center text-sm leading-relaxed text-ink-muted">
      {labels.zoomHint}
    </p>
  ) : items.length === 0 ? (
    <p className="px-5 py-8 text-center text-sm text-ink-muted">{labels.noResults}</p>
  ) : (
    <ul className="divide-y divide-oak/40">
      {items.map((locker) => {
        const isSelected = locker.id === selectedId;
        return (
          <li key={locker.id} data-locker={locker.id}>
            <button
              type="button"
              onClick={() => choose(locker)}
              aria-pressed={isSelected}
              className={`flex w-full items-start gap-3 px-5 py-3.5 text-left transition-colors ${
                isSelected ? "bg-oak-soft/70" : "hover:bg-oak-soft/40"
              }`}
            >
              <span
                className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                  isSelected ? "bg-ink" : "bg-coral"
                }`}
                aria-hidden
              />
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-medium leading-snug text-ink">
                  {locker.name.replace(/^BOX NOW\s+/i, "")}
                </span>
                <span className="mt-0.5 block text-[13px] leading-snug text-ink-muted">
                  {locker.address}
                  {locker.postalCode ? `, ${locker.postalCode}` : ""}
                </span>
              </span>
              {origin && (userPos || normalizedQuery.length < 2) ? (
                <span className="shrink-0 pt-0.5 text-xs tabular-nums text-ink-muted">
                  {formatKm(distance(origin, locker))}
                </span>
              ) : null}
            </button>
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-bg md:flex-row md:rounded-2xl">
      <aside className="flex min-h-0 flex-col border-oak/50 md:w-[380px] md:shrink-0 md:border-r max-md:order-2 max-md:h-[46%] max-md:border-t">
        <div className="flex items-center justify-between gap-3 px-5 pb-3 pt-4 max-md:hidden">
          <h2 className="font-serif text-xl text-ink">{labels.title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={labels.close}
            className="inline-flex h-9 w-9 items-center justify-center rounded-full text-ink-muted hover:bg-oak-soft hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="flex gap-2 px-5 pb-3 max-md:hidden">
          <SearchField value={query} onChange={setQuery} placeholder={labels.search} />
          <NearMeButton onClick={locate} busy={locating} label={labels.nearMe} />
        </div>
        <div ref={listEl} className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
          {listBody}
        </div>
        {selected ? (
          <div className="border-t border-oak/50 bg-white/80 px-5 py-4">
            <div className="flex gap-3 md:block">
              <LockerPhoto
                key={selected.id}
                src={selectedDetails?.image ?? null}
                loading={!selectedDetails}
                alt={selected.name}
                className="h-[76px] w-[104px] shrink-0 md:mb-3 md:h-[150px] md:w-full"
              />
              <div className="min-w-0">
                <p className="text-sm font-medium leading-snug text-ink">{selected.name}</p>
                <p className="mt-0.5 text-[13px] text-ink-muted">
                  {selected.address}
                  {selected.postalCode ? `, ${selected.postalCode}` : ""}
                </p>
                {selectedDetails?.note ? (
                  <p className="mt-1 line-clamp-2 text-[12px] italic leading-snug text-ink-muted">
                    {selectedDetails.note}
                  </p>
                ) : null}
              </div>
            </div>
            <button
              type="button"
              onClick={confirm}
              className="mt-3 inline-flex h-12 w-full items-center justify-center rounded-full bg-coral px-6 text-[12px] font-bold uppercase tracking-[0.12em] text-white transition-colors hover:bg-coral-dark"
            >
              {labels.select}
            </button>
          </div>
        ) : null}
      </aside>

      <div className="relative min-h-0 flex-1 max-md:order-1">
        {/* Phones: header and search float over the map. */}
        <div className="absolute inset-x-0 top-0 z-[500] space-y-2 p-3 md:hidden">
          <div className="flex items-center gap-2">
            <SearchField value={query} onChange={setQuery} placeholder={labels.search} />
            <button
              type="button"
              onClick={onClose}
              aria-label={labels.close}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-white text-ink shadow-[0_6px_20px_-10px_rgba(28,27,26,0.5)]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
          <NearMeButton onClick={locate} busy={locating} label={labels.nearMe} floating />
        </div>
        <div ref={mapEl} className="boxnow-map h-full w-full bg-oak-soft" />
      </div>
    </div>
  );
}

function SearchField({
  value,
  onChange,
  placeholder,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
}) {
  return (
    <label className="relative block min-w-0 flex-1">
      <Search
        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted"
        aria-hidden
      />
      <input
        type="search"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="h-11 w-full rounded-full border border-oak bg-white pl-10 pr-4 text-sm text-ink outline-none placeholder:text-ink-muted/70 focus:border-ink/40 max-md:border-transparent max-md:shadow-[0_6px_20px_-10px_rgba(28,27,26,0.5)]"
      />
    </label>
  );
}

function NearMeButton({
  onClick,
  busy,
  label,
  floating,
}: {
  onClick: () => void;
  busy: boolean;
  label: string;
  floating?: boolean;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={busy}
      className={`inline-flex h-11 shrink-0 items-center gap-1.5 rounded-full px-4 text-[13px] text-ink transition-colors disabled:opacity-60 ${
        floating
          ? "bg-white shadow-[0_6px_20px_-10px_rgba(28,27,26,0.5)]"
          : "border border-oak bg-white hover:border-ink/40"
      }`}
    >
      {busy ? (
        <MapPin className="h-4 w-4 animate-pulse" strokeWidth={1.75} />
      ) : (
        <LocateFixed className="h-4 w-4" strokeWidth={1.75} />
      )}
      {label}
    </button>
  );
}
