"use client";

import Image from "next/image";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  fetchPlantDetails,
  getCachedPlantDetails,
  type PlantCardData,
  type PlantDetails,
  type PlantPhoto,
} from "@/lib/inaturalist";

const numberFormat = new Intl.NumberFormat("uk-UA");

type LoadState = "loading" | "ready" | "error";

function ArrowIcon({ left }: { left?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 24 24"
      className="h-5 w-5"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={left ? "M15 6l-6 6 6 6" : "M9 6l6 6-6 6"} />
    </svg>
  );
}

function Gallery({ name, photos }: { name: string; photos: PlantPhoto[] }) {
  const [index, setIndex] = useState(0);
  const count = photos.length;

  const rootRef = useRef<HTMLDivElement>(null);

  // Arrow keys flip the gallery. Listen on the dialog only, not the document.
  useEffect(() => {
    const dialog = rootRef.current?.closest("dialog");
    if (!dialog || count < 2) return;
    function onKey(e: KeyboardEvent) {
      if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
      if (e.key === "ArrowLeft") setIndex((i) => (i - 1 + count) % count);
      if (e.key === "ArrowRight") setIndex((i) => (i + 1) % count);
    }
    dialog.addEventListener("keydown", onKey);
    return () => dialog.removeEventListener("keydown", onKey);
  }, [count]);

  const current = photos[index];
  const buttonClass =
    "absolute top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-emerald-400";

  return (
    <div ref={rootRef}>
      <div className="relative aspect-[4/3] max-h-[45dvh] w-full bg-zinc-100 dark:bg-zinc-800">
        {photos.map((photo, i) => {
          // Mount only the current photo and its neighbours (preloads them).
          const near =
            i === index ||
            (i - index + count) % count === 1 ||
            (index - i + count) % count === 1;
          if (!near) return null;
          return (
            <Image
              key={photo.url}
              src={photo.url}
              alt={i === index ? name : ""}
              aria-hidden={i === index ? undefined : true}
              fill
              sizes="(min-width: 640px) 70vw, 99vw"
              loading="eager"
              className={`object-cover transition-opacity duration-300 ${
                i === index ? "opacity-100" : "opacity-0"
              }`}
            />
          );
        })}
        {count > 1 && (
          <>
            <button
              type="button"
              aria-label="Попереднє фото"
              onClick={() => setIndex((i) => (i - 1 + count) % count)}
              className={`${buttonClass} left-2`}
            >
              <ArrowIcon left />
            </button>
            <button
              type="button"
              aria-label="Наступне фото"
              onClick={() => setIndex((i) => (i + 1) % count)}
              className={`${buttonClass} right-2`}
            >
              <ArrowIcon />
            </button>
            <p
              aria-live="polite"
              className="absolute bottom-2 right-2 rounded-full bg-black/60 px-2.5 py-1 text-xs text-white"
            >
              {index + 1} / {count}
            </p>
          </>
        )}
      </div>
      {/* Fixed two-line slot: credits of different length must not shift the text below. */}
      <p
        title={current.attribution ? `Фото: ${current.attribution}` : undefined}
        className="mx-5 mt-2 line-clamp-2 h-8 text-xs leading-4 text-zinc-500 dark:text-zinc-400"
      >
        {current.attribution ? `Фото: ${current.attribution}` : ""}
      </p>
    </div>
  );
}

export default function PlantModal({
  plant,
  onClose,
}: {
  plant: PlantCardData;
  onClose: () => void;
}) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const pressedOnBackdrop = useRef(false);
  // Unique per open: other entries may carry the same plant id (stale state).
  const entryToken = useRef<string | null>(null);
  const closing = useRef(false);
  const fallbackTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const onCloseRef = useRef(onClose);
  useEffect(() => {
    onCloseRef.current = onClose;
  });

  const [attempt, setAttempt] = useState(0);
  const [loaded, setLoaded] = useState<{
    id: number;
    attempt: number;
    result: PlantDetails | "error";
  } | null>(null);

  // Open as a modal, lock page scroll, add a history entry so "Back" closes us.
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    const opener =
      document.activeElement instanceof HTMLElement
        ? document.activeElement
        : null;
    dialog.showModal();

    const root = document.documentElement;
    const prevOverflow = root.style.overflow;
    const prevPadding = root.style.paddingRight;
    const scrollbar = window.innerWidth - root.clientWidth;
    // With a stable gutter the space stays reserved, so no compensation.
    const stableGutter = getComputedStyle(root).scrollbarGutter.includes("stable");
    root.style.overflow = "hidden";
    if (scrollbar > 0 && !stableGutter) {
      root.style.paddingRight = `${scrollbar}px`;
    }

    // Mark our own history entry with a unique token (refs survive the
    // Strict Mode double effect, so it is pushed once). A plant id would not do:
    // after Back/Forward or a quick reopen, other entries can carry the same id.
    if (entryToken.current === null) {
      entryToken.current = `${Date.now()}-${Math.random()}`;
      history.pushState({ ...history.state, plantModal: entryToken.current }, "");
    }
    // Only a popstate that leaves our entry closes the modal (Back).
    const onPop = () => {
      if (history.state?.plantModal !== entryToken.current) onCloseRef.current();
    };
    window.addEventListener("popstate", onPop);

    return () => {
      window.removeEventListener("popstate", onPop);
      if (fallbackTimer.current) clearTimeout(fallbackTimer.current);
      root.style.overflow = prevOverflow;
      root.style.paddingRight = prevPadding;
      if (dialog.open) dialog.close();
      // Return focus to the card without scrolling the page.
      opener?.focus({ preventScroll: true });
    };
  }, [plant.id]);

  // Every close path goes through history.back(); popstate then calls onClose.
  const requestClose = useCallback(() => {
    // popstate is async: ignore repeated requests (double click, Esc + click).
    if (closing.current) return;
    closing.current = true;
    if (entryToken.current !== null) {
      // Pop our entry even if something replaced its state: popstate then
      // sees a state that is not ours and closes the modal.
      history.back();
      // Safety net if popstate never arrives: close anyway.
      fallbackTimer.current = setTimeout(() => onCloseRef.current(), 500);
    } else {
      onCloseRef.current();
    }
  }, []);

  useEffect(() => {
    if (getCachedPlantDetails(plant.id)) return;
    const controller = new AbortController();
    fetchPlantDetails(plant.id, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setLoaded({ id: plant.id, attempt, result });
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        console.warn("Failed to load plant details", err);
        setLoaded({ id: plant.id, attempt, result: "error" });
      });
    return () => controller.abort();
  }, [plant.id, attempt]);

  const cached = getCachedPlantDetails(plant.id);
  let state: LoadState = "loading";
  let details: PlantDetails | null = null;
  if (cached) {
    state = "ready";
    details = cached;
  } else if (loaded && loaded.id === plant.id && loaded.attempt === attempt) {
    if (loaded.result === "error") state = "error";
    else {
      state = "ready";
      details = loaded.result;
    }
  }

  const cardPhoto: PlantPhoto[] = plant.photoUrl
    ? [{ url: plant.photoUrl, attribution: plant.attribution }]
    : [];
  const photos = details && details.photos.length > 0 ? details.photos : cardPhoto;
  const hasMoreInfo =
    details !== null && (Boolean(details.description) || details.photos.length > 1);

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="plant-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        requestClose();
      }}
      onMouseDown={(e) => {
        pressedOnBackdrop.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        // Only a press AND release on the backdrop closes; clicks that bubble
        // up from the content (or end a text selection) are ignored.
        if (e.target === e.currentTarget && pressedOnBackdrop.current) {
          requestClose();
        }
        pressedOnBackdrop.current = false;
      }}
      className="m-auto max-h-[80dvh] w-[99%] max-w-none overflow-hidden rounded-xl border border-zinc-200 bg-white p-0 text-zinc-900 shadow-2xl backdrop:bg-black/60 open:flex open:flex-col sm:w-[70%] sm:max-w-[960px] dark:border-zinc-800 dark:bg-zinc-900 dark:text-zinc-100"
    >
      <button
        type="button"
        onClick={requestClose}
        aria-label="Закрити"
        className="absolute right-2 top-2 z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/50 text-white hover:bg-black/70 focus-visible:outline-2 focus-visible:outline-emerald-400"
      >
        <svg
          aria-hidden="true"
          viewBox="0 0 24 24"
          className="h-5 w-5"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <path d="M6 6l12 12M18 6L6 18" />
        </svg>
      </button>

      {/* The photo stays pinned; only the text below it scrolls. */}
      <div className="shrink-0">
        {photos.length > 0 ? (
          <Gallery key={photos.map((p) => p.url).join("|")} name={plant.name} photos={photos} />
        ) : (
          <div className="flex aspect-[4/3] max-h-[45dvh] w-full items-center justify-center bg-zinc-100 text-sm text-zinc-500 dark:bg-zinc-800">
            Немає фото
          </div>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
        <div className="flex flex-col gap-1 p-5">
          <h2 id="plant-modal-title" className="text-2xl font-semibold leading-snug">
            {plant.name}
          </h2>
          {plant.hasLocalName && (
            <p className="italic text-zinc-600 dark:text-zinc-400">{plant.latin}</p>
          )}
          <p className="mt-2 text-sm">
            Спостережень:{" "}
            <span className="font-medium">{numberFormat.format(plant.count)}</span>
          </p>

          {state === "loading" && (
            <div
              role="status"
              className="mt-4 flex items-center gap-3 text-zinc-600 dark:text-zinc-400"
            >
              <span
                aria-hidden="true"
                className="inline-block h-5 w-5 animate-spin rounded-full border-2 border-zinc-300 border-t-emerald-600"
              />
              <span>Завантаження…</span>
            </div>
          )}

          {state === "error" && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-red-900 dark:border-red-900 dark:bg-red-950 dark:text-red-100"
            >
              <p className="font-medium">
                Не вдалося завантажити детальну інформацію.
              </p>
              <p className="mt-1 text-sm">
                Перевірте з’єднання та спробуйте ще раз.
              </p>
              <button
                type="button"
                onClick={() => {
                  setLoaded(null);
                  setAttempt((n) => n + 1);
                }}
                className="mt-3 rounded-lg bg-red-700 px-4 py-2.5 text-sm font-medium text-white hover:bg-red-800"
              >
                Спробувати ще раз
              </button>
            </div>
          )}

          {state === "ready" && details?.description && (
            <div className="mt-4">
              <p className="leading-relaxed">{details.description}</p>
              <p className="mt-2 text-xs text-zinc-500 dark:text-zinc-400">
                Джерело:{" "}
                {details.sourceUrl ? (
                  <a
                    href={details.sourceUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="underline hover:text-emerald-700 dark:hover:text-emerald-400"
                  >
                    Вікіпедія
                  </a>
                ) : (
                  "Вікіпедія"
                )}
              </p>
            </div>
          )}

          {state === "ready" && !hasMoreInfo && (
            <p role="status" className="mt-4 text-sm text-zinc-600 dark:text-zinc-400">
              Детальної інформації про цю рослину немає.
            </p>
          )}
        </div>
      </div>
    </dialog>
  );
}
