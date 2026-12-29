import { type RouteConfig, index, route } from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("readyz", "routes/readyz.ts"),
  route("api/cards/:id/weekly", "routes/weekly.ts"),
  route("card/:slug", "routes/card.tsx"),
  route("*", "routes/not-found.tsx"),
] satisfies RouteConfig;
