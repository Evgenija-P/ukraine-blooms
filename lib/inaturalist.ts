import { PHOTO_HOSTS } from "./photo-hosts";

export const API_BASE = "https://api.inaturalist.org/v1";
export const PAGE_SIZE = 24;

const PLACE_ID = 8860; // Ukraine
const TAXON_ID = 47125; // flowering plants (Angiospermae)

type ApiTaxon = {
  id: number;
  name: string;
  preferred_common_name?: string;
  default_photo?: { medium_url?: string; attribution?: string } | null;
};

type ApiSpeciesCount = { count: number; taxon: ApiTaxon };

type ApiResponse = { total_results: number; results: ApiSpeciesCount[] };

export type PlantCardData = {
  id: number;
  name: string;
  latin: string;
  hasLocalName: boolean;
  count: number;
  photoUrl: string | null;
  attribution: string | null;
};

export type SpeciesCountsPage = {
  totalResults: number;
  plants: PlantCardData[];
};

function safePhotoUrl(url: string | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      (PHOTO_HOSTS as readonly string[]).includes(parsed.hostname)
      ? url
      : null;
  } catch {
    return null;
  }
}

export function toPlantCard({ count, taxon }: ApiSpeciesCount): PlantCardData {
  const local = taxon.preferred_common_name?.trim();
  const hasLocalName = Boolean(local) && local !== taxon.name;
  return {
    id: taxon.id,
    name: hasLocalName && local ? local : taxon.name,
    latin: taxon.name,
    hasLocalName,
    count,
    photoUrl: safePhotoUrl(taxon.default_photo?.medium_url),
    attribution: taxon.default_photo?.attribution ?? null,
  };
}

export async function fetchSpeciesCounts(
  page: number,
  signal?: AbortSignal,
  query?: string,
): Promise<SpeciesCountsPage> {
  const params = new URLSearchParams({
    place_id: String(PLACE_ID),
    taxon_id: String(TAXON_ID),
    locale: "uk",
    per_page: String(PAGE_SIZE),
    page: String(page),
  });
  if (query) {
    params.set("q", query);
    params.set("search_on", "names");
  }
  const res = await fetch(`${API_BASE}/observations/species_counts?${params}`, {
    signal,
  });
  if (!res.ok) {
    throw new Error(`iNaturalist API responded with ${res.status}`);
  }
  const data = (await res.json()) as Partial<ApiResponse>;
  if (!Array.isArray(data.results) || typeof data.total_results !== "number") {
    throw new Error("Unexpected iNaturalist API response shape");
  }
  return {
    totalResults: data.total_results,
    plants: data.results.map(toPlantCard),
  };
}

// ---- Plant details (modal) ----

type ApiTaxonPhoto = {
  photo?: {
    medium_url?: string;
    large_url?: string;
    attribution?: string;
  } | null;
};

type ApiTaxonDetails = {
  taxon_photos?: ApiTaxonPhoto[];
  wikipedia_summary?: string | null;
  wikipedia_url?: string | null;
};

export type PlantPhoto = { url: string; attribution: string | null };

export type PlantDetails = {
  photos: PlantPhoto[];
  description: string | null;
  sourceUrl: string | null;
};

const MAX_PHOTOS = 20;

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
  ndash: "–",
  mdash: "—",
  laquo: "«",
  raquo: "»",
  hellip: "…",
  lsquo: "‘",
  rsquo: "’",
  ldquo: "“",
  rdquo: "”",
  deg: "°",
  times: "×",
  middot: "·",
  copy: "©",
};

function decodeEntity(match: string, body: string): string {
  if (body[0] === "#") {
    const hex = body[1] === "x" || body[1] === "X";
    const code = parseInt(body.slice(hex ? 2 : 1), hex ? 16 : 10);
    const valid =
      Number.isInteger(code) &&
      code > 0 &&
      code <= 0x10ffff &&
      !(code >= 0xd800 && code <= 0xdfff);
    return valid ? String.fromCodePoint(code) : match;
  }
  return NAMED_ENTITIES[body.toLowerCase()] ?? match;
}

/** Turns the API's HTML snippet into plain text. Returns null when nothing is left. */
export function htmlToText(html: string | null | undefined): string | null {
  if (!html) return null;
  const text = html
    // Block-level tags separate text; inline tags (<b>, <i>) just disappear.
    .replace(/<\/?(?:p|br|li|ul|ol|div|h[1-6]|tr|blockquote)\b[^>]*>/gi, " ")
    .replace(/<[^>]*>/g, "")
    .replace(/&(#x[0-9a-f]+|#[0-9]+|[a-z]+);/gi, decodeEntity)
    .replace(/\s+/g, " ")
    .trim();
  return text || null;
}

function safeWikipediaUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:" &&
      parsed.hostname.endsWith(".wikipedia.org")
      ? url
      : null;
  } catch {
    return null;
  }
}

export function toPlantDetails(taxon: ApiTaxonDetails): PlantDetails {
  const photos: PlantPhoto[] = [];
  const seen = new Set<string>();
  for (const item of taxon.taxon_photos ?? []) {
    const url =
      safePhotoUrl(item.photo?.large_url) ??
      safePhotoUrl(item.photo?.medium_url);
    if (!url || seen.has(url)) continue;
    seen.add(url);
    photos.push({ url, attribution: item.photo?.attribution ?? null });
    if (photos.length >= MAX_PHOTOS) break;
  }
  const description = htmlToText(taxon.wikipedia_summary);
  return {
    photos,
    description,
    sourceUrl: description ? safeWikipediaUrl(taxon.wikipedia_url) : null,
  };
}

const REQUEST_TIMEOUT_MS = 10_000;

const detailsCache = new Map<number, PlantDetails>();
const inflight = new Map<number, Promise<PlantDetails>>();

export function getCachedPlantDetails(id: number): PlantDetails | undefined {
  return detailsCache.get(id);
}

async function loadPlantDetails(id: number): Promise<PlantDetails> {
  // Own controller: a caller leaving must not cancel the request for others.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
  try {
    const res = await fetch(`${API_BASE}/taxa/${id}?locale=uk`, {
      signal: controller.signal,
    });
    if (!res.ok) {
      throw new Error(`iNaturalist API responded with ${res.status}`);
    }
    const data = (await res.json()) as { results?: ApiTaxonDetails[] };
    const taxon = Array.isArray(data.results) ? data.results[0] : undefined;
    if (!taxon || typeof taxon !== "object") {
      throw new Error("Unexpected iNaturalist API response shape");
    }
    const details = toPlantDetails(taxon);
    detailsCache.set(id, details);
    return details;
  } finally {
    clearTimeout(timer);
  }
}

export function fetchPlantDetails(
  id: number,
  signal?: AbortSignal,
): Promise<PlantDetails> {
  const cached = detailsCache.get(id);
  if (cached) return Promise.resolve(cached);
  let request = inflight.get(id);
  if (!request) {
    request = loadPlantDetails(id).finally(() => inflight.delete(id));
    inflight.set(id, request);
  }
  if (!signal) return request;
  const shared = request;
  // The caller can stop waiting; the shared request keeps going for others.
  return new Promise<PlantDetails>((resolve, reject) => {
    const abort = () => reject(new DOMException("Aborted", "AbortError"));
    if (signal.aborted) return abort();
    signal.addEventListener("abort", abort, { once: true });
    shared.then(resolve, reject).finally(() =>
      signal.removeEventListener("abort", abort),
    );
  });
}
