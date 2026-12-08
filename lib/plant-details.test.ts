import { afterEach, describe, expect, it, vi } from "vitest";
import { fetchPlantDetails, htmlToText, toPlantDetails } from "./inaturalist";

const HOST = "https://inaturalist-open-data.s3.amazonaws.com/photos";

afterEach(() => vi.unstubAllGlobals());

describe("htmlToText", () => {
  it("strips tags and decodes basic entities", () => {
    expect(htmlToText("<b>Омела</b> &amp; <i>Viscum</i>&nbsp;album")).toBe(
      "Омела & Viscum album",
    );
  });
  it("decodes numeric, hex and extra named entities", () => {
    expect(htmlToText("a&#8211;b &#x27;c&#x27; &laquo;d&raquo; e&nbsp;f &ndash; g")).toBe(
      "a–b 'c' «d» e f – g",
    );
  });
  it("leaves unknown or invalid entities as they are", () => {
    expect(htmlToText("&unknown; &#99999999999;")).toBe("&unknown; &#99999999999;");
  });
  it("keeps a gap between paragraphs and line breaks", () => {
    expect(htmlToText("<p>Раз.</p><p>Два.</p>")).toBe("Раз. Два.");
    expect(htmlToText("Раз.<br/>Два.<br>Три.")).toBe("Раз. Два. Три.");
    expect(htmlToText("<b>Омела</b>звичайна")).toBe("Омелазвичайна");
  });
  it("rejects NUL, surrogates and out-of-range code points", () => {
    expect(htmlToText("a&#0;b")).toBe("a&#0;b");
    expect(htmlToText("a&#xD800;b")).toBe("a&#xD800;b");
    expect(htmlToText("a&#x110000;b")).toBe("a&#x110000;b");
  });
  it("returns null for empty input", () => {
    expect(htmlToText(null)).toBeNull();
    expect(htmlToText("<b> </b>")).toBeNull();
  });
});

describe("toPlantDetails", () => {
  it("keeps only photos from allowed hosts and removes duplicates", () => {
    const d = toPlantDetails({
      taxon_photos: [
        { photo: { large_url: `${HOST}/1/large.jpg`, attribution: "(c) A" } },
        { photo: { large_url: `${HOST}/1/large.jpg` } },
        { photo: { large_url: "https://evil.example/x.jpg" } },
        { photo: { medium_url: `${HOST}/2/medium.jpg` } },
        { photo: null },
      ],
    });
    expect(d.photos.map((p) => p.url)).toEqual([
      `${HOST}/1/large.jpg`,
      `${HOST}/2/medium.jpg`,
    ]);
    expect(d.photos[0].attribution).toBe("(c) A");
  });
  it("falls back to medium_url when large_url is on an unlisted host", () => {
    const d = toPlantDetails({
      taxon_photos: [
        {
          photo: {
            large_url: "https://evil.example/large.jpg",
            medium_url: `${HOST}/3/medium.jpg`,
          },
        },
      ],
    });
    expect(d.photos.map((p) => p.url)).toEqual([`${HOST}/3/medium.jpg`]);
  });
  it("handles a taxon with no extra data", () => {
    expect(toPlantDetails({})).toEqual({
      photos: [],
      description: null,
      sourceUrl: null,
    });
  });
  it("accepts only https wikipedia links", () => {
    const ok = toPlantDetails({
      wikipedia_summary: "<b>x</b>",
      wikipedia_url: "https://uk.wikipedia.org/wiki/X",
    });
    expect(ok.sourceUrl).toBe("https://uk.wikipedia.org/wiki/X");
    const bad = toPlantDetails({
      wikipedia_summary: "x",
      wikipedia_url: "javascript:alert(1)",
    });
    expect(bad.sourceUrl).toBeNull();
  });
});

describe("fetchPlantDetails", () => {
  it("rejects on a non-200 response", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, status: 500 })));
    await expect(fetchPlantDetails(9001)).rejects.toThrow();
  });
  it("rejects on an empty results array", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({ ok: true, json: async () => ({ results: [] }) })),
    );
    await expect(fetchPlantDetails(9002)).rejects.toThrow();
  });
  it("caches successful responses", async () => {
    const fetchMock = vi.fn(async () => ({
      ok: true,
      json: async () => ({ results: [{ wikipedia_summary: "text" }] }),
    }));
    vi.stubGlobal("fetch", fetchMock);
    await fetchPlantDetails(9003);
    await fetchPlantDetails(9003);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });
});

describe("fetchPlantDetails requests", () => {
  afterEach(() => vi.useRealTimers());

  it("shares one in-flight request between callers", async () => {
    let resolveFetch!: (v: unknown) => void;
    const fetchMock = vi.fn(
      () => new Promise((resolve) => (resolveFetch = resolve)),
    );
    vi.stubGlobal("fetch", fetchMock);
    const a = fetchPlantDetails(9101);
    const b = fetchPlantDetails(9101);
    resolveFetch({ ok: true, json: async () => ({ results: [{}] }) });
    await Promise.all([a, b]);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it("lets one caller leave without cancelling the shared request", async () => {
    let resolveFetch!: (v: unknown) => void;
    vi.stubGlobal(
      "fetch",
      vi.fn(() => new Promise((resolve) => (resolveFetch = resolve))),
    );
    const leaver = new AbortController();
    const gone = fetchPlantDetails(9102, leaver.signal);
    const stays = fetchPlantDetails(9102);
    leaver.abort();
    await expect(gone).rejects.toThrow();
    resolveFetch({ ok: true, json: async () => ({ results: [{}] }) });
    await expect(stays).resolves.toBeTruthy();
  });

  it("gives up after the timeout so the modal can show an error", async () => {
    vi.useFakeTimers();
    vi.stubGlobal(
      "fetch",
      vi.fn(
        (_url: string, init: { signal: AbortSignal }) =>
          new Promise((_, reject) => {
            init.signal.addEventListener("abort", () =>
              reject(new DOMException("Aborted", "AbortError")),
            );
          }),
      ),
    );
    const result = fetchPlantDetails(9103);
    const assertion = expect(result).rejects.toThrow();
    await vi.advanceTimersByTimeAsync(10_001);
    await assertion;
  });
});
