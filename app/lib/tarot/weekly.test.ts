// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { TAROT_CARDS } from "~/data/cards";
import { createWeeklyStore } from "./weekly.server";

const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
const card = TAROT_CARDS[0];
const generated = TAROT_CARDS[1].interpretations;
const sunday = new Date("2026-01-04T23:59:59Z");

function completion(content: unknown) {
  return Response.json({
    choices: [{ finish_reason: "stop", message: { content: JSON.stringify(content) } }],
  });
}

describe("weekly card cache", () => {
  const events: Record<string, unknown>[] = [];
  beforeEach(() => {
    events.length = 0;
    vi.spyOn(console, "info").mockImplementation((line) => events.push(JSON.parse(line)));
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("only generates on deal, shares concurrent misses and reuses SQLite across the year boundary", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test");
    const api = vi.fn(async () => completion(generated));
    vi.stubGlobal("fetch", api);
    const db = new DatabaseSync(":memory:");
    const read = createWeeklyStore(db);
    expect(await read(card, false, sunday)).toEqual(card.interpretations);
    expect(api).not.toHaveBeenCalled();
    const monday = new Date("2025-12-29T00:00:00Z");
    expect(await Promise.all([read(card, true, monday), read(card, true, sunday)]))
      .toEqual([generated, generated]);
    const freshStore = createWeeklyStore(db);
    expect(await freshStore(card, true, sunday)).toEqual(generated);
    expect(api).toHaveBeenCalledTimes(1);
    expect(events.map(event => event.outcome)).toEqual([
      "page_only", "openai_started", "shared_request", "openai_succeeded", "cache_hit",
    ]);
    expect(events[3]).toMatchObject({ attempt_id: events[1].attempt_id, status: 200, key_present: true });
    expect(JSON.stringify(events)).not.toContain(generated.upright.general);
    await freshStore(TAROT_CARDS[2], true, sunday);
    await freshStore(card, true, new Date("2026-01-05T00:00:00Z"));
    expect(api).toHaveBeenCalledTimes(3);
    db.close();
  });

  it("grounds the prompt in the week's lunar events and Chinese New Year transition", async () => {
    vi.stubEnv("OPENAI_API_KEY", "test");
    const api = vi.fn(async (_url: string, _init: RequestInit) => completion(generated));
    vi.stubGlobal("fetch", api);
    const db = new DatabaseSync(":memory:");
    await createWeeklyStore(db)(card, true, new Date("2026-02-20T12:00:00Z"));
    const prompt = JSON.parse(String(api.mock.calls[0][1].body)).messages[0].content;
    expect(prompt).toContain("February 16, 2026: Year of the Wood Snake");
    expect(prompt).toContain("February 17, 2026: Year of the Fire Horse");
    expect(prompt).toContain("Exact new moon in Aquarius: 2026-02-17");
    expect(prompt).toContain("annular solar eclipse: 2026-02-17");
    expect(prompt).toContain("Jupiter in Cancer retrograde");
    expect(prompt).not.toContain("February 23");
    db.close();
  });

  it("retries after missing credentials or an incomplete generation", async () => {
    const api = vi.fn().mockResolvedValueOnce(completion({}))
      .mockResolvedValueOnce(completion(generated));
    vi.stubGlobal("fetch", api);
    const db = new DatabaseSync(":memory:");
    const read = createWeeklyStore(db);
    vi.stubEnv("OPENAI_API_KEY", "");
    expect(await read(card, true)).toEqual(card.interpretations);
    vi.stubEnv("OPENAI_API_KEY", "test");
    await expect(read(card, true)).rejects.toThrow("invalid_reading");
    expect(events[0]).toMatchObject({ outcome: "missing_key", key_present: false });
    expect(events[2]).toMatchObject({ outcome: "openai_failed", reason: "invalid_reading" });
    expect(await read(card, true)).toEqual(generated);
    db.close();
  });

  it("logs provider diagnostics without exposing credentials or response messages", async () => {
    vi.stubEnv("OPENAI_API_KEY", "secret-test-value");
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(Response.json({
      error: { code: "insufficient_quota", message: "private response" },
    }, { status: 429 })));
    const db = new DatabaseSync(":memory:");
    await expect(createWeeklyStore(db)(card, true)).rejects.toThrow("http_error");
    expect(events[1]).toMatchObject({
      outcome: "openai_failed", status: 429, error_code: "insufficient_quota",
      duration_ms: expect.any(Number), attempt_id: expect.any(String),
    });
    expect(JSON.stringify(events)).not.toMatch(/secret-test-value|private response/);
    db.close();
  });
});
