import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlantCardData } from "@/lib/inaturalist";
import PlantModal from "./PlantModal";

vi.mock("next/image", () => ({
  // eslint-disable-next-line @next/next/no-img-element
  default: ({ src, alt }: { src: string; alt: string }) => <img src={src} alt={alt} />,
}));

const HOST = "https://inaturalist-open-data.s3.amazonaws.com/photos";
const plant = (id: number): PlantCardData => ({
  id,
  name: "Омела біла",
  latin: "Viscum album",
  hasLocalName: true,
  count: 1234,
  photoUrl: `${HOST}/card.jpg`,
  attribution: "(c) Card",
});

function mockApi(body: unknown, ok = true) {
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => ({ ok, status: ok ? 200 : 500, json: async () => body })),
  );
}
const richBody = {
  results: [
    {
      taxon_photos: [1, 2, 3].map((n) => ({
        photo: { large_url: `${HOST}/${n}/large.jpg`, attribution: `(c) P${n}` },
      })),
      wikipedia_summary: "<b>Омела</b> — рослина.",
      wikipedia_url: "https://uk.wikipedia.org/wiki/X",
    },
  ],
};

let nextId = 100;
beforeEach(() => {
  // jsdom has no <dialog> modal support.
  HTMLDialogElement.prototype.showModal = function () {
    this.setAttribute("open", "");
  };
  HTMLDialogElement.prototype.close = function () {
    this.removeAttribute("open");
  };
  // history.back() is async in jsdom; make it deterministic.
  history.replaceState(null, "");
  vi.spyOn(history, "back").mockImplementation(() => {
    history.replaceState(null, ""); // we left the modal's entry
    window.dispatchEvent(new PopStateEvent("popstate"));
  });
  nextId += 1;
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  document.documentElement.removeAttribute("style");
});

describe("PlantModal", () => {
  it("shows card data immediately, then the description", async () => {
    mockApi(richBody);
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(screen.getByRole("heading", { name: "Омела біла" })).toBeTruthy();
    expect(await screen.findByText("Омела — рослина.")).toBeTruthy();
  });

  it("closes with the close button", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    await user.click(screen.getByRole("button", { name: "Закрити" }));
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Esc and prevents the native close", () => {
    mockApi(richBody);
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    const cancel = new Event("cancel", { cancelable: true });
    act(() => {
      document.querySelector("dialog")!.dispatchEvent(cancel);
    });
    // The native close must be prevented so React stays in charge of closing.
    expect(cancel.defaultPrevented).toBe(true);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on a backdrop click", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    await user.click(document.querySelector("dialog")!);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("keeps the photo credit slot at a fixed height whatever the credit length", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    await screen.findByText("1 / 3");
    const slot = () => screen.getByText(/^Фото: /);
    expect(slot().className).toContain("h-8");
    expect(slot().className).toContain("line-clamp-2");
    await user.click(screen.getByRole("button", { name: "Наступне фото" }));
    expect(slot().className).toContain("h-8");
  });

  it("does not close when clicking inside the content", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    await user.click(screen.getByRole("heading", { name: "Омела біла" }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("does not close when a press starts inside and is released on the backdrop", async () => {
    mockApi(richBody);
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    const dialog = document.querySelector("dialog")!;
    const heading = screen.getByRole("heading", { name: "Омела біла" });
    heading.dispatchEvent(new MouseEvent("mousedown", { bubbles: true }));
    dialog.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it("closes on browser Back (popstate that leaves the modal entry)", () => {
    mockApi(richBody);
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    act(() => {
      history.replaceState(null, "");
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes on Back even if the previous entry carries the same plant id", () => {
    mockApi(richBody);
    const id = nextId;
    const onClose = vi.fn();
    render(<PlantModal plant={plant(id)} onClose={onClose} />);
    act(() => {
      history.replaceState({ plantModal: id }, ""); // stale marker from an old open
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("ignores an unrelated popstate while the modal entry is current", () => {
    mockApi(richBody);
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    act(() => {
      window.dispatchEvent(new PopStateEvent("popstate"));
    });
    expect(onClose).not.toHaveBeenCalled();
  });

  it("calls history.back() only once for a double close request", async () => {
    mockApi(richBody);
    const back = vi.mocked(history.back);
    back.mockImplementation(() => {}); // popstate has not arrived yet
    const user = userEvent.setup();
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    await user.dblClick(screen.getByRole("button", { name: "Закрити" }));
    expect(back).toHaveBeenCalledTimes(1);
  });

  it("still pops its entry when something replaced the history state", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    history.replaceState({ somethingElse: true }, ""); // e.g. a router replaceState
    await user.click(screen.getByRole("button", { name: "Закрити" }));
    expect(history.back).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it("closes anyway if popstate never arrives after history.back()", () => {
    vi.useFakeTimers();
    mockApi(richBody);
    vi.mocked(history.back).mockImplementation(() => {});
    const onClose = vi.fn();
    render(<PlantModal plant={plant(nextId)} onClose={onClose} />);
    act(() => {
      screen.getByRole("button", { name: "Закрити" }).click();
    });
    expect(onClose).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(600);
    });
    expect(onClose).toHaveBeenCalledTimes(1);
    vi.useRealTimers();
  });

  it("pushes a fresh history entry even if a stale one for this plant is current", async () => {
    mockApi(richBody);
    const id = nextId;
    // After Back then Forward the entry still carries the old modal state.
    history.replaceState({ plantModal: id }, "");
    const push = vi.spyOn(history, "pushState");
    const user = userEvent.setup();
    render(<PlantModal plant={plant(id)} onClose={() => {}} />);
    expect(push).toHaveBeenCalledTimes(1);
    await user.click(screen.getByRole("button", { name: "Закрити" }));
    expect(history.back).toHaveBeenCalledTimes(1);
  });

  it("locks page scroll while open and unlocks on unmount", () => {
    mockApi(richBody);
    const { unmount } = render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(document.documentElement.style.overflow).toBe("hidden");
    unmount();
    expect(document.documentElement.style.overflow).toBe("");
  });

  it("never scrolls the page on close", async () => {
    mockApi(richBody);
    const scrollTo = vi.fn();
    vi.stubGlobal("scrollTo", scrollTo);
    const user = userEvent.setup();
    const { unmount } = render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    await user.click(screen.getByRole("button", { name: "Закрити" }));
    unmount();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it("shows a gallery with arrows when there are several photos", async () => {
    mockApi(richBody);
    const user = userEvent.setup();
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(await screen.findByText("1 / 3")).toBeTruthy();
    // Only the current photo and its neighbours are mounted.
    expect(document.querySelectorAll("dialog img").length).toBeLessThanOrEqual(3);
    await user.click(screen.getByRole("button", { name: "Наступне фото" }));
    expect(screen.getByText("2 / 3")).toBeTruthy();
    await user.keyboard("{ArrowLeft}{ArrowLeft}");
    expect(screen.getByText("3 / 3")).toBeTruthy();
  });

  it("mounts at most three gallery images for a long gallery", async () => {
    mockApi({
      results: [
        {
          taxon_photos: Array.from({ length: 12 }, (_, n) => ({
            photo: { large_url: `${HOST}/${n}/large.jpg` },
          })),
        },
      ],
    });
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(await screen.findByText("1 / 12")).toBeTruthy();
    expect(document.querySelectorAll("dialog img").length).toBe(3);
  });

  it("ignores arrow keys pressed outside the dialog", async () => {
    mockApi(richBody);
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(await screen.findByText("1 / 3")).toBeTruthy();
    act(() => {
      document.body.dispatchEvent(
        new KeyboardEvent("keydown", { key: "ArrowRight", bubbles: true }),
      );
    });
    expect(screen.getByText("1 / 3")).toBeTruthy();
  });

  it("says there is no details when the API has nothing extra", async () => {
    mockApi({ results: [{}] });
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    expect(
      await screen.findByText("Детальної інформації про цю рослину немає."),
    ).toBeTruthy();
    expect(screen.queryByText(/\d \/ \d/)).toBeNull();
  });

  it("shows a friendly error with retry and no technical words", async () => {
    mockApi({}, false);
    const user = userEvent.setup();
    render(<PlantModal plant={plant(nextId)} onClose={() => {}} />);
    const alert = await screen.findByRole("alert");
    expect(alert.textContent).toContain("Не вдалося завантажити детальну інформацію");
    expect(alert.textContent).not.toMatch(/null|undefined|500|Error/);
    mockApi(richBody);
    await user.click(screen.getByRole("button", { name: "Спробувати ще раз" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(await screen.findByText("Омела — рослина.")).toBeTruthy();
  });

  it("never renders null or undefined for a plant without a photo", async () => {
    mockApi({ results: [{}] });
    render(<PlantModal plant={{ ...plant(nextId), photoUrl: null, attribution: null }} onClose={() => {}} />);
    expect(await screen.findByText("Немає фото")).toBeTruthy();
    expect(document.querySelector("dialog")!.textContent).not.toMatch(/null|undefined/);
  });
});
