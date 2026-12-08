"use client";

import { useEffect, useRef, useState } from "react";
import {
  fetchSpeciesCounts,
  PAGE_SIZE,
  type PlantCardData,
} from "@/lib/inaturalist";
import PlantCard from "./PlantCard";
import PlantModal from "./PlantModal";

type LoadState = "loading" | "error" | "ready";
type MoreState = "idle" | "loading" | "error";

function mergeUnique(prev: PlantCardData[], next: PlantCardData[]) {
  const seen = new Set(prev.map((p) => p.id));
  return [...prev, ...next.filter((p) => !seen.has(p.id))];
}

function Spinner() {
  return (
    <span
      aria-hidden="true"
      className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-emerald-600"
    />
  );
}

export default function PlantCatalog() {
  const [plants, setPlants] = useState<PlantCardData[]>([]);
  const [total, setTotal] = useState(0);
  const [loadedPages, setLoadedPages] = useState(0);
  const [state, setState] = useState<LoadState>("loading");
  const [moreState, setMoreState] = useState<MoreState>("idle");
  const [attempt, setAttempt] = useState(0);
  const [input, setInput] = useState("");
  const [applied, setApplied] = useState("");
  const [selected, setSelected] = useState<PlantCardData | null>(null);
  const moreController = useRef<AbortController | null>(null);
  const loadingMore = useRef(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    fetchSpeciesCounts(1, controller.signal, applied)
      .then((data) => {
        // A response can resolve after the request was aborted; ignore it.
        if (controller.signal.aborted) return;
        setPlants(data.plants);
        setTotal(data.totalResults);
        setLoadedPages(1);
        setState("ready");
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("Failed to load plants", err);
        setState("error");
      });
    return () => controller.abort();
  }, [attempt, applied]);

  useEffect(() => () => moreController.current?.abort(), []);

  function retry() {
    setState("loading");
    setAttempt((n) => n + 1);
  }

  function applyQuery(next: string) {
    if (next === applied) {
      if (state === "error") retry();
      return;
    }
    // Drop any in-flight "load more" so it cannot append to the new results.
    moreController.current?.abort();
    loadingMore.current = false;
    setMoreState("idle");
    setState("loading");
    setApplied(next);
  }

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    applyQuery(input.trim());
  }

  function clearSearch() {
    setInput("");
    applyQuery("");
    // The clear button unmounts once the input is empty; keep keyboard focus.
    inputRef.current?.focus();
  }

  async function loadMore() {
    // Guard against a second click before React re-renders the button away.
    if (loadingMore.current) return;
    loadingMore.current = true;
    const controller = new AbortController();
    moreController.current = controller;
    const pageToLoad = loadedPages + 1;
    setMoreState("loading");
    try {
      const data = await fetchSpeciesCounts(
        pageToLoad,
        controller.signal,
        applied,
      );
      if (controller.signal.aborted) return;
      setPlants((prev) => mergeUnique(prev, data.plants));
      setLoadedPages(pageToLoad);
      setMoreState("idle");
    } catch (err) {
      if (controller.signal.aborted) return;
      console.warn("Failed to load more plants", err);
      setMoreState("error");
    } finally {
      // A newer load may have started after this one was aborted.
      if (moreController.current === controller) loadingMore.current = false;
    }
  }

  const hasMore = loadedPages * PAGE_SIZE < total;

  const searchForm = (
    <form onSubmit={handleSubmit} role="search" className="mb-6">
      <div className="flex gap-2">
        <div className="relative flex-1">
          <input
            ref={inputRef}
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Пошук за назвою: українською або латиною"
            aria-label="Пошук за назвою"
            className="w-full rounded-lg border border-zinc-300 bg-white py-3 pl-4 pr-11 text-base placeholder:text-zinc-500 focus:outline-2 focus:outline-emerald-600 dark:border-zinc-700 dark:bg-zinc-900 dark:placeholder:text-zinc-400"
          />
          {input && (
            <button
              type="button"
              onClick={clearSearch}
              aria-label="Очистити пошук"
              className="absolute right-1 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-md text-zinc-500 hover:text-zinc-900 dark:text-zinc-400 dark:hover:text-zinc-100"
            >
              <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
          )}
        </div>
        <button
          type="submit"
          aria-label="Шукати"
          className="flex w-12 items-center justify-center rounded-lg bg-emerald-700 text-white hover:bg-emerald-800"
        >
          <svg aria-hidden="true" viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
            <circle cx="11" cy="11" r="7" />
            <path d="M20 20l-3.5-3.5" />
          </svg>
        </button>
      </div>
      {applied && state === "ready" && total > 0 ? (
        <p role="status" className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Знайдено результатів: {total}
        </p>
      ) : !applied || (state === "ready" && total === 0) ? (
        <p className="mt-2 text-sm text-zinc-500 dark:text-zinc-400">
          Шукайте цілі слова. Усі слова мають бути в назві, тож не змішуйте
          українську і латинь в одному запиті.
        </p>
      ) : null}
    </form>
  );

  let content;
  if (state === "loading") {
    content = (
      <div
        role="status"
        className="flex items-center justify-center gap-3 py-24 text-zinc-600 dark:text-zinc-400"
      >
        <Spinner />
        <span>Завантаження…</span>
      </div>
    );
  } else if (state === "error") {
    content = (
      <div
        role="alert"
        className="mx-auto max-w-md rounded-xl border border-red-200 bg-red-50 p-6 text-center text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
      >
        <p className="font-medium">Не вдалося завантажити рослини.</p>
        <p className="mt-1 text-sm">Перевірте з’єднання та спробуйте ще раз.</p>
        <button
          type="button"
          onClick={retry}
          className="mt-4 rounded-lg bg-red-700 px-4 py-3 text-sm font-medium text-white hover:bg-red-800"
        >
          Спробувати ще раз
        </button>
      </div>
    );
  } else if (applied && plants.length === 0) {
    content = (
      <p role="status" className="py-16 text-center text-zinc-600 dark:text-zinc-400">
        за запитом <em className="font-medium not-italic text-zinc-900 dark:text-zinc-100">{applied}</em>{" "}
        результатів не знайдено, спробуйте змінити запит
      </p>
    );
  } else {
    content = (
      <>
        <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
          {plants.map((plant, index) => (
            <li key={plant.id} className="flex">
              <PlantCard plant={plant} eager={index < 4} onSelect={setSelected} />
            </li>
          ))}
        </ul>

        <div className="mt-10 flex flex-col items-center gap-3">
          {moreState === "error" && (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              Не вдалося завантажити наступні рослини.
            </p>
          )}
          {moreState === "loading" && (
            <div role="status" className="flex items-center gap-3 text-zinc-600 dark:text-zinc-400">
              <Spinner />
              <span>Завантаження…</span>
            </div>
          )}
          {hasMore && moreState !== "loading" && (
            <button
              type="button"
              onClick={loadMore}
              className="rounded-lg bg-emerald-700 px-5 py-3 text-sm font-medium text-white hover:bg-emerald-800"
            >
              {moreState === "error" ? "Спробувати ще раз" : "Показати ще"}
            </button>
          )}
        </div>
      </>
    );
  }

  return (
    <>
      {searchForm}
      {content}
      {selected && (
        <PlantModal
          key={selected.id}
          plant={selected}
          onClose={() => setSelected(null)}
        />
      )}
    </>
  );
}
