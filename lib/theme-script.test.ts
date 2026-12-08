import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { themeScript } from "./theme-script";

function setSystemDark(dark: boolean) {
  vi.stubGlobal(
    "matchMedia",
    vi.fn(() => ({ matches: dark })),
  );
}

function runScript() {
  new Function(themeScript)();
}

const isDark = () => document.documentElement.classList.contains("dark");

describe("themeScript", () => {
  beforeEach(() => {
    document.documentElement.className = "";
    localStorage.clear();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("uses the stored dark choice even when the system is light", () => {
    localStorage.setItem("theme", "dark");
    setSystemDark(false);
    runScript();
    expect(isDark()).toBe(true);
  });

  it("uses the stored light choice even when the system is dark", () => {
    localStorage.setItem("theme", "light");
    setSystemDark(true);
    runScript();
    expect(isDark()).toBe(false);
  });

  it("follows a dark system theme when nothing is stored", () => {
    setSystemDark(true);
    runScript();
    expect(isDark()).toBe(true);
  });

  it("stays light on a light system theme when nothing is stored", () => {
    setSystemDark(false);
    runScript();
    expect(isDark()).toBe(false);
  });

  it("still follows a dark system theme when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    setSystemDark(true);
    runScript();
    expect(isDark()).toBe(true);
  });

  it("stays light on a light system theme when localStorage throws", () => {
    vi.spyOn(Storage.prototype, "getItem").mockImplementation(() => {
      throw new Error("storage blocked");
    });
    setSystemDark(false);
    runScript();
    expect(isDark()).toBe(false);
  });
});
