// @vitest-environment node
import { afterEach, describe, expect, it, vi } from "vitest";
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
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("only generates on reveal, shares concurrent misses and reuses SQLite across the year boundary", async () => {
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
    await freshStore(TAROT_CARDS[2], true, sunday);
    await freshStore(card, true, new Date("2026-01-05T00:00:00Z"));
    expect(api).toHaveBeenCalledTimes(3);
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
    await expect(read(card, true)).rejects.toThrow("Incomplete");
    expect(await read(card, true)).toEqual(generated);
    db.close();
  });
});
