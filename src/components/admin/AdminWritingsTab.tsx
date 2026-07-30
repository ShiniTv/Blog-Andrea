import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, PostRow } from "../../lib/database.types";
import { renderMarkdownToHtml, WRITING_MOODS } from "../../lib/markdown";
import { slugify } from "../../lib/slugify";
import { AdminPageHeader, adminBtnGhost, adminBtnPrimary } from "./AdminChrome";
import { useAdminDialog } from "./AdminDialog";

type PostStatus = "draft" | "published";
type WriterMode = "write" | "preview";

interface AdminWritingsTabProps {
  supabase: SupabaseClient<Database>;
  posts: PostRow[];
  busy: boolean;
  setBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onNotify: (message: string) => void;
  onReload: () => Promise<void>;
}

function wordCount(text: string) {
  const t = text.trim();
  if (!t) return 0;
  return t.split(/\s+/).length;
}

export default function AdminWritingsTab({
  supabase,
  posts,
  busy,
  setBusy,
  onError,
  onNotify,
  onReload,
}: AdminWritingsTabProps) {
  const { confirm } = useAdminDialog();
  const [open, setOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [postTitle, setPostTitle] = useState("");
  const [postSlug, setPostSlug] = useState("");
  const [postMood, setPostMood] = useState("");
  const [postExcerpt, setPostExcerpt] = useState("");
  const [postContent, setPostContent] = useState("");
  const [postStatus, setPostStatus] = useState<PostStatus>("draft");
  const [mode, setMode] = useState<WriterMode>("write");
  const [showMeta, setShowMeta] = useState(false);
  const [listFilter, setListFilter] = useState<"all" | PostStatus>("all");
  const [dirty, setDirty] = useState(false);
  const [autoStatus, setAutoStatus] = useState<string | null>(null);
  const autosaveRef = useRef<number | null>(null);

  const bodyRef = useRef<HTMLTextAreaElement>(null);
  const titleRef = useRef<HTMLInputElement>(null);

  const previewHtml = useMemo(
    () => renderMarkdownToHtml(postContent || "_Empieza a escribir…_"),
    [postContent],
  );

  const filteredPosts = useMemo(() => {
    if (listFilter === "all") return posts;
    return posts.filter((p) => (p.status ?? "published") === listFilter);
  }, [posts, listFilter]);

  const words = wordCount(postContent);

  const resetForm = () => {
    setEditingId(null);
    setPostTitle("");
    setPostSlug("");
    setPostMood("");
    setPostExcerpt("");
    setPostContent("");
    setPostStatus("draft");
    setMode("write");
    setShowMeta(false);
    setDirty(false);
  };

  const closeWriter = async () => {
    if (dirty) {
      const ok = await confirm({
        title: "Hay cambios sin guardar",
        description: "Si sales ahora, se perderán los cambios de esta sesión.",
        confirmLabel: "Salir igual",
        cancelLabel: "Seguir escribiendo",
        danger: true,
      });
      if (!ok) return;
    }
    setOpen(false);
    resetForm();
  };

  const openNew = () => {
    resetForm();
    setOpen(true);
    window.setTimeout(() => titleRef.current?.focus(), 80);
  };

  const editPost = (post: PostRow) => {
    setEditingId(post.id);
    setPostTitle(post.title);
    setPostSlug(post.slug);
    setPostMood(post.mood ?? "");
    setPostExcerpt(post.excerpt ?? "");
    setPostContent(post.content ?? "");
    setPostStatus(post.status ?? "published");
    setMode("write");
    setShowMeta(false);
    setDirty(false);
    setOpen(true);
    window.setTimeout(() => bodyRef.current?.focus(), 80);
  };

  const markDirty = () => setDirty(true);

  const wrapSelection = (before: string, after = before) => {
    const el = bodyRef.current;
    if (!el) {
      setPostContent((prev) => `${prev}${before}texto${after}`);
      markDirty();
      return;
    }
    const start = el.selectionStart;
    const end = el.selectionEnd;
    const selected = postContent.slice(start, end) || "texto";
    const next = postContent.slice(0, start) + before + selected + after + postContent.slice(end);
    setPostContent(next);
    markDirty();
    window.setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  const savePost = async (forceStatus?: PostStatus, andClose = false) => {
    if (!postTitle.trim()) {
      onError("Pon un título para guardar.");
      titleRef.current?.focus();
      return;
    }
    if (!postContent.trim()) {
      onError("El escrito está vacío.");
      bodyRef.current?.focus();
      return;
    }

    setBusy(true);
    onError(null);

    const status = forceStatus ?? postStatus;
    const payload = {
      title: postTitle.trim(),
      slug: (postSlug.trim() || slugify(postTitle)).slice(0, 80),
      mood: postMood.trim() || null,
      excerpt: postExcerpt.trim() || null,
      content: postContent,
      status,
    };

    try {
      if (editingId) {
        const { error } = await supabase.from("posts").update(payload).eq("id", editingId);
        if (error) throw error;
        onNotify(status === "draft" ? "Borrador guardado" : "Escrito publicado");
      } else {
        const { data, error } = await supabase.from("posts").insert(payload).select("id").single();
        if (error) throw error;
        if (data?.id) setEditingId(data.id);
        onNotify(status === "draft" ? "Borrador creado" : "Escrito publicado");
      }
      setPostStatus(status);
      setPostSlug(payload.slug);
      setDirty(false);
      await onReload();
      if (andClose) {
        setOpen(false);
        resetForm();
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "Error al guardar el escrito");
    } finally {
      setBusy(false);
    }
  };

  const deletePost = async (post: PostRow) => {
    const ok = await confirm({
      title: `¿Eliminar “${post.title}”?`,
      description: "Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    const { error } = await supabase.from("posts").delete().eq("id", post.id);
    if (error) onError(error.message);
    else {
      if (editingId === post.id) {
        setOpen(false);
        resetForm();
      }
      onNotify("Escrito eliminado");
      await onReload();
    }
  };

  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [open]);

  // Autosave borrador cada ~8s si hay cambios
  useEffect(() => {
    if (!open || !dirty || busy) return;
    if (!postTitle.trim() || !postContent.trim()) return;

    if (autosaveRef.current) window.clearTimeout(autosaveRef.current);
    autosaveRef.current = window.setTimeout(() => {
      void (async () => {
        setAutoStatus("Guardando…");
        const status: PostStatus = "draft";
        const payload = {
          title: postTitle.trim(),
          slug: (postSlug.trim() || slugify(postTitle)).slice(0, 80),
          mood: postMood.trim() || null,
          excerpt: postExcerpt.trim() || null,
          content: postContent,
          status,
        };
        try {
          if (editingId) {
            const { error } = await supabase.from("posts").update(payload).eq("id", editingId);
            if (error) throw error;
          } else {
            const { data, error } = await supabase.from("posts").insert(payload).select("id").single();
            if (error) throw error;
            if (data?.id) setEditingId(data.id);
          }
          setPostStatus("draft");
          setPostSlug(payload.slug);
          setDirty(false);
          setAutoStatus("Borrador auto-guardado");
          await onReload();
          window.setTimeout(() => setAutoStatus(null), 2500);
        } catch {
          setAutoStatus("No se pudo auto-guardar");
        }
      })();
    }, 8000);

    return () => {
      if (autosaveRef.current) window.clearTimeout(autosaveRef.current);
    };
  }, [
    open,
    dirty,
    busy,
    postTitle,
    postSlug,
    postMood,
    postExcerpt,
    postContent,
    editingId,
    supabase,
    onReload,
  ]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === "s") {
        e.preventDefault();
        void savePost();
      }
      if (mod && e.key === "Enter") {
        e.preventDefault();
        void savePost("published");
      }
      if (e.key === "Escape") void closeWriter();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, postTitle, postSlug, postMood, postExcerpt, postContent, postStatus, editingId, dirty]);

  const onTitleKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      bodyRef.current?.focus();
    }
  };

  return (
    <section>
      <AdminPageHeader
        eyebrow="Narrativa"
        title="Escritos"
        description="Tu biblioteca. Abre el lienzo para escribir sin ruido."
        action={
          <button type="button" onClick={openNew} className={`${adminBtnPrimary} !min-h-11`}>
            Escribir
          </button>
        }
      />

      <div className="mb-5 flex gap-1 overflow-x-auto [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {(
          [
            ["all", "Todos"],
            ["published", "Publicados"],
            ["draft", "Borradores"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setListFilter(id)}
            className={`shrink-0 min-h-10 px-4 font-sans text-[11px] uppercase tracking-[0.14em] transition-colors ${
              listFilter === id
                ? "bg-charcoal text-off-white"
                : "text-charcoal/45 hover:text-charcoal"
            }`}
          >
            {label}
            <span className="ml-1.5 tabular-nums opacity-50">
              {id === "all"
                ? posts.length
                : posts.filter((p) => (p.status ?? "published") === id).length}
            </span>
          </button>
        ))}
      </div>

      {filteredPosts.length === 0 ? (
        <div className="border border-dashed border-sand/70 py-20 text-center sm:py-24">
          <p className="font-serif text-xl text-charcoal/55 sm:text-2xl">Nada aquí todavía</p>
          <p className="mt-2 font-sans text-sm text-charcoal/40">Un título y espacio en blanco bastan.</p>
          <button
            type="button"
            onClick={openNew}
            className={`${adminBtnPrimary} mt-8 !min-h-12`}
          >
            Empezar a escribir
          </button>
        </div>
      ) : (
        <ul className="divide-y divide-sand/55 border-y border-sand/55">
          {filteredPosts.map((post) => (
            <li key={post.id}>
              <button
                type="button"
                onClick={() => editPost(post)}
                className="flex w-full flex-col gap-1.5 px-1 py-5 text-left transition-colors hover:bg-sand/15 active:bg-sand/25 sm:px-3 sm:py-6"
              >
                <div className="flex items-baseline justify-between gap-3">
                  <span className="min-w-0 font-serif text-xl leading-snug tracking-tight text-charcoal sm:text-2xl">
                    {post.title}
                  </span>
                  <span
                    className={`shrink-0 font-sans text-[10px] uppercase tracking-[0.14em] ${
                      post.status === "draft" ? "text-charcoal/35" : "text-charcoal/55"
                    }`}
                  >
                    {post.status === "draft" ? "Borrador" : "Live"}
                  </span>
                </div>
                {(post.excerpt || post.mood) && (
                  <span className="line-clamp-2 font-sans text-sm leading-relaxed text-charcoal/45">
                    {post.mood ? `${post.mood} · ` : ""}
                    {post.excerpt}
                  </span>
                )}
              </button>
              <div className="mb-4 flex gap-4 px-1 sm:px-3">
                {post.status === "published" && (
                  <a
                    href={`/escritos/${post.slug}`}
                    className="font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/40 hover:text-charcoal"
                    onClick={(e) => e.stopPropagation()}
                  >
                    Ver
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => void deletePost(post)}
                  className="font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/35 hover:text-charcoal"
                >
                  Eliminar
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}

      {/* Lienzo de escritura — pantalla completa, sin ruido */}
      {open && (
        <div
          className="fixed inset-0 z-[70] flex flex-col bg-off-white text-charcoal"
          role="dialog"
          aria-modal="true"
          aria-label={editingId ? "Editar escrito" : "Nuevo escrito"}
        >
          {/* Barra mínima */}
          <header className="flex shrink-0 items-center justify-between gap-2 border-b border-sand/40 px-3 pt-[env(safe-area-inset-top)] sm:px-5">
            <button
              type="button"
              onClick={() => void closeWriter()}
              className="inline-flex min-h-12 items-center gap-1.5 px-1 font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/50 hover:text-charcoal"
            >
              <span aria-hidden="true">←</span>
              Biblioteca
            </button>

            <div className="flex items-center gap-0.5" role="tablist" aria-label="Modo">
              {(
                [
                  ["write", "Escribir"],
                  ["preview", "Leer"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={mode === id}
                  onClick={() => setMode(id)}
                  className={`min-h-10 px-3 font-sans text-[11px] uppercase tracking-[0.12em] transition-colors ${
                    mode === id ? "text-charcoal" : "text-charcoal/35 hover:text-charcoal/60"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              disabled={busy}
              onClick={() => void savePost()}
              className="inline-flex min-h-12 min-w-[4.5rem] items-center justify-end px-1 font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal disabled:opacity-40"
            >
              {busy ? "…" : dirty ? "Guardar" : "Listo"}
            </button>
          </header>
          {autoStatus && (
            <p className="border-b border-sand/30 px-5 py-1.5 text-center font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/40">
              {autoStatus}
            </p>
          )}

          {/* Lienzo */}
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain">
            <div className="mx-auto w-full max-w-[40rem] px-5 pb-36 pt-8 sm:px-8 sm:pt-12 md:pt-14">
              {mode === "write" ? (
                <form
                  onSubmit={(e: FormEvent) => {
                    e.preventDefault();
                    void savePost();
                  }}
                  className="flex flex-col"
                >
                  <input
                    ref={titleRef}
                    value={postTitle}
                    onChange={(e) => {
                      setPostTitle(e.target.value);
                      if (!editingId) setPostSlug(slugify(e.target.value));
                      markDirty();
                    }}
                    onKeyDown={onTitleKeyDown}
                    placeholder="Título"
                    className="w-full bg-transparent font-serif text-[1.75rem] leading-tight tracking-tight text-charcoal outline-none placeholder:text-charcoal/25 sm:text-4xl"
                    autoComplete="off"
                    enterKeyHint="next"
                  />

                  {/* Formato mínimo — solo al escribir */}
                  <div className="mt-5 flex items-center gap-1 border-y border-sand/35 py-1.5 sm:mt-6">
                    {(
                      [
                        ["**", "**", "N"],
                        ["*", "*", "C"],
                        ["## ", "", "H2"],
                        ["- ", "", "•"],
                      ] as const
                    ).map(([before, after, label]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => wrapSelection(before, after)}
                        className="min-h-9 min-w-9 font-sans text-[11px] text-charcoal/40 transition-colors hover:text-charcoal"
                        aria-label={`Insertar ${label}`}
                      >
                        {label}
                      </button>
                    ))}
                    <span className="ml-auto font-sans text-[10px] tabular-nums tracking-wide text-charcoal/30">
                      {words > 0 ? `${words} pal.` : ""}
                    </span>
                  </div>

                  <textarea
                    ref={bodyRef}
                    value={postContent}
                    onChange={(e) => {
                      setPostContent(e.target.value);
                      markDirty();
                    }}
                    placeholder="Escribe aquí… sin prisa."
                    className="mt-5 min-h-[55dvh] w-full flex-1 resize-none bg-transparent font-serif text-[1.0625rem] leading-[1.85] text-charcoal outline-none placeholder:text-charcoal/25 sm:mt-6 sm:min-h-[60dvh] sm:text-lg sm:leading-[1.9]"
                    spellCheck
                  />

                  {/* Meta plegable */}
                  <div className="mt-10 border-t border-sand/40 pt-4">
                    <button
                      type="button"
                      onClick={() => setShowMeta((v) => !v)}
                      className="flex w-full items-center justify-between py-2 font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/40"
                    >
                      Detalles
                      <span aria-hidden="true">{showMeta ? "−" : "+"}</span>
                    </button>

                    {showMeta && (
                      <div className="space-y-5 pb-4 pt-2">
                        <div>
                          <label className="mb-1.5 block font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/40">
                            URL
                          </label>
                          <input
                            value={postSlug}
                            onChange={(e) => {
                              setPostSlug(slugify(e.target.value));
                              markDirty();
                            }}
                            className="w-full border-b border-sand/50 bg-transparent py-2 font-sans text-sm text-charcoal/70 outline-none focus:border-charcoal"
                          />
                        </div>
                        <div>
                          <label className="mb-1.5 block font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/40">
                            Mood
                          </label>
                          <select
                            value={postMood}
                            onChange={(e) => {
                              setPostMood(e.target.value);
                              markDirty();
                            }}
                            className="w-full border-b border-sand/50 bg-transparent py-2 font-sans text-sm text-charcoal outline-none focus:border-charcoal"
                          >
                            <option value="">Sin mood</option>
                            {WRITING_MOODS.map((mood) => (
                              <option key={mood} value={mood}>
                                {mood}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="mb-1.5 block font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/40">
                            Extracto · {postExcerpt.length}/220
                          </label>
                          <textarea
                            rows={2}
                            value={postExcerpt}
                            onChange={(e) => {
                              setPostExcerpt(e.target.value);
                              markDirty();
                            }}
                            maxLength={220}
                            placeholder="Una frase para la lista…"
                            className="w-full resize-none bg-transparent py-1 font-sans text-sm leading-relaxed text-charcoal outline-none placeholder:text-charcoal/30"
                          />
                        </div>
                        <div className="flex gap-2">
                          {(
                            [
                              ["draft", "Borrador"],
                              ["published", "Publicado"],
                            ] as const
                          ).map(([value, label]) => (
                            <button
                              key={value}
                              type="button"
                              onClick={() => {
                                setPostStatus(value);
                                markDirty();
                              }}
                              className={`min-h-10 flex-1 border font-sans text-[10px] uppercase tracking-[0.12em] ${
                                postStatus === value
                                  ? "border-charcoal bg-charcoal text-off-white"
                                  : "border-sand/60 text-charcoal/45"
                              }`}
                            >
                              {label}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </form>
              ) : (
                <article className="pb-8">
                  <h1 className="font-serif text-[1.75rem] leading-tight tracking-tight text-charcoal sm:text-4xl">
                    {postTitle || "Sin título"}
                  </h1>
                  {postExcerpt && (
                    <p className="mt-4 font-sans text-sm leading-relaxed text-charcoal/50 sm:text-[15px]">
                      {postExcerpt}
                    </p>
                  )}
                  <div
                    className="prose-writing mt-10"
                    dangerouslySetInnerHTML={{ __html: previewHtml }}
                  />
                </article>
              )}
            </div>
          </div>

          {/* Acciones fijas — pulgar */}
          <footer className="shrink-0 border-t border-sand/40 bg-off-white/95 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur-md sm:px-6">
            <div className="mx-auto flex max-w-[40rem] gap-2 sm:gap-3">
              <button
                type="button"
                disabled={busy}
                onClick={() => void savePost("draft")}
                className={`${adminBtnGhost} flex-1 !min-h-[3.25rem] !text-[10px] sm:!text-[11px]`}
              >
                {busy ? "…" : "Borrador"}
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => void savePost("published", true)}
                className={`${adminBtnPrimary} flex-[1.35] !min-h-[3.25rem] !text-[10px] sm:!text-[11px]`}
              >
                {busy ? "…" : "Publicar"}
              </button>
            </div>
            <p className="mx-auto mt-2 hidden max-w-[40rem] text-center font-sans text-[10px] text-charcoal/30 sm:block">
              ⌘/Ctrl+S guardar · ⌘/Ctrl+Enter publicar · Esc salir
            </p>
          </footer>
        </div>
      )}
    </section>
  );
}
