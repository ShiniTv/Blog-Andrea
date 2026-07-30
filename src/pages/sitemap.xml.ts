import type { APIRoute } from "astro";
import { getWritings } from "../lib/writings";
import { getSiteUrl } from "../lib/site";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const site = getSiteUrl(url);
  const writings = await getWritings();

  const staticRoutes = [
    { path: "/", priority: "1.0", changefreq: "weekly" },
    { path: "/galeria", priority: "0.9", changefreq: "weekly" },
    { path: "/escritos", priority: "0.9", changefreq: "weekly" },
    { path: "/sobre", priority: "0.8", changefreq: "monthly" },
    { path: "/copyright", priority: "0.3", changefreq: "yearly" },
  ];

  const urls = [
    ...staticRoutes.map(
      (r) => `  <url>
    <loc>${site}${r.path}</loc>
    <changefreq>${r.changefreq}</changefreq>
    <priority>${r.priority}</priority>
  </url>`,
    ),
    ...writings.map(
      (w) => `  <url>
    <loc>${site}/escritos/${w.slug}</loc>
    <lastmod>${w.createdAt.toISOString()}</lastmod>
    <changefreq>monthly</changefreq>
    <priority>0.7</priority>
  </url>`,
    ),
  ];

  const body = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join("\n")}
</urlset>
`;

  return new Response(body, {
    headers: {
      "Content-Type": "application/xml; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
};
