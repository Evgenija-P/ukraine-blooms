"use client";

import { useEffect, useRef, useState } from "react";
import {
  fetchSpeciesCounts,
  PAGE_SIZE,
  type PlantCardData,
} from "@/lib/inaturalist";
import PlantCard from "./PlantCard";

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
  const moreController = useRef<AbortController | null>(null);
  const loadingMore = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    fetchSpeciesCounts(1, controller.signal)
      .then((data) => {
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
  }, [attempt]);

  useEffect(() => () => moreController.current?.abort(), []);

  function retry() {
    setState("loading");
    setAttempt((n) => n + 1);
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
      const data = await fetchSpeciesCounts(pageToLoad, controller.signal);
      setPlants((prev) => mergeUnique(prev, data.plants));
      setLoadedPages(pageToLoad);
      setMoreState("idle");
    } catch (err) {
      if (controller.signal.aborted) return;
      console.warn("Failed to load more plants", err);
      setMoreState("error");
    } finally {
      loadingMore.current = false;
    }
  }

  if (state === "loading") {
    return (
      <div
        role="status"
        className="flex items-center justify-center gap-3 py-24 text-zinc-600 dark:text-zinc-400"
      >
        <Spinner />
        <span>Завантаження…</span>
      </div>
    );
  }

  if (state === "error") {
    return (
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
  }

  const hasMore = loadedPages * PAGE_SIZE < total;

  return (
    <>
      <ul className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {plants.map((plant, index) => (
          <li key={plant.id} className="flex">
            <PlantCard plant={plant} eager={index < 4} />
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
