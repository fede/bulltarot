import { transferableAbortController } from "node:util";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { createRoutesStub } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import * as tarotContent from "~/lib/tarot/content";
import HomeRoute from "./home";

const weekly = vi.fn(async ({ request }: { request: Request }) => {
  expect(request.method).toBe("GET");
  const fields = { general: "Weekly insight", love: "Love", career: "Career" };
  return { upright: fields, reversed: fields };
});

const Home = createRoutesStub([
  { path: "/", Component: HomeRoute },
  { path: "/api/cards/:id/weekly", loader: weekly },
]);

describe("Home route", () => {
  beforeEach(() => {
    // React Router uses Node's Request, which rejects jsdom's AbortSignal.
    vi.stubGlobal("AbortController", transferableAbortController().constructor);
    weekly.mockClear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("prefetches only the three dealt cards and keeps their meanings hidden", async () => {
    render(<Home />);

    expect(
      screen.getByRole("heading", { name: /Choose your reading/i }),
    ).toBeInTheDocument();
    expect(screen.getAllByRole("button")).toHaveLength(3);
    expect(weekly).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Past, present & future" }));
    expect(screen.getAllByRole("button", { name: /Reveal card for/ })).toHaveLength(3);
    await waitFor(() => expect(weekly).toHaveBeenCalledTimes(3));
    expect(screen.queryByText("Weekly insight")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Shuffle & Draw" }),
    ).not.toBeInTheDocument();
  });

  it("supports custom reading options", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Custom reading" }));

    expect(
      screen.getByRole("heading", { name: "Choose your spread" }),
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole("radio", { name: /Past \/ Present \/ Future/i }),
    );
    fireEvent.click(screen.getByRole("radio", { name: /All cards/i }));
    fireEvent.click(screen.getByRole("radio", { name: /Career/i }));
    fireEvent.click(screen.getByRole("button", { name: "Shuffle & Draw" }));

    expect(
      screen.getByRole("region", { name: "Guided reveal" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /Reveal card for Past/i }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Reveal All" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "New Reading" }),
    ).toBeInTheDocument();
    await waitFor(() => expect(weekly).toHaveBeenCalledTimes(3));
  });

  it("queues an early tap and flips once when the dealt reading arrives", async () => {
    let finish!: () => void;
    const pending = new Promise<void>(resolve => { finish = resolve; });
    weekly.mockImplementationOnce(async () => {
      await pending;
      const fields = { general: "Ready now", love: "Love", career: "Career" };
      return { upright: fields, reversed: fields };
    });
    render(<Home />);
    fireEvent.click(screen.getByRole("button", { name: "Draw one card" }));
    await waitFor(() => expect(weekly).toHaveBeenCalledTimes(1));
    const card = screen.getByRole("button", { name: /Reveal card for Insight/ });
    fireEvent.click(card);
    expect(card).toHaveAttribute("aria-busy", "true");
    expect(card).not.toHaveClass("is-revealed");
    finish();
    expect(await screen.findByText("Ready now")).toBeInTheDocument();
    expect(card).toHaveClass("is-revealed");
    expect(weekly).toHaveBeenCalledTimes(1);
  });

  it("reveals a single-card reading and can start a new reading", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Draw one card" }));

    expect(
      screen.getByRole("region", { name: "Guided reveal" }),
    ).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: /Reveal card for Insight/i }),
    );

    expect(await screen.findByText("Weekly insight")).toBeInTheDocument();
    expect(weekly).toHaveBeenCalledTimes(1);
    expect(screen.getByRole("button", { name: "Share" })).toBeInTheDocument();

    expect(
      screen.queryByRole("button", { name: "Reveal All" }),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "New Reading" }));

    expect(screen.getByRole("button", { name: "Draw one card" })).toBeInTheDocument();
  });

  it("shows fallback text when a reveal card image fails to load", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Draw one card" }));

    fireEvent.click(
      screen.getByRole("button", { name: /Reveal card for Insight/i }),
    );
    await screen.findByText("Weekly insight");
    const revealImage = screen
      .getAllByRole("img")
      .find(
        (image) => !(image.getAttribute("alt") ?? "").startsWith("Card back"),
      );

    expect(revealImage).toBeDefined();
    if (!revealImage) {
      return;
    }

    fireEvent.error(revealImage);

    expect(screen.getByText("Image unavailable")).toBeInTheDocument();
  });

  it("keeps setup visible and shows deck content incomplete error when deck validation fails", () => {
    const integritySpy = vi
      .spyOn(tarotContent, "assertCardContentComplete")
      .mockImplementation(() => {
        throw new Error("broken");
      });

    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Custom reading" }));
    fireEvent.click(screen.getByRole("button", { name: "Shuffle & Draw" }));

    expect(
      screen.getByRole("heading", { name: "Choose your spread" }),
    ).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent(
      /deck content incomplete/i,
    );

    integritySpy.mockRestore();
  });

  it("reveals celtic cross cards", async () => {
    render(<Home />);

    fireEvent.click(screen.getByRole("button", { name: "Custom reading" }));

    expect(
      screen.getByRole("heading", { name: "Choose your spread" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("radio", { name: /Celtic Cross/i }));
    fireEvent.click(screen.getByRole("radio", { name: /All cards/i }));
    fireEvent.click(screen.getByRole("button", { name: "Shuffle & Draw" }));

    expect(
      screen.getByRole("region", { name: "Guided reveal" }),
    ).toBeInTheDocument();

    await waitFor(() => expect(weekly).toHaveBeenCalledTimes(10));
    fireEvent.click(screen.getByRole("button", { name: "Reveal All" }));
    expect(await screen.findAllByText("Weekly insight")).toHaveLength(10);
    expect(weekly).toHaveBeenCalledTimes(10);
    expect(
      screen.queryByRole("button", { name: "Reveal All" }),
    ).not.toBeInTheDocument();
  });
});
