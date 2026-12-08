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
