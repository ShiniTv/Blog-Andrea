import { useCallback, useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import type { PhotographyRow, PostRow, SiteMediaRow } from "../../lib/database.types";
import type { CoverSlot } from "../../lib/site-media";
import { optimizeHomeImage } from "../../lib/optimize-home-image";
import ThemeToggle from "../ui/ThemeToggle";
import {
  AdminCard,
  AdminField,
  AdminPageHeader,
  adminBtnGhost,
  adminBtnPrimary,
  adminInputClass,
} from "./AdminChrome";
import AdminHomeTab from "./AdminHomeTab";
import AdminWritingsTab from "./AdminWritingsTab";
import AdminProfileTab from "./AdminProfileTab";
import { AdminDialogProvider, useAdminDialog } from "./AdminDialog";
import { AdminToastProvider, useAdminToast } from "./AdminToast";

type Tab = "inicio" | "media" | "escritos" | "perfil";

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

const EMPTY_COVERS: Record<CoverSlot, SiteMediaRow | null> = {
  home_hero: null,
  home_feature: null,
  gallery_hero: null,
  escritos_hero: null,
};

interface AdminPanelProps {
  initialTab?: Tab;
}

export default function AdminPanel({ initialTab = "media" }: AdminPanelProps) {
  return (
    <AdminDialogProvider>
      <AdminToastProvider>
        <AdminPanelBody initialTab={initialTab} />
      </AdminToastProvider>
    </AdminDialogProvider>
  );
}

function AdminPanelBody({ initialTab = "media" }: AdminPanelProps) {
  const { user, loading, signOut, supabase } = useAuth();
  const { confirm, prompt } = useAdminDialog();
  const toast = useAdminToast();
  const [tab, setTab] = useState<Tab>(initialTab);
  const [photos, setPhotos] = useState<PhotographyRow[]>([]);
  const [posts, setPosts] = useState<PostRow[]>([]);
  const [homeMedia, setHomeMedia] = useState<Record<CoverSlot, SiteMediaRow | null>>(EMPTY_COVERS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dragging, setDragging] = useState(false);
  const [headerCompact, setHeaderCompact] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());

  const [title, setTitle] = useState("");
  const [featured, setFeatured] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [optimized, setOptimized] = useState<{
    blob: Blob;
    width: number;
    height: number;
    originalBytes: number;
  } | null>(null);
  const [prepBusy, setPrepBusy] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const dropId = useId();

  useEffect(() => {
    if (!loading && !user) window.location.replace("/admin");
  }, [loading, user]);

  useEffect(() => {
    const onScroll = () => setHeaderCompact(window.scrollY > 24);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    setSelectedIds(new Set());
  }, [tab]);

  const notify = useCallback(
    (text: string) => {
      setMessage(text);
      toast.push(text, "ok");
      window.setTimeout(() => setMessage(null), 3500);
    },
    [toast],
  );

  const reportError = useCallback(
    (text: string) => {
      setError(text);
      toast.push(text, "error");
    },
    [toast],
  );

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setError(null);
    const [photoRes, postRes, homeRes] = await Promise.all([
      supabase.from("photography").select("*").order("created_at", { ascending: false }),
      supabase.from("posts").select("*").order("created_at", { ascending: false }),
      supabase.from("site_media").select("*").in("slot", [
        "home_hero",
        "home_feature",
        "gallery_hero",
        "escritos_hero",
      ]),
    ]);
    if (photoRes.error) reportError(photoRes.error.message);
    else setPhotos(photoRes.data ?? []);
    if (postRes.error) reportError(postRes.error.message);
    else setPosts(postRes.data ?? []);
    if (homeRes.error) {
      if (!homeRes.error.message.toLowerCase().includes("does not exist")) {
        reportError(homeRes.error.message);
      }
      setHomeMedia(EMPTY_COVERS);
    } else {
      const next = { ...EMPTY_COVERS };
      for (const row of homeRes.data ?? []) {
        if (row.slot in next) next[row.slot as CoverSlot] = row;
      }
      setHomeMedia(next);
    }
  }, [supabase, reportError]);

  useEffect(() => {
    if (user && supabase) void loadData();
  }, [user, supabase, loadData]);

  useEffect(() => {
    if (!file) {
      setPreview(null);
      setOptimized(null);
      return;
    }

    let revoked: string | null = null;
    let cancelled = false;

    const run = async () => {
      if (file.type.startsWith("video/")) {
        setOptimized(null);
        setPreview(null);
        return;
      }
      if (!file.type.startsWith("image/")) {
        setOptimized(null);
        setPreview(null);
        return;
      }

      setPrepBusy(true);
      setError(null);
      try {
        const result = await optimizeHomeImage(file, 2000);
        if (cancelled) return;
        const url = URL.createObjectURL(result.blob);
        revoked = url;
        setOptimized({
          blob: result.blob,
          width: result.width,
          height: result.height,
          originalBytes: file.size,
        });
        setPreview(url);
      } catch (err) {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : "No se pudo optimizar");
          setOptimized(null);
          setPreview(null);
        }
      } finally {
        if (!cancelled) setPrepBusy(false);
      }
    };

    void run();
    return () => {
      cancelled = true;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [file]);

  const pickFile = (next: File | null) => {
    setFile(next);
    if (next && !title.trim()) {
      setTitle(next.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " "));
    }
  };

  const onUpload = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!supabase || !file) return;
    setBusy(true);
    setError(null);

    try {
      const isVideo = file.type.startsWith("video/");
      const id = crypto.randomUUID();

      let uploadBody: Blob | File = file;
      let contentType = file.type || undefined;
      let ext = file.name.split(".").pop()?.toLowerCase() || (isVideo ? "mp4" : "jpg");

      if (!isVideo) {
        if (!optimized) throw new Error("Espera a que termine la previsualización optimizada.");
        uploadBody = optimized.blob;
        contentType = "image/webp";
        ext = "webp";
      }

      const folder = isVideo ? "videos" : "images";
      const objectPath = `admin/${folder}/${id}.${ext}`;

      const { error: uploadError } = await supabase.storage.from("gallery").upload(objectPath, uploadBody, {
        contentType,
        upsert: false,
        cacheControl: "31536000",
      });
      if (uploadError) throw uploadError;

      const url = supabase.storage.from("gallery").getPublicUrl(objectPath).data.publicUrl;

      const { error: insertError } = await supabase.from("photography").insert({
        title: title.trim() || file.name,
        url_thumbnail: url,
        url_high_res: url,
        url_video: isVideo ? url : null,
        media_type: isVideo ? "video" : "image",
        is_featured: featured,
      });
      if (insertError) throw insertError;

      setTitle("");
      setFeatured(false);
      pickFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      notify(
        isVideo
          ? "Video publicado en la galería"
          : `Imagen publicada (${optimized?.width}×${optimized?.height} WebP)`,
      );
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Error al subir");
      toast.push(err instanceof Error ? err.message : "Error al subir", "error");
    } finally {
      setBusy(false);
    }
  };

  const onDrop = (event: DragEvent) => {
    event.preventDefault();
    setDragging(false);
    const next = event.dataTransfer.files?.[0];
    if (next) pickFile(next);
  };

  const toggleFeatured = async (row: PhotographyRow) => {
    if (!supabase) return;
    const { error: updateError } = await supabase
      .from("photography")
      .update({ is_featured: !row.is_featured })
      .eq("id", row.id);
    if (updateError) reportError(updateError.message);
    else await loadData();
  };

  const renameMedia = async (row: PhotographyRow) => {
    if (!supabase) return;
    const next = await prompt({
      title: "Renombrar pieza",
      description: "Este título se muestra en la galería pública.",
      defaultValue: row.title ?? "",
      placeholder: "Sin título",
      confirmLabel: "Guardar",
    });
    if (next === null) return;
    const { error: updateError } = await supabase
      .from("photography")
      .update({ title: next.trim() })
      .eq("id", row.id);
    if (updateError) reportError(updateError.message);
    else await loadData();
  };

  const deleteMedia = async (row: PhotographyRow) => {
    if (!supabase) return;
    const ok = await confirm({
      title: `¿Eliminar “${row.title || "sin título"}”?`,
      description: "Se quitará de la galería pública. Esta acción no se puede deshacer.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    const { error: deleteError } = await supabase.from("photography").delete().eq("id", row.id);
    if (deleteError) reportError(deleteError.message);
    else {
      notify("Eliminado de la galería");
      setSelectedIds((prev) => {
        const next = new Set(prev);
        next.delete(row.id);
        return next;
      });
      await loadData();
    }
  };

  const deleteSelected = async () => {
    if (!supabase || selectedIds.size === 0) return;
    const ok = await confirm({
      title: `¿Eliminar ${selectedIds.size} piezas?`,
      description: "Se quitarán de la galería pública. No se puede deshacer.",
      confirmLabel: "Eliminar selección",
      danger: true,
    });
    if (!ok) return;
    const ids = [...selectedIds];
    const { error: deleteError } = await supabase.from("photography").delete().in("id", ids);
    if (deleteError) reportError(deleteError.message);
    else {
      notify(`${ids.length} eliminadas`);
      setSelectedIds(new Set());
      await loadData();
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  if (loading || !user) {
    return (
      <div className="flex min-h-dvh items-center justify-center px-6">
        <p className="font-sans text-sm text-charcoal/50">Cargando panel…</p>
      </div>
    );
  }

  const sections = [
    ["perfil", "Perfil", null],
    ["inicio", "Portadas", 4],
    ["media", "Media", photos.length],
    ["escritos", "Escritos", posts.length],
  ] as const;

  const selectTab = (id: Tab) => {
    setTab(id);
    const url = new URL(window.location.href);
    url.searchParams.set("tab", id);
    window.history.replaceState({}, "", url);
  };

  return (
    <div className="min-h-dvh bg-off-white pb-[env(safe-area-inset-bottom)] text-charcoal">
      <header className="sticky top-0 z-40 border-b border-sand/50 bg-off-white/95 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div
          className={`mx-auto flex max-w-6xl items-center gap-3 px-4 transition-[padding] duration-200 sm:px-8 md:h-[3.75rem] md:gap-6 md:px-10 md:py-0 ${
            headerCompact ? "py-1.5 md:py-0" : "py-2.5 md:py-0"
          }`}
        >
          <div className={`flex min-w-0 shrink-0 items-center gap-2 md:gap-3 ${headerCompact ? "md:opacity-100" : ""}`}>
            <a
              href="/"
              className={`inline-flex shrink-0 items-center justify-center text-charcoal/40 transition-colors hover:text-charcoal md:size-auto md:gap-1.5 md:pr-1 md:font-sans md:text-[10px] md:uppercase md:tracking-[0.16em] ${
                headerCompact ? "size-8" : "size-9"
              }`}
              aria-label="Volver al sitio público"
              title="Sitio público"
            >
              <span aria-hidden="true">←</span>
              <span className="hidden md:inline">Sitio</span>
            </a>
            <h1
              className={`truncate font-serif leading-none tracking-tight text-charcoal transition-[font-size] duration-200 md:text-[1.35rem] ${
                headerCompact ? "text-base" : "text-lg"
              }`}
            >
              Panel
            </h1>
          </div>

          {/* Tabs escritorio: ocupan el centro y equilibran la franja */}
          <nav
            className="hidden min-w-0 flex-1 items-center justify-center gap-1 md:flex lg:gap-2"
            role="tablist"
            aria-label="Secciones"
          >
            {sections.map(([id, label, count]) => (
              <button
                key={id}
                type="button"
                role="tab"
                aria-selected={tab === id}
                onClick={() => selectTab(id)}
                className={`relative px-3.5 py-2 font-sans text-[11px] uppercase tracking-[0.14em] transition-colors lg:px-4 ${
                  tab === id
                    ? "text-charcoal after:absolute after:inset-x-3 after:bottom-0 after:h-px after:bg-charcoal"
                    : "text-charcoal/40 hover:text-charcoal/70"
                }`}
              >
                {label}
                {count !== null && (
                  <span className="ml-1.5 tabular-nums text-charcoal/30">{count}</span>
                )}
              </button>
            ))}
          </nav>

          <div className="ml-auto flex shrink-0 items-center gap-1.5 md:gap-2">
            <ThemeToggle />
            {tab !== "perfil" && (
              <a
                href={tab === "escritos" ? "/escritos" : tab === "inicio" ? "/" : "/galeria"}
                className={`${adminBtnGhost} !min-h-9 !px-2.5 !text-[10px] md:!min-h-9 md:!px-3.5 md:!text-[11px]`}
              >
                Ver
              </a>
            )}
            <button
              type="button"
              onClick={() => void signOut().then(() => window.location.assign("/admin"))}
              className={`${adminBtnPrimary} !min-h-9 !px-2.5 !text-[10px] md:!min-h-9 md:!px-3.5 md:!text-[11px]`}
            >
              Salir
            </button>
          </div>
        </div>

        <nav
          className="mx-auto flex max-w-6xl gap-0 overflow-x-auto overscroll-x-contain px-2 [-ms-overflow-style:none] [scrollbar-width:none] md:hidden [&::-webkit-scrollbar]:hidden"
          role="tablist"
          aria-label="Secciones"
        >
          {sections.map(([id, label, count]) => (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={tab === id}
              onClick={() => selectTab(id)}
              className={`-mb-px shrink-0 border-b-2 px-3 py-2.5 font-sans text-[10px] uppercase tracking-[0.12em] transition-colors ${
                tab === id
                  ? "border-charcoal text-charcoal"
                  : "border-transparent text-charcoal/40 hover:text-charcoal/70"
              }`}
            >
              {label}
              {count !== null && (
                <span className="ml-1 tabular-nums text-charcoal/30">{count}</span>
              )}
            </button>
          ))}
        </nav>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-5 sm:px-8 sm:py-8 md:px-10 md:py-10">
        {(message || error) && (
          <p
            className={`mb-8 border px-5 py-4 font-sans text-sm leading-relaxed ${
              error
                ? "border-charcoal bg-charcoal text-off-white"
                : "border-sand/80 bg-off-white text-charcoal"
            }`}
            role="status"
          >
            {error ?? message}
          </p>
        )}

        {tab === "perfil" && supabase && user && (
          <AdminProfileTab
            supabase={supabase}
            user={user}
            busy={busy}
            setBusy={setBusy}
            onError={(m) => (m ? reportError(m) : setError(null))}
            onNotify={notify}
          />
        )}

        {tab === "inicio" && supabase && (
          <AdminHomeTab
            supabase={supabase}
            rows={homeMedia}
            busy={busy}
            setBusy={setBusy}
            onError={(m) => (m ? reportError(m) : setError(null))}
            onNotify={notify}
            onReload={loadData}
          />
        )}

        {tab === "media" && (
          <section>
            <AdminPageHeader
              eyebrow="Galería pública"
              title="Media"
              description="Optimiza a WebP, previsualiza y publica. Destaca, renombra o elimina piezas del inventario."
              action={
                <a href="/galeria" className={`${adminBtnGhost} !min-h-11 !text-[10px]`}>
                  Ver galería
                </a>
              }
            />

            <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-10 xl:gap-12">
              <AdminCard className="lg:sticky lg:top-32 lg:self-start">
                <form onSubmit={onUpload} className="space-y-5">
                  <h3 className="font-serif text-xl tracking-tight text-charcoal">Nueva pieza</h3>

                  <div
                    id={dropId}
                    onDragEnter={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragging(true);
                    }}
                    onDragLeave={() => setDragging(false)}
                    onDrop={onDrop}
                    onClick={() => fileInputRef.current?.click()}
                    className={`flex min-h-52 cursor-pointer flex-col items-center justify-center gap-2 border border-dashed px-4 py-8 text-center transition-colors sm:min-h-56 ${
                      dragging
                        ? "border-charcoal bg-sand/35"
                        : "border-sand/80 bg-sand/15 hover:border-charcoal/35"
                    }`}
                  >
                    {preview ? (
                      <img src={preview} alt="" className="max-h-52 w-full object-contain" />
                    ) : prepBusy ? (
                      <p className="font-sans text-sm text-charcoal/55">Optimizando…</p>
                    ) : file?.type.startsWith("video/") ? (
                      <p className="font-serif text-xl text-charcoal">Video listo</p>
                    ) : (
                      <>
                        <p className="font-serif text-xl text-charcoal">Toca o suelta</p>
                        <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/40">
                          JPG · WebP · MP4
                        </p>
                      </>
                    )}
                    {file && (
                      <p className="font-sans text-[11px] text-charcoal/45">
                        {formatBytes(file.size)}
                        {optimized
                          ? ` → ${formatBytes(optimized.blob.size)} · ${optimized.width}×${optimized.height}`
                          : ""}
                      </p>
                    )}
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      className="sr-only"
                      onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
                    />
                  </div>

                  {(file || optimized) && (
                    <button
                      type="button"
                      onClick={() => {
                        pickFile(null);
                        if (fileInputRef.current) fileInputRef.current.value = "";
                      }}
                      className={`${adminBtnGhost} w-full !min-h-11 !text-[10px]`}
                    >
                      Descartar
                    </button>
                  )}

                  <AdminField label="Título">
                    <input
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      className={adminInputClass}
                      placeholder="Ej. Luz de tarde"
                    />
                  </AdminField>

                  <label className="flex min-h-11 items-center gap-3 font-sans text-sm text-charcoal/65">
                    <input
                      type="checkbox"
                      checked={featured}
                      onChange={(e) => setFeatured(e.target.checked)}
                      className="size-4 accent-charcoal"
                    />
                    Destacada en galería
                  </label>

                  <button
                    type="submit"
                    disabled={
                      busy ||
                      prepBusy ||
                      !file ||
                      (Boolean(file?.type.startsWith("image/")) && !optimized)
                    }
                    className={`${adminBtnPrimary} w-full`}
                  >
                    {busy ? "Publicando…" : prepBusy ? "Preparando…" : "Publicar"}
                  </button>
                </form>
              </AdminCard>

              <div>
                <div className="mb-5 flex flex-wrap items-baseline justify-between gap-3 border-b border-sand/60 pb-4">
                  <h3 className="font-serif text-xl tracking-tight text-charcoal sm:text-2xl">
                    Inventario
                  </h3>
                  <div className="flex flex-wrap items-center gap-3">
                    <span className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/40">
                      {photos.length} piezas
                    </span>
                    {selectedIds.size > 0 && (
                      <button
                        type="button"
                        onClick={() => void deleteSelected()}
                        className="font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/60 underline underline-offset-2 hover:text-charcoal"
                      >
                        Borrar {selectedIds.size}
                      </button>
                    )}
                  </div>
                </div>

                {photos.length === 0 ? (
                  <div className="border border-dashed border-sand/80 bg-off-white/60 py-20 text-center">
                    <p className="font-serif text-lg text-charcoal/50">Aún vacío</p>
                    <p className="mt-2 font-sans text-sm text-charcoal/40">
                      Sube la primera pieza desde el panel.
                    </p>
                  </div>
                ) : (
                  <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
                    {photos.map((row) => (
                      <li key={row.id} className="overflow-hidden border border-sand/60 bg-off-white">
                        <div className="relative aspect-[3/4] bg-sand/25">
                          <label className="absolute right-2 top-2 z-10 flex size-7 cursor-pointer items-center justify-center bg-off-white/90">
                            <input
                              type="checkbox"
                              checked={selectedIds.has(row.id)}
                              onChange={() => toggleSelect(row.id)}
                              className="size-3.5 accent-charcoal"
                              aria-label={`Seleccionar ${row.title || "pieza"}`}
                            />
                          </label>
                          {row.media_type === "video" ? (
                            <video
                              src={row.url_video ?? row.url_thumbnail}
                              className="h-full w-full object-cover"
                              muted
                              playsInline
                              preload="metadata"
                            />
                          ) : (
                            <img
                              src={row.url_thumbnail}
                              alt={row.title ?? ""}
                              className="h-full w-full object-cover"
                              loading="lazy"
                            />
                          )}
                          {row.is_featured && (
                            <span className="absolute left-2 top-2 bg-charcoal/85 px-1.5 py-0.5 font-sans text-[8px] uppercase tracking-[0.12em] text-off-white">
                              Dest.
                            </span>
                          )}
                          {row.media_type === "video" && (
                            <span className="absolute bottom-2 left-2 font-sans text-[8px] uppercase tracking-[0.12em] text-off-white drop-shadow">
                              Video
                            </span>
                          )}
                        </div>
                        <div className="space-y-2.5 p-3 sm:p-3.5">
                          <p className="truncate font-serif text-[15px] text-charcoal sm:text-base">
                            {row.title || "Sin título"}
                          </p>
                          <div className="flex flex-wrap gap-x-3 gap-y-1">
                            <button
                              type="button"
                              onClick={() => void toggleFeatured(row)}
                              className="min-h-8 font-sans text-[9px] uppercase tracking-[0.12em] text-charcoal/55 hover:text-charcoal"
                            >
                              {row.is_featured ? "Quitar" : "Destacar"}
                            </button>
                            <button
                              type="button"
                              onClick={() => void renameMedia(row)}
                              className="min-h-8 font-sans text-[9px] uppercase tracking-[0.12em] text-charcoal/55 hover:text-charcoal"
                            >
                              Nombre
                            </button>
                            <button
                              type="button"
                              onClick={() => void deleteMedia(row)}
                              className="min-h-8 font-sans text-[9px] uppercase tracking-[0.12em] text-charcoal/55 hover:text-charcoal"
                            >
                              Borrar
                            </button>
                          </div>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </div>
          </section>
        )}

        {tab === "escritos" && supabase && (
          <AdminWritingsTab
            supabase={supabase}
            posts={posts}
            busy={busy}
            setBusy={setBusy}
            onError={(m) => (m ? reportError(m) : setError(null))}
            onNotify={notify}
            onReload={loadData}
          />
        )}
      </main>
    </div>
  );
}
