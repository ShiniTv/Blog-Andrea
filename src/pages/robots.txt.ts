import type { APIRoute } from "astro";
import { getSiteUrl } from "../lib/site";

export const prerender = false;

export const GET: APIRoute = async ({ url }) => {
  const site = getSiteUrl(url);
  const body = `User-agent: *
Allow: /
Disallow: /admin
Disallow: /admin/

Sitemap: ${site}/sitemap.xml
`;

  return new Response(body, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=86400",
    },
  });
};
