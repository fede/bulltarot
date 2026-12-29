import type { DatabaseSync } from "node:sqlite";
import type { TarotCardContent } from "./content";
import type { CardInterpretations } from "./types";
import { weeklySky } from "./sky.server";

function weekStart(now: Date) {
  const monday = new Date(now);
  monday.setUTCDate(now.getUTCDate() - ((now.getUTCDay() + 6) % 7));
  return monday.toISOString().slice(0, 10);
}

const focusSchema = {
  type: "object",
  additionalProperties: false,
  required: ["general", "love", "career"],
  properties: {
    general: { type: "string" },
    love: { type: "string" },
    career: { type: "string" },
  },
};

function logReading(card: TarotCardContent, week: string, onDeal: boolean, outcome: string,
  details: Record<string, string | number | undefined> = {}) {
  console.info(JSON.stringify({
    service: "bulltarot", event: "bulltarot_weekly", outcome,
    card_id: card.id, week, trigger: onDeal ? "deal" : "page",
    key_present: Boolean(process.env.OPENAI_API_KEY?.trim()), ...details,
  }));
}

type Attempt = {
  attempt_id: string;
  model: string;
  status?: number;
  error_code?: string;
};

async function generate(card: TarotCardContent, week: string, key: string, attempt: Attempt) {
  const response = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${key}`,
      "Content-Type": "application/json",
    },
    signal: AbortSignal.timeout(25000),
    body: JSON.stringify({
      model: attempt.model,
      messages: [{
        role: "user",
        content: `Write fresh BullTarot readings for ${card.name} for the week starting ${week}.
          Give each orientation and focus a distinct, practical reflection in 2-3 short English sentences.
          Use this week's sky and the time of month as the context for all six readings.
          In EACH reading name one specific detail from the calendar below and connect it to the card's meaning
          and the advice. Make it clear why this advice fits this week. Vary the details across the readings.
          Treat the Chinese zodiac year as background, never the only time marker.
          Don't list placements, invent transits, assume a personal birth chart, or refer to a particular day as today.
          Calendar: tropical geocentric positions at noon UTC, then changes only. Moon shown daily.
          ${weeklySky(week)}
          You are a bull terrier talking directly to your human. Speak in the first person as the dog in every reading.
          Think like a dog. Use something you notice, want, or do to give your human one concrete piece of advice.
          Let your loyalty, curiosity, and stubbornness come through. Keep the traditional card meaning and avoid predictions.
          Speak in ordinary English. Never imitate dog sounds like "woof", "arf", or "ruff".
          Voice example: "I bring you my ball when I want to play. Tell them what you want."
          Vary the openings and situations. Use plain words and simple punctuation.
          No em dashes, en dashes, ellipses, exclamation marks, emojis, or decorative formatting.
          Skip introductions, card names, mystical clichés, forced dog puns, and filler.
          Avoid stock contrasts like "It's not about X, it's about Y" and lists of three for effect.
          Use these examples for meaning only, not phrasing or punctuation: ${JSON.stringify(card.interpretations)}`,
      }],
      response_format: {
        type: "json_schema",
        json_schema: {
          name: "weekly_card",
          strict: true,
          schema: {
            type: "object",
            additionalProperties: false,
            required: ["upright", "reversed"],
            properties: { upright: focusSchema, reversed: focusSchema },
          },
        },
      },
    }),
  });
  attempt.status = response.status;
  if (!response.ok) {
    const body = await response.json().catch(() => null);
    const code = body?.error?.code;
    if (["invalid_api_key", "insufficient_quota", "rate_limit_exceeded", "model_not_found",
      "unsupported_parameter", "invalid_json_schema", "context_length_exceeded"].includes(code)) {
      attempt.error_code = code;
    }
    throw new Error(`OpenAI returned ${response.status}`);
  }
  const choice = (await response.json()).choices?.[0];
  if (choice?.finish_reason !== "stop" || !choice.message?.content) {
    throw new Error("Missing OpenAI reading");
  }
  const result: CardInterpretations = JSON.parse(choice.message.content);
  for (const orientation of ["upright", "reversed"] as const) {
    for (const focus of ["general", "love", "career"] as const) {
      const text = result?.[orientation]?.[focus];
      if (typeof text !== "string" || !text.trim()) {
        throw new Error("Incomplete OpenAI reading");
      }
    }
  }
  return result;
}

export function createWeeklyStore(db: DatabaseSync) {
  db.exec(`
    PRAGMA busy_timeout = 5000;
    PRAGMA journal_mode = WAL;
    CREATE TABLE IF NOT EXISTS weekly_cards (
      card_id INTEGER NOT NULL,
      week_start TEXT NOT NULL,
      interpretations TEXT NOT NULL,
      PRIMARY KEY (card_id, week_start)
    )
  `);
  const select = db.prepare(
    "SELECT interpretations FROM weekly_cards WHERE card_id = ? AND week_start = ?",
  );
  const insert = db.prepare(
    "INSERT INTO weekly_cards VALUES (?, ?, ?) ON CONFLICT DO NOTHING",
  );
  const pending = new Map<string, Promise<CardInterpretations>>();

  function read(id: number, week: string): CardInterpretations | null {
    const row = select.get(id, week);
    return row ? JSON.parse(String(row.interpretations)) : null;
  }

  return async (card: TarotCardContent, onDeal: boolean, now = new Date()) => {
    const week = weekStart(now);
    const log = logReading.bind(null, card, week, onDeal);
    const cached = read(card.id, week);
    const key = process.env.OPENAI_API_KEY?.trim();
    if (cached || !onDeal || !key) {
      log(cached ? "cache_hit" : !onDeal ? "page_only" : "missing_key");
      return cached ?? card.interpretations;
    }

    const id = `${card.id}:${week}`;
    const existing = pending.get(id);
    if (existing) {
      log("shared_request");
      return existing;
    }

    const attempt: Attempt = {
      attempt_id: crypto.randomUUID(), model: process.env.OPENAI_MODEL || "gpt-4.1-mini",
    };
    const start = Date.now();
    log("openai_started", attempt);
    const request = generate(card, week, key, attempt)
      .catch((error) => {
        const reason = error?.name === "TimeoutError" ? "timeout"
          : !attempt.status ? "network_error"
          : attempt.status >= 400 ? "http_error" : "invalid_reading";
        log("openai_failed", { ...attempt, reason, duration_ms: Date.now() - start });
        throw new GenerationFailure(`OpenAI generation failed: ${reason}`, { cause: error });
      })
      .then((result) => {
        log("openai_succeeded", { ...attempt, duration_ms: Date.now() - start });
        insert.run(card.id, week, JSON.stringify(result));
        return read(card.id, week)!;
      })
      .finally(() => pending.delete(id));
    pending.set(id, request);
    return request;
  };
}

function openDatabase() {
  const { DatabaseSync } = process.getBuiltinModule("node:sqlite");
  const db = new DatabaseSync(process.env.SQLITE_PATH || "bulltarot.sqlite");
  try {
    return { db, store: createWeeklyStore(db) };
  } catch (error) {
    db.close();
    throw error;
  }
}

class GenerationFailure extends Error {}

let database: ReturnType<typeof openDatabase> | undefined;

export function checkDatabase() {
  database ??= openDatabase();
  database.db.prepare("SELECT 1 FROM weekly_cards LIMIT 1").get();
}

export async function weeklyMeanings(card: TarotCardContent, onDeal: boolean) {
  try {
    database ??= openDatabase();
    return await database.store(card, onDeal);
  } catch (error) {
    if (!(error instanceof GenerationFailure)) {
      logReading(card, weekStart(new Date()), onDeal, "database_error");
    }
    return card.interpretations;
  }
}
