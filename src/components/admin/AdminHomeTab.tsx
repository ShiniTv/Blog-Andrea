import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database, SiteMediaRow } from "../../lib/database.types";
import { optimizeHomeImage } from "../../lib/optimize-home-image";
import {
  ALL_COVER_SLOTS,
  COVER_SLOT_META,
  IMAGE_FOCUS_OPTIONS,
  focusObjectClass,
  type CoverSlot,
  type ImageFocus,
  resolveCover,
} from "../../lib/site-media";
import {
  AdminCard,
  AdminField,
  AdminPageHeader,
  adminBtnGhost,
  adminBtnPrimary,
  adminInputClass,
} from "./AdminChrome";

interface AdminHomeTabProps {
  supabase: SupabaseClient<Database>;
  rows: Record<CoverSlot, SiteMediaRow | null>;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onNotify: (message: string) => void;
  onReload: () => Promise<void>;
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

interface Draft {
  blob: Blob;
  previewUrl: string;
  width: number;
  height: number;
  originalName: string;
  originalBytes: number;
}

export default function AdminHomeTab({
  supabase,
  rows,
  busy,
  setBusy,
  onError,
  onNotify,
  onReload,
}: AdminHomeTabProps) {
  const [activeSlot, setActiveSlot] = useState<CoverSlot>("home_hero");
  const [alt, setAlt] = useState("");
  const [focus, setFocus] = useState<ImageFocus>("center");
  const [draft, setDraft] = useState<Draft | null>(null);
  const [optimizing, setOptimizing] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const meta = COVER_SLOT_META[activeSlot];
  const current = resolveCover(activeSlot, rows[activeSlot]);
  const previewClass = focusObjectClass(focus);
  const displayUrl = draft?.previewUrl || current.url;

  useEffect(() => {
    const row = rows[activeSlot];
    setAlt(row?.alt ?? "");
    setFocus(row?.focus === "top" || row?.focus === "bottom" ? row.focus : "center");
    clearDraft();
    if (inputRef.current) inputRef.current.value = "";
  }, [activeSlot, rows]);

  const clearDraft = () => {
    setDraft((prev) => {
      if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
      return null;
    });
  };

  useEffect(() => () => clearDraft(), []);

  const prepareFile = async (file: File | null) => {
    if (!file) return;
    setOptimizing(true);
    onError(null);
    try {
      const { blob, width, height } = await optimizeHomeImage(file, meta.maxWidth);
      clearDraft();
      const previewUrl = URL.createObjectURL(blob);
      setDraft({
        blob,
        previewUrl,
        width,
        height,
        originalName: file.name,
        originalBytes: file.size,
      });
      onNotify(`Vista previa lista · ${width}×${height} · ${formatBytes(blob.size)}`);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo optimizar la imagen");
      clearDraft();
    } finally {
      setOptimizing(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const publishDraft = async () => {
    if (!draft) {
      onError("Primero elige una imagen para previsualizar.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const objectPath = `home/${activeSlot}-${Date.now()}.webp`;
      const { error: uploadError } = await supabase.storage.from("gallery").upload(objectPath, draft.blob, {
        contentType: "image/webp",
        upsert: true,
        cacheControl: "31536000",
      });
      if (uploadError) throw uploadError;

      const url = supabase.storage.from("gallery").getPublicUrl(objectPath).data.publicUrl;
      const payload = {
        slot: activeSlot,
        title: meta.label,
        alt: alt.trim() || meta.label,
        url,
        width: draft.width,
        height: draft.height,
        bytes: draft.blob.size,
        focus,
        updated_at: new Date().toISOString(),
      };

      if (rows[activeSlot]) {
        const { error } = await supabase.from("site_media").update(payload).eq("slot", activeSlot);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("site_media").insert(payload);
        if (error) throw error;
      }

      clearDraft();
      onNotify(`${meta.label} publicada`);
      await onReload();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo publicar la imagen");
    } finally {
      setBusy(false);
    }
  };

  const saveFocusOnly = async () => {
    const existing = rows[activeSlot];
    if (!existing) {
      onError("Publica primero una imagen; luego podrás guardar solo el encuadre.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const { error } = await supabase
        .from("site_media")
        .update({
          focus,
          alt: alt.trim() || existing.alt,
          updated_at: new Date().toISOString(),
        })
        .eq("slot", activeSlot);
      if (error) throw error;
      onNotify("Encuadre guardado");
      await onReload();
    } catch (err) {
      onError(
        err instanceof Error
          ? err.message
          : "No se pudo guardar. ¿Ejecutaste site-covers.sql / site-media-focus.sql?",
      );
    } finally {
      setBusy(false);
    }
  };

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    if (draft) await publishDraft();
    else await saveFocusOnly();
  };

  const groups = ["Inicio", "Galería", "Escritos"] as const;

  return (
    <section>
      <AdminPageHeader
        eyebrow="Sitio público"
        title="Portadas"
        description="Elige imagen → se optimiza a WebP → previsualiza en móvil y escritorio → publica solo si te convence."
      />

      <div className="grid gap-8 lg:grid-cols-[minmax(0,280px)_1fr] lg:gap-10 xl:gap-12">
        <AdminCard className="space-y-6 lg:sticky lg:top-32 lg:self-start" padded>
          {groups.map((group) => (
            <div key={group} className="space-y-2">
              <p className="font-sans text-[10px] uppercase tracking-[0.18em] text-charcoal/40">{group}</p>
              {ALL_COVER_SLOTS.filter((s) => COVER_SLOT_META[s].group === group).map((slot) => (
                <button
                  key={slot}
                  type="button"
                  onClick={() => setActiveSlot(slot)}
                  className={`w-full border px-4 py-3.5 text-left transition-colors ${
                    activeSlot === slot
                      ? "border-charcoal bg-charcoal text-off-white"
                      : "border-sand/70 bg-off-white text-charcoal hover:border-charcoal/35"
                  }`}
                >
                  <span className="block font-sans text-[11px] uppercase tracking-[0.14em]">
                    {COVER_SLOT_META[slot].label}
                  </span>
                </button>
              ))}
            </div>
          ))}
        </AdminCard>

        <AdminCard>
          <form onSubmit={onSubmit} className="space-y-7">
            <div>
              <h3 className="font-serif text-2xl tracking-tight text-charcoal sm:text-[1.75rem]">
                {meta.label}
              </h3>
              <p className="mt-2 max-w-xl font-sans text-sm leading-relaxed text-charcoal/55">{meta.hint}</p>
            </div>

            {draft && (
              <div className="border border-charcoal/15 bg-sand/25 px-4 py-3.5 font-sans text-sm text-charcoal sm:px-5">
                <strong className="font-medium">Borrador optimizado</strong>
                <span className="text-charcoal/65">
                  {" "}
                  · {draft.originalName} · {formatBytes(draft.originalBytes)} →{" "}
                  {formatBytes(draft.blob.size)} ({draft.width}×{draft.height} WebP)
                </span>
                <p className="mt-1.5 text-xs text-charcoal/50">
                  Aún no está en el sitio. Ajusta el encuadre y publica, o descarta.
                </p>
              </div>
            )}

            <div className="overflow-hidden border border-sand/70 bg-sand/20">
              <div className="grid gap-0 sm:grid-cols-[minmax(0,168px)_1fr]">
                <div className="relative mx-auto aspect-[9/16] w-full max-w-[168px] overflow-hidden bg-[#1A1A1A]/10 sm:mx-0">
                  <img src={displayUrl} alt="" className={`h-full w-full object-cover ${previewClass}`} />
                  <span className="absolute bottom-2 left-2 font-sans text-[9px] uppercase tracking-[0.12em] text-paper drop-shadow">
                    Móvil
                  </span>
                </div>
                <div className="relative hidden aspect-[16/10] overflow-hidden sm:block">
                  <img
                    src={displayUrl}
                    alt={alt || current.alt}
                    className={`h-full w-full object-cover ${previewClass}`}
                  />
                  <span className="absolute bottom-2 left-2 font-sans text-[9px] uppercase tracking-[0.12em] text-paper drop-shadow">
                    Escritorio
                  </span>
                </div>
              </div>
            </div>

            <fieldset>
              <legend className="mb-2.5 font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/50 sm:text-[11px]">
                Encuadre
              </legend>
              <div className="flex flex-wrap gap-2">
                {IMAGE_FOCUS_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setFocus(opt.value)}
                    className={`min-h-11 border px-3.5 font-sans text-[11px] uppercase tracking-[0.12em] ${
                      focus === opt.value
                        ? "border-charcoal bg-charcoal text-off-white"
                        : "border-sand/80 text-charcoal/55 hover:border-charcoal/35"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </fieldset>

            <AdminField label="Texto alternativo">
              <input
                value={alt}
                onChange={(e) => setAlt(e.target.value)}
                className={adminInputClass}
              />
            </AdminField>

            <AdminField label={draft ? "Cambiar imagen (reoptimiza)" : "Elegir imagen"}>
              <input
                ref={inputRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                disabled={optimizing || busy}
                onChange={(e) => void prepareFile(e.target.files?.[0] ?? null)}
                className="block w-full font-sans text-sm file:mr-3 file:border-0 file:bg-charcoal file:px-4 file:py-2.5 file:font-sans file:text-[10px] file:uppercase file:tracking-[0.14em] file:text-off-white"
              />
              {optimizing && (
                <p className="mt-2 font-sans text-xs text-charcoal/50">Optimizando a WebP…</p>
              )}
            </AdminField>

            <div className="flex flex-col gap-3 border-t border-sand/60 pt-6 sm:flex-row sm:flex-wrap">
              <button
                type="submit"
                disabled={busy || optimizing || (!draft && !rows[activeSlot])}
                className={adminBtnPrimary}
              >
                {busy
                  ? "Guardando…"
                  : draft
                    ? "Publicar esta versión"
                    : "Guardar encuadre"}
              </button>
              {draft && (
                <button type="button" disabled={busy} onClick={() => clearDraft()} className={adminBtnGhost}>
                  Descartar borrador
                </button>
              )}
              <a
                href={meta.previewPath}
                className="inline-flex min-h-12 items-center font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/50 underline underline-offset-4 hover:text-charcoal"
              >
                Ver en el sitio
              </a>
            </div>
          </form>
        </AdminCard>
      </div>
    </section>
  );
}
