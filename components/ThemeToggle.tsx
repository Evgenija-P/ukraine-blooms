"use client";

import { useState, useSyncExternalStore } from "react";

const STORAGE_KEY = "theme";
const listeners = new Set<() => void>();
const darkQuery = "(prefers-color-scheme: dark)";

function readStored(): string | null {
  try {
    return localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function setDarkClass(dark: boolean) {
  document.documentElement.classList.toggle("dark", dark);
}

// Re-apply the saved choice, or the system theme when nothing is saved.
// A saved choice always wins, so a system theme change cannot override it.
// Keeps other tabs and system theme changes in sync with this toggle.
function applyCurrent() {
  const stored = readStored();
  setDarkClass(stored ? stored === "dark" : window.matchMedia(darkQuery).matches);
  listeners.forEach((l) => l());
}

function subscribe(callback: () => void) {
  listeners.add(callback);
  const media = window.matchMedia(darkQuery);
  const onStorage = (e: StorageEvent) => {
    if (e.key === null || e.key === STORAGE_KEY) applyCurrent();
  };
  window.addEventListener("storage", onStorage);
  media.addEventListener("change", applyCurrent);
  return () => {
    listeners.delete(callback);
    window.removeEventListener("storage", onStorage);
    media.removeEventListener("change", applyCurrent);
  };
}

// The inline script in the root layout sets the `dark` class before first paint.
// The DOM is the source of truth, so the toggle just reads it.
function getIsDark() {
  return document.documentElement.classList.contains("dark");
}

// Fades colours of the whole page for a moment while the theme changes.
function fadeColors() {
  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const root = document.documentElement;
  root.classList.add("theme-transition");
  window.setTimeout(() => root.classList.remove("theme-transition"), 400);
}

export default function ThemeToggle() {
  const isDark = useSyncExternalStore(subscribe, getIsDark, () => false);
  // Stays false until the user clicks, so the thumb never animates on page load.
  const [animate, setAnimate] = useState(false);

  function onChange(event: React.ChangeEvent<HTMLInputElement>) {
    const next = event.target.checked;
    setAnimate(true);
    fadeColors();
    setDarkClass(next);
    try {
      localStorage.setItem(STORAGE_KEY, next ? "dark" : "light");
    } catch {
      // Storage can be blocked; the theme still applies for this visit.
    }
    listeners.forEach((l) => l());
  }

  const anim = animate
    ? "transition-all duration-300 ease-in-out motion-reduce:transition-none"
    : "";

  return (
    <label className="relative inline-flex h-9 w-[4.25rem] shrink-0 cursor-pointer items-center">
      <input
        type="checkbox"
        role="switch"
        checked={isDark}
        onChange={onChange}
        aria-label="Темна тема"
        className="peer sr-only"
      />
      <span
        aria-hidden="true"
        className={`absolute inset-0 rounded-full border border-zinc-300 bg-amber-100 dark:border-zinc-600 dark:bg-zinc-800 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-emerald-600 ${anim}`}
      />
      <span
        aria-hidden="true"
        className={`pointer-events-none absolute left-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-white text-amber-500 shadow dark:translate-x-[2.0rem] dark:bg-zinc-950 dark:text-indigo-200 ${anim}`}
      >
        <svg
          viewBox="0 0 24 24"
          className={`absolute h-4 w-4 rotate-0 scale-100 opacity-100 dark:rotate-90 dark:scale-0 dark:opacity-0 ${anim}`}
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
        >
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M4.93 19.07l1.41-1.41M17.66 6.34l1.41-1.41" />
        </svg>
        <svg
          viewBox="0 0 24 24"
          className={`absolute h-4 w-4 -rotate-90 scale-0 opacity-0 dark:rotate-0 dark:scale-100 dark:opacity-100 ${anim}`}
          fill="currentColor"
        >
          <path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z" />
        </svg>
      </span>
    </label>
  );
}
