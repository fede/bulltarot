import {
  Body, Ecliptic, GeoVector, MoonPhase, SearchGlobalSolarEclipse,
  SearchLunarEclipse, SearchMoonQuarter,
} from "astronomy-engine";

const bodies = [Body.Sun, Body.Moon, Body.Mercury, Body.Venus, Body.Mars,
  Body.Jupiter, Body.Saturn, Body.Uranus, Body.Neptune, Body.Pluto];
const signs = ["Aries", "Taurus", "Gemini", "Cancer", "Leo", "Virgo",
  "Libra", "Scorpio", "Sagittarius", "Capricorn", "Aquarius", "Pisces"];
const phases = ["new moon", "waxing crescent", "first quarter", "waxing gibbous",
  "full moon", "waning gibbous", "last quarter", "waning crescent"];
const aspects = [[0, "conjunction"], [60, "sextile"], [90, "square"],
  [120, "trine"], [180, "opposition"]] as const;
const day = 86_400_000;
const calendar = new Intl.DateTimeFormat("en-u-ca-chinese", { year: "numeric", timeZone: "UTC" });
const label = new Intl.DateTimeFormat("en", {
  weekday: "short", month: "long", day: "numeric", year: "numeric", timeZone: "UTC",
});

function zodiacYear(date: Date) {
  // Use the Chinese calendar's related year so the animal changes at Lunar New Year.
  const year = calendar.formatToParts(date).find(part => String(part.type) === "relatedYear");
  if (!year) return undefined;
  const cycle = Number(year.value) - 4;
  const animal = ["Rat", "Ox", "Tiger", "Rabbit", "Dragon", "Snake",
    "Horse", "Goat", "Monkey", "Rooster", "Dog", "Pig"][cycle % 12];
  const element = ["Wood", "Fire", "Earth", "Metal", "Water"][Math.floor(cycle / 2) % 5];
  return `${element} ${animal}`;
}

function longitude(body: Body, date: Date) {
  return Ecliptic(GeoVector(body, date, true)).elon;
}

function sign(degrees: number) {
  return signs[Math.floor(degrees / 30)];
}

// Signed shortest arc, including crossings between Pisces and Aries.
function arc(from: number, to: number) {
  return (to - from + 540) % 360 - 180;
}

function calculateSky(week: string) {
  const start = Date.parse(`${week}T00:00:00Z`);
  const end = start + 7 * day;
  const notes: string[] = [];
  const previous = new Map<Body, string>();
  const tightAspects = new Map<string, { orb: number; date: string }>();
  let year: string | undefined;

  for (let i = 0; i < 7; i++) {
    const date = new Date(start + (i + .5) * day);
    const when = label.format(date);
    const changes: string[] = [];
    const animal = zodiacYear(date);
    if (animal && animal !== year) changes.push(`Year of the ${animal}`);
    year = animal;
    const positions = bodies.map(body => longitude(body, date));
    bodies.forEach((body, j) => {
      const degrees = positions[j];
      const retrograde = j >= 2 && arc(longitude(body, new Date(+date - day / 24)), degrees) < 0;
      const placement = `${sign(degrees)}${retrograde ? " retrograde" : ""}`;
      if (body === Body.Moon) {
        // Reserve exact quarter names for the timed event below.
        const phase = phases[2 * Math.floor(MoonPhase(date) / 90) + 1];
        changes.push(`${phase} in ${placement}`);
      } else if (previous.get(body) !== placement) {
        changes.push(`${body} in ${placement}`);
      }
      previous.set(body, placement);

      // Keep just the closest noon for each aspect involving a fast-moving body.
      if (j > 4) return;
      for (let k = j + 1; k < bodies.length; k++) {
        const separation = Math.abs(arc(degrees, positions[k]));
        for (const [angle, name] of aspects) {
          const orb = Math.abs(separation - angle);
          const key = `${body} ${name} ${bodies[k]}`;
          if (orb <= 1 && orb < (tightAspects.get(key)?.orb ?? Infinity)) {
            tightAspects.set(key, { orb, date: when });
          }
        }
      }
    });
    notes.push(`${when}: ${changes.join(", ")}`);
  }
  let quarter = SearchMoonQuarter(new Date(start));
  while (+quarter.time.date < end) {
    const date = quarter.time.date;
    notes.push(`Exact ${phases[quarter.quarter * 2]} in ${sign(longitude(Body.Moon, date))}: ${date.toISOString()}`);
    quarter = SearchMoonQuarter(new Date(+date + day));
  }
  for (const [type, event] of [
    ["solar", SearchGlobalSolarEclipse(new Date(start - day))],
    ["lunar", SearchLunarEclipse(new Date(start - day))],
  ] as const) {
    const peak = event.peak.date;
    if (+peak >= start && +peak < end) notes.push(`${event.kind} ${type} eclipse: ${peak.toISOString()}`);
  }
  for (const [aspect, { date }] of tightAspects) notes.push(`${date}: ${aspect} within 1 degree`);
  return notes.join("\n");
}

let cached: { week: string; sky: string } | undefined;

export function weeklySky(week: string) {
  if (cached?.week !== week) cached = { week, sky: calculateSky(week) };
  return cached.sky;
}
