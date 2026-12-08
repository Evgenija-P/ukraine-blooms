import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import ThemeToggle from "./ThemeToggle";

type Listener = (e: { matches: boolean }) => void;

const DARK_QUERY = "(prefers-color-scheme: dark)";
const MOTION_QUERY = "(prefers-reduced-motion: reduce)";

// Minimal matchMedia: tracks listeners per query so tests can flip the value.
function mockMatchMedia(initial: { dark: boolean; reducedMotion: boolean }) {
  const state: Record<string, boolean> = {
    [DARK_QUERY]: initial.dark,
    [MOTION_QUERY]: initial.reducedMotion,
  };
  const listeners: Record<string, Set<Listener>> = {};

  vi.stubGlobal(
    "matchMedia",
    vi.fn((query: string) => {
      listeners[query] ??= new Set();
      return {
        get matches() {
          return state[query] ?? false;
        },
        media: query,
        addEventListener: (_: string, l: Listener) => listeners[query].add(l),
        removeEventListener: (_: string, l: Listener) =>
          listeners[query].delete(l),
      };
    }),
  );

  return {
    setSystemDark(dark: boolean) {
      state[DARK_QUERY] = dark;
      act(() => {
        listeners[DARK_QUERY]?.forEach((l) => l({ matches: dark }));
      });
    },
  };
}

const root = document.documentElement;
const getSwitch = () =>
  screen.getByRole("switch", { name: "Темна тема" }) as HTMLInputElement;
// The sliding thumb is the third child of the <label>: input, track, thumb.
const getThumb = () => getSwitch().parentElement!.children[2];

function fireStorage(key: string | null) {
  act(() => {
    window.dispatchEvent(new StorageEvent("storage", { key }));
  });
}

describe("ThemeToggle", () => {
  beforeEach(() => {
    root.className = "";
    localStorage.clear();
  });

  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  describe("initial state", () => {
    it("is unchecked when the page is light", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      expect(getSwitch().checked).toBe(false);
    });

    it("is checked when the head script already made the page dark", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      root.classList.add("dark");
      render(<ThemeToggle />);
      expect(getSwitch().checked).toBe(true);
    });

    it("does not animate the thumb before the first click", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      root.classList.add("dark");
      render(<ThemeToggle />);
      expect(getThumb().className).not.toContain("transition-all");
    });
  });

  describe("clicking", () => {
    it("switches to dark, adds the class and stores the choice", async () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      await userEvent.click(getSwitch());
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);
      expect(localStorage.getItem("theme")).toBe("dark");
    });

    it("switches back to light and stores the choice", async () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      root.classList.add("dark");
      render(<ThemeToggle />);
      await userEvent.click(getSwitch());
      expect(getSwitch().checked).toBe(false);
      expect(root.classList.contains("dark")).toBe(false);
      expect(localStorage.getItem("theme")).toBe("light");
    });

    it("still switches the theme when localStorage throws", async () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      vi.spyOn(Storage.prototype, "setItem").mockImplementation(() => {
        throw new Error("storage blocked");
      });
      render(<ThemeToggle />);
      await userEvent.click(getSwitch());
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);
    });

    it("starts animating the thumb only after the first click", async () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      expect(getThumb().className).not.toContain("transition-all");
      await userEvent.click(getSwitch());
      expect(getThumb().className).toContain("transition-all");
    });

    it("toggles with the keyboard (Tab, then Space)", async () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      await userEvent.tab();
      expect(document.activeElement).toBe(getSwitch());
      await userEvent.keyboard(" ");
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);
    });
  });

  describe("page colour fade", () => {
    it("adds theme-transition on click and removes it after 400 ms", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      vi.useFakeTimers();
      render(<ThemeToggle />);
      act(() => {
        getSwitch().click();
      });
      expect(root.classList.contains("theme-transition")).toBe(true);
      act(() => {
        vi.advanceTimersByTime(399);
      });
      expect(root.classList.contains("theme-transition")).toBe(true);
      act(() => {
        vi.advanceTimersByTime(1);
      });
      expect(root.classList.contains("theme-transition")).toBe(false);
    });

    it("does not add theme-transition with prefers-reduced-motion", () => {
      mockMatchMedia({ dark: false, reducedMotion: true });
      render(<ThemeToggle />);
      act(() => {
        getSwitch().click();
      });
      expect(root.classList.contains("dark")).toBe(true);
      expect(root.classList.contains("theme-transition")).toBe(false);
    });
  });

  describe("sync with other tabs", () => {
    it("follows a theme written by another tab", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      localStorage.setItem("theme", "dark");
      fireStorage("theme");
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);

      localStorage.setItem("theme", "light");
      fireStorage("theme");
      expect(getSwitch().checked).toBe(false);
      expect(root.classList.contains("dark")).toBe(false);
    });

    it("ignores storage events for other keys", () => {
      mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      localStorage.setItem("theme", "dark");
      fireStorage("something-else");
      expect(getSwitch().checked).toBe(false);
      expect(root.classList.contains("dark")).toBe(false);
    });

    it("falls back to the system theme when the stored value is cleared", () => {
      mockMatchMedia({ dark: true, reducedMotion: false });
      localStorage.setItem("theme", "light");
      render(<ThemeToggle />);
      localStorage.clear();
      fireStorage(null);
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);
    });
  });

  describe("system theme changes", () => {
    it("follows the system theme when no choice is stored", () => {
      const media = mockMatchMedia({ dark: false, reducedMotion: false });
      render(<ThemeToggle />);
      media.setSystemDark(true);
      expect(getSwitch().checked).toBe(true);
      expect(root.classList.contains("dark")).toBe(true);
      media.setSystemDark(false);
      expect(getSwitch().checked).toBe(false);
      expect(root.classList.contains("dark")).toBe(false);
    });

    it("ignores the system theme when a choice is stored", () => {
      const media = mockMatchMedia({ dark: false, reducedMotion: false });
      localStorage.setItem("theme", "light");
      render(<ThemeToggle />);
      media.setSystemDark(true);
      expect(getSwitch().checked).toBe(false);
      expect(root.classList.contains("dark")).toBe(false);
    });

    it("stops listening after unmount", () => {
      const media = mockMatchMedia({ dark: false, reducedMotion: false });
      const { unmount } = render(<ThemeToggle />);
      unmount();
      media.setSystemDark(true);
      expect(root.classList.contains("dark")).toBe(false);
    });
  });
});
