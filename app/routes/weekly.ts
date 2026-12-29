import { TAROT_CARDS } from "~/data/cards";
import { weeklyMeanings } from "~/lib/tarot/weekly.server";
import type { Route } from "./+types/weekly";

export async function action({ params, request }: Route.ActionArgs) {
  if (request.method !== "POST") return new Response(null, { status: 405 });
  const card = TAROT_CARDS.find(({ id }) => String(id) === params.id);
  if (!card) return new Response(null, { status: 404 });
  return Response.json(await weeklyMeanings(card, true), {
    headers: { "Cache-Control": "no-store" },
  });
}
