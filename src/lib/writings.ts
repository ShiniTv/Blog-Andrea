import { getCollection } from "astro:content";
import type { PostRow } from "./database.types";
import { isSupabaseConfigured, supabase } from "./supabase";

export interface WritingItem {
  id: string;
  slug: string;
  title: string;
  description?: string;
  content: string;
  mood?: string;
  status: "draft" | "published";
  createdAt: Date;
  source: "supabase" | "mdx";
}

export function mapPostToWriting(post: PostRow): WritingItem {
  const excerpt = post.excerpt?.trim();
  return {
    id: post.id,
    slug: post.slug,
    title: post.title,
    description: excerpt || post.content?.slice(0, 140) || undefined,
    content: post.content ?? "",
    mood: post.mood ?? undefined,
    status: post.status ?? "published",
    createdAt: new Date(post.created_at),
    source: "supabase",
  };
}

export async function getWritings(): Promise<WritingItem[]> {
  const items: WritingItem[] = [];

  if (isSupabaseConfigured && supabase) {
    let { data, error } = await supabase
      .from("posts")
      .select("id, title, slug, content, excerpt, status, created_at, mood")
      .eq("status", "published")
      .order("created_at", { ascending: false });

    // Compatibilidad si aún no se ejecutó posts-drafts.sql
    if (error && /excerpt|status/i.test(error.message)) {
      const fallback = await supabase
        .from("posts")
        .select("id, title, slug, content, created_at, mood")
        .order("created_at", { ascending: false });
      data = (fallback.data ?? []).map((row) => ({
        ...row,
        excerpt: null,
        status: "published" as const,
      }));
      error = fallback.error;
    }

    if (!error && data) {
      items.push(...data.map(mapPostToWriting));
    } else if (error) {
      console.warn("[writings] Supabase error:", error.message);
    }
  }

  const mdx = await getCollection("writings");
  for (const entry of mdx) {
    if (entry.data.draft) continue;
    if (items.some((item) => item.slug === entry.id)) continue;
    items.push({
      id: entry.id,
      slug: entry.id,
      title: entry.data.title,
      description: entry.data.description,
      content: "",
      mood: entry.data.mood,
      status: "published",
      createdAt: entry.data.createdAt,
      source: "mdx",
    });
  }

  return items.sort((a, b) => b.createdAt.valueOf() - a.createdAt.valueOf());
}

export async function getWritingBySlug(slug: string): Promise<WritingItem | null> {
  if (isSupabaseConfigured && supabase) {
    let { data, error } = await supabase
      .from("posts")
      .select("id, title, slug, content, excerpt, status, created_at, mood")
      .eq("slug", slug)
      .eq("status", "published")
      .maybeSingle();

    if (error && /excerpt|status/i.test(error.message)) {
      const fallback = await supabase
        .from("posts")
        .select("id, title, slug, content, created_at, mood")
        .eq("slug", slug)
        .maybeSingle();
      data = fallback.data
        ? { ...fallback.data, excerpt: null, status: "published" as const }
        : null;
    }

    if (data) return mapPostToWriting(data);
  }

  const mdx = await getCollection("writings");
  const entry = mdx.find((item) => item.id === slug && !item.data.draft);
  if (!entry) return null;

  return {
    id: entry.id,
    slug: entry.id,
    title: entry.data.title,
    description: entry.data.description,
    content: "",
    mood: entry.data.mood,
    status: "published",
    createdAt: entry.data.createdAt,
    source: "mdx",
  };
}
