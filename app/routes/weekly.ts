import { TAROT_CARDS } from "~/data/cards";
import { weeklyMeanings } from "~/lib/tarot/weekly.server";
import type { Route } from "./+types/weekly";

export async function loader({ params, request }: Route.LoaderArgs) {
  const card = TAROT_CARDS.find(({ id }) => String(id) === params.id);
  if (!card) return new Response(null, { status: 404 });
  const headers = { "Cache-Control": "no-store", "X-Robots-Tag": "noindex" };
  if (request.method === "HEAD") return new Response(null, { headers });
  return Response.json(await weeklyMeanings(card, true), { headers });
}
