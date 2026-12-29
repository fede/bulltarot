import { checkDatabase } from "~/lib/tarot/weekly.server";

export function loader() {
  const headers = { "Cache-Control": "no-store" };
  try {
    checkDatabase();
    return new Response("ok", { headers });
  } catch (error) {
    console.error("SQLite readiness check failed", error);
    return new Response("unavailable", { status: 503, headers });
  }
}
