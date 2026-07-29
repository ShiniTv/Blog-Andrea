import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { Database, PrivateMediaRow, PrivateProfileRow } from "../../lib/database.types";
import {
  AdminCard,
  AdminField,
  AdminPageHeader,
  adminBtnGhost,
  adminBtnPrimary,
  adminInputClass,
} from "./AdminChrome";
import AdminAccountSettings from "./AdminAccountSettings";
import { useAdminDialog } from "./AdminDialog";

const VAULT = "vault";
const SIGNED_TTL = 60 * 60; // 1 hora

interface AdminProfileTabProps {
  supabase: SupabaseClient<Database>;
  user: User;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onNotify: (message: string) => void;
}

type MediaWithUrl = PrivateMediaRow & { signedUrl: string | null };

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${(n / 1024).toFixed(1)} KB`;
  return `${(n / 1024 / 1024).toFixed(1)} MB`;
}

export default function AdminProfileTab({
  supabase,
  user,
  busy,
  setBusy,
  onError,
  onNotify,
}: AdminProfileTabProps) {
  const { confirm } = useAdminDialog();
  const [profile, setProfile] = useState<PrivateProfileRow | null>(null);
  const [items, setItems] = useState<MediaWithUrl[]>([]);
  const [displayName, setDisplayName] = useState("");
  const [bio, setBio] = useState("");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [caption, setCaption] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [viewer, setViewer] = useState<MediaWithUrl | null>(null);
  const [loading, setLoading] = useState(true);
  const [editingProfile, setEditingProfile] = useState(false);
  const [section, setSection] = useState<"vault" | "cuenta">("vault");
  const fileRef = useRef<HTMLInputElement>(null);
  const avatarRef = useRef<HTMLInputElement>(null);

  const signPath = useCallback(
    async (path: string) => {
      const { data, error } = await supabase.storage.from(VAULT).createSignedUrl(path, SIGNED_TTL);
      if (error) return null;
      return data.signedUrl;
    },
    [supabase],
  );

  const loadVault = useCallback(async () => {
    setLoading(true);
    onError(null);

    const [profileRes, mediaRes] = await Promise.all([
      supabase.from("private_profile").select("*").eq("user_id", user.id).maybeSingle(),
      supabase
        .from("private_media")
        .select("*")
        .eq("owner_id", user.id)
        .order("created_at", { ascending: false }),
    ]);

    if (profileRes.error) {
      if (!/does not exist|relation/i.test(profileRes.error.message)) {
        onError(profileRes.error.message);
      }
    } else {
      setProfile(profileRes.data);
      setDisplayName(profileRes.data?.display_name ?? "");
      setBio(profileRes.data?.bio ?? "");
      if (profileRes.data?.avatar_path) {
        setAvatarUrl(await signPath(profileRes.data.avatar_path));
      } else {
        setAvatarUrl(null);
      }
    }

    if (mediaRes.error) {
      if (!/does not exist|relation/i.test(mediaRes.error.message)) {
        onError(mediaRes.error.message);
      }
      setItems([]);
    } else {
      const rows = mediaRes.data ?? [];
      const withUrls: MediaWithUrl[] = await Promise.all(
        rows.map(async (row) => ({
          ...row,
          signedUrl: await signPath(row.storage_path),
        })),
      );
      setItems(withUrls);
    }

    setLoading(false);
  }, [supabase, user.id, signPath, onError]);

  useEffect(() => {
    void loadVault();
  }, [loadVault]);

  useEffect(() => {
    if (!viewer) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewer(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewer]);

  const saveProfile = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    onError(null);
    try {
      const payload = {
        user_id: user.id,
        display_name: displayName.trim() || null,
        bio: bio.trim() || null,
        avatar_path: profile?.avatar_path ?? null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("private_profile").upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      setEditingProfile(false);
      onNotify("Perfil privado actualizado");
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar el perfil");
    } finally {
      setBusy(false);
    }
  };

  const uploadAvatar = async (next: File | null) => {
    if (!next || !next.type.startsWith("image/")) {
      onError("El avatar debe ser una imagen.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      // Limpia avatar anterior si la extensión cambia (evita huérfanos)
      if (profile?.avatar_path) {
        await supabase.storage.from(VAULT).remove([profile.avatar_path]);
      }
      const ext = next.name.split(".").pop()?.toLowerCase() || "jpg";
      const path = `${user.id}/avatar.${ext}`;
      const { error: upErr } = await supabase.storage.from(VAULT).upload(path, next, {
        upsert: true,
        contentType: next.type,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;

      const payload = {
        user_id: user.id,
        display_name: displayName.trim() || profile?.display_name || null,
        bio: bio.trim() || profile?.bio || null,
        avatar_path: path,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("private_profile").upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      onNotify("Foto de perfil actualizada");
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo subir el avatar");
    } finally {
      setBusy(false);
      if (avatarRef.current) avatarRef.current.value = "";
    }
  };

  const removeAvatar = async () => {
    if (!profile?.avatar_path && !avatarUrl) return;
    const ok = await confirm({
      title: "¿Quitar la foto de perfil?",
      description: "Volverás a ver solo la inicial. Puedes subir otra cuando quieras.",
      confirmLabel: "Quitar",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    onError(null);
    try {
      if (profile?.avatar_path) {
        await supabase.storage.from(VAULT).remove([profile.avatar_path]);
      }
      const payload = {
        user_id: user.id,
        display_name: displayName.trim() || profile?.display_name || null,
        bio: bio.trim() || profile?.bio || null,
        avatar_path: null,
        updated_at: new Date().toISOString(),
      };
      const { error } = await supabase.from("private_profile").upsert(payload, { onConflict: "user_id" });
      if (error) throw error;
      setAvatarUrl(null);
      onNotify("Foto de perfil eliminada");
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo quitar la foto");
    } finally {
      setBusy(false);
    }
  };

  const uploadMedia = async (event?: FormEvent) => {
    event?.preventDefault();
    if (!file) {
      onError("Elige una foto o video privado.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      const isVideo = file.type.startsWith("video/");
      const isImage = file.type.startsWith("image/");
      if (!isVideo && !isImage) throw new Error("Solo imágenes o videos.");

      const id = crypto.randomUUID();
      const ext = file.name.split(".").pop()?.toLowerCase() || (isVideo ? "mp4" : "jpg");
      const path = `${user.id}/${isVideo ? "videos" : "images"}/${id}.${ext}`;

      const { error: upErr } = await supabase.storage.from(VAULT).upload(path, file, {
        upsert: false,
        contentType: file.type,
        cacheControl: "3600",
      });
      if (upErr) throw upErr;

      const { error: insertErr } = await supabase.from("private_media").insert({
        owner_id: user.id,
        title: file.name.replace(/\.[^.]+$/, ""),
        caption: caption.trim() || null,
        storage_path: path,
        media_type: isVideo ? "video" : "image",
        mime_type: file.type,
        bytes: file.size,
      });
      if (insertErr) throw insertErr;

      setFile(null);
      setCaption("");
      if (fileRef.current) fileRef.current.value = "";
      onNotify(isVideo ? "Video guardado en tu vault" : "Foto guardada en tu vault");
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo subir al vault privado");
    } finally {
      setBusy(false);
    }
  };

  const deleteMedia = async (row: MediaWithUrl) => {
    const ok = await confirm({
      title: "¿Eliminar del vault?",
      description: "Solo tú lo ves, pero no se podrá recuperar después.",
      confirmLabel: "Eliminar",
      danger: true,
    });
    if (!ok) return;
    setBusy(true);
    onError(null);
    try {
      await supabase.storage.from(VAULT).remove([row.storage_path]);
      const { error } = await supabase.from("private_media").delete().eq("id", row.id);
      if (error) throw error;
      if (viewer?.id === row.id) setViewer(null);
      onNotify("Eliminado del vault");
      await loadVault();
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setBusy(false);
    }
  };

  const name = displayName.trim() || user.email?.split("@")[0] || "Tú";

  return (
    <section className="space-y-6 sm:space-y-10">
      <AdminPageHeader
        eyebrow="Privado"
        title="Mi perfil"
        description={
          section === "vault"
            ? "Vault personal. Solo tú puedes verlo: no aparece en la web pública y las URLs son temporales."
            : "Correo, contraseña y recuperación por acertijo personal — sin depender del email."
        }
      />

      <div
        className="flex gap-0 border-b border-sand/60"
        role="tablist"
        aria-label="Secciones del perfil"
      >
        {(
          [
            ["vault", "Vault"],
            ["cuenta", "Cuenta"],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={section === id}
            onClick={() => setSection(id)}
            className={`-mb-px min-h-10 flex-1 px-3 font-sans text-[10px] uppercase tracking-[0.14em] transition-colors sm:min-h-11 sm:flex-none sm:px-5 sm:text-[11px] ${
              section === id
                ? "border-b-2 border-charcoal text-charcoal"
                : "border-b-2 border-transparent text-charcoal/40 hover:text-charcoal/70"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {section === "cuenta" ? (
        <AdminAccountSettings
          supabase={supabase}
          user={user}
          busy={busy}
          setBusy={setBusy}
          onError={onError}
          onNotify={onNotify}
        />
      ) : (
        <>
      <AdminCard>
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:gap-12">
          <div className="mx-auto flex shrink-0 flex-col items-center gap-3 sm:mx-0 sm:items-start">
            <button
              type="button"
              onClick={() => avatarRef.current?.click()}
              className="relative size-28 overflow-hidden rounded-full border border-sand/80 bg-sand/25 sm:size-32"
              aria-label={avatarUrl ? "Cambiar foto de perfil" : "Añadir foto de perfil"}
              disabled={busy}
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                <span className="flex h-full w-full items-center justify-center font-serif text-3xl text-charcoal/35">
                  {name.slice(0, 1).toUpperCase()}
                </span>
              )}
              <span className="absolute inset-x-0 bottom-0 bg-charcoal/55 py-1.5 text-center font-sans text-[9px] uppercase tracking-[0.12em] text-off-white">
                {avatarUrl ? "Cambiar" : "Añadir"}
              </span>
            </button>
            <input
              ref={avatarRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => void uploadAvatar(e.target.files?.[0] ?? null)}
            />
            {avatarUrl && (
              <div className="flex items-center gap-4">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => avatarRef.current?.click()}
                  className="font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/55 hover:text-charcoal disabled:opacity-40"
                >
                  Editar
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void removeAvatar()}
                  className="font-sans text-[10px] uppercase tracking-[0.14em] text-charcoal/55 hover:text-charcoal disabled:opacity-40"
                >
                  Quitar
                </button>
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1 text-center sm:text-left">
            <div className="flex flex-col items-center gap-4 sm:flex-row sm:items-center sm:justify-between">
              <h3 className="font-serif text-2xl tracking-tight text-charcoal sm:text-3xl">{name}</h3>
              <button
                type="button"
                onClick={() => setEditingProfile((v) => !v)}
                className={`${adminBtnGhost} !min-h-11 !text-[10px]`}
              >
                {editingProfile ? "Cerrar" : "Editar perfil"}
              </button>
            </div>
            <div className="mt-5 flex justify-center gap-10 sm:justify-start">
              <p className="font-sans text-sm text-charcoal">
                <span className="font-medium tabular-nums">{items.length}</span>{" "}
                <span className="text-charcoal/50">piezas</span>
              </p>
              <p className="font-sans text-sm uppercase tracking-[0.12em] text-charcoal/40">Privado</p>
            </div>
            {bio && !editingProfile && (
              <p className="mt-5 max-w-md font-sans text-sm leading-relaxed text-charcoal/65">{bio}</p>
            )}
            <p className="mt-3 font-sans text-[11px] text-charcoal/35">{user.email}</p>
          </div>
        </div>

        {editingProfile && (
          <form
            onSubmit={saveProfile}
            className="mt-8 max-w-lg space-y-5 border-t border-sand/60 pt-8"
          >
            <AdminField label="Nombre">
              <input
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                className={adminInputClass}
                placeholder="Cómo te llamas aquí"
              />
            </AdminField>
            <AdminField label="Bio">
              <textarea
                rows={3}
                value={bio}
                onChange={(e) => setBio(e.target.value)}
                maxLength={300}
                className="w-full resize-y border border-sand/80 bg-transparent p-3.5 font-sans text-sm outline-none focus:border-charcoal"
                placeholder="Solo para ti…"
              />
            </AdminField>
            <button type="submit" disabled={busy} className={adminBtnPrimary}>
              Guardar perfil
            </button>
          </form>
        )}
      </AdminCard>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,380px)_1fr] lg:gap-10">
        <AdminCard>
          <form onSubmit={uploadMedia} className="space-y-5">
            <h3 className="font-serif text-xl tracking-tight text-charcoal">Añadir al vault</h3>
            <div
              onDragEnter={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                const next = e.dataTransfer.files?.[0];
                if (next) setFile(next);
              }}
              onClick={() => fileRef.current?.click()}
              className={`flex min-h-40 cursor-pointer flex-col items-center justify-center gap-2 border border-dashed px-4 py-10 text-center transition-colors ${
                dragging
                  ? "border-charcoal bg-sand/30"
                  : "border-sand/80 bg-sand/10 hover:border-charcoal/35"
              }`}
            >
              <p className="font-sans text-sm text-charcoal/65">
                {file ? file.name : "Arrastra o elige una foto / video"}
              </p>
              {file && <p className="font-sans text-xs text-charcoal/40">{formatBytes(file.size)}</p>}
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/mp4,video/webm,video/quicktime"
                className="hidden"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              />
            </div>
            <AdminField label="Pie (opcional)">
              <input
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                placeholder="Solo tú lo ves"
                className={adminInputClass}
              />
            </AdminField>
            <button type="submit" disabled={busy || !file} className={`${adminBtnPrimary} w-full`}>
              {busy ? "Guardando…" : "Guardar en mi perfil"}
            </button>
          </form>
        </AdminCard>

        <div>
          <div className="mb-5 flex items-baseline justify-between gap-3 border-b border-sand/60 pb-4">
            <h3 className="font-serif text-xl tracking-tight text-charcoal sm:text-2xl">Tu grid</h3>
            <span className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/40">
              {items.length} piezas
            </span>
          </div>
          {loading ? (
            <p className="py-16 text-center font-sans text-sm text-charcoal/45">Cargando vault…</p>
          ) : items.length === 0 ? (
            <div className="border border-dashed border-sand/80 bg-off-white/60 py-20 text-center">
              <p className="font-serif text-lg text-charcoal/50">Aún vacío</p>
              <p className="mt-2 font-sans text-sm text-charcoal/40">
                Sube tu primera foto o video privado.
              </p>
            </div>
          ) : (
            <ul className="grid grid-cols-3 gap-1.5 sm:gap-2">
              {items.map((item) => (
                <li key={item.id} className="relative aspect-square overflow-hidden bg-sand/35">
                  <button
                    type="button"
                    className="block h-full w-full"
                    onClick={() => setViewer(item)}
                    aria-label={item.caption || item.title || "Ver"}
                  >
                    {item.signedUrl ? (
                      item.media_type === "video" ? (
                        <video
                          src={item.signedUrl}
                          className="h-full w-full object-cover"
                          muted
                          playsInline
                          preload="metadata"
                        />
                      ) : (
                        <img
                          src={item.signedUrl}
                          alt=""
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      )
                    ) : (
                      <span className="flex h-full items-center justify-center font-sans text-[10px] text-charcoal/35">
                        —
                      </span>
                    )}
                  </button>
                  {item.media_type === "video" && (
                    <span className="pointer-events-none absolute right-1.5 top-1.5 font-sans text-[9px] uppercase tracking-wider text-off-white drop-shadow">
                      Video
                    </span>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>

      {viewer && (
        <div
          className="fixed inset-0 z-[80] flex flex-col bg-charcoal/95 pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)] text-off-white"
          role="dialog"
          aria-modal="true"
          aria-label="Vista privada"
        >
          <div className="flex items-center justify-between gap-3 px-5 py-5 md:px-10">
            <div className="min-w-0">
              <p className="truncate font-serif text-lg">{viewer.title || "Sin título"}</p>
              {viewer.caption && (
                <p className="mt-1 truncate font-sans text-sm text-off-white/55">{viewer.caption}</p>
              )}
            </div>
            <div className="flex shrink-0 gap-3">
              <button
                type="button"
                onClick={() => void deleteMedia(viewer)}
                className="min-h-11 px-2 font-sans text-[11px] uppercase tracking-[0.12em] text-off-white/55 hover:text-off-white"
              >
                Eliminar
              </button>
              <button
                type="button"
                onClick={() => setViewer(null)}
                className="min-h-11 px-2 font-sans text-[11px] uppercase tracking-[0.12em] text-off-white"
              >
                Cerrar
              </button>
            </div>
          </div>
          <div className="flex min-h-0 flex-1 items-center justify-center px-4 pb-6">
            {viewer.signedUrl &&
              (viewer.media_type === "video" ? (
                <video
                  src={viewer.signedUrl}
                  className="max-h-full max-w-full"
                  controls
                  playsInline
                  autoPlay
                />
              ) : (
                <img
                  src={viewer.signedUrl}
                  alt={viewer.caption || ""}
                  className="max-h-full max-w-full object-contain"
                />
              ))}
          </div>
          <p className="px-4 pb-5 text-center font-sans text-[10px] uppercase tracking-[0.16em] text-off-white/30">
            Solo visible para ti · enlace temporal
          </p>
        </div>
      )}
        </>
      )}
    </section>
  );
}
