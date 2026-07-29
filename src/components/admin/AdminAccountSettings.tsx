import { useEffect, useRef, useState, type FormEvent } from "react";
import type { SupabaseClient, User } from "@supabase/supabase-js";
import type { AccountRecoveryRow, Database } from "../../lib/database.types";
import {
  CHALLENGE_OPTIONS,
  type ChallengeType,
  hashAnswer,
  newSalt,
  normalizeAnswer,
  validateAnswerInput,
} from "../../lib/recovery-crypto";
import {
  AdminCard,
  AdminField,
  adminBtnGhost,
  adminBtnPrimary,
  adminInputClass,
} from "./AdminChrome";

interface AdminAccountSettingsProps {
  supabase: SupabaseClient<Database>;
  user: User;
  busy: boolean;
  setBusy: (value: boolean) => void;
  onError: (message: string | null) => void;
  onNotify: (message: string) => void;
}

export default function AdminAccountSettings({
  supabase,
  user,
  busy,
  setBusy,
  onError,
  onNotify,
}: AdminAccountSettingsProps) {
  const [email, setEmail] = useState(user.email ?? "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  const [recovery, setRecovery] = useState<AccountRecoveryRow | null>(null);
  const [challengeType, setChallengeType] = useState<ChallengeType>("riddle");
  const [prompt, setPrompt] = useState("");
  const [answer, setAnswer] = useState("");
  const [enabled, setEnabled] = useState(false);
  const [mediaPaths, setMediaPaths] = useState<string[]>([]);
  const [mediaPreviews, setMediaPreviews] = useState<{ path: string; url: string }[]>([]);
  const [pickIndex, setPickIndex] = useState(0);
  const [loadingRecovery, setLoadingRecovery] = useState(true);
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setEmail(user.email ?? "");
  }, [user.email]);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      setLoadingRecovery(true);
      const { data, error } = await supabase
        .from("account_recovery")
        .select("*")
        .eq("user_id", user.id)
        .maybeSingle();

      if (cancelled) return;
      if (error) {
        if (!/does not exist|relation/i.test(error.message)) onError(error.message);
        setLoadingRecovery(false);
        return;
      }
      if (data) {
        setRecovery(data);
        setChallengeType(data.challenge_type);
        setPrompt(data.prompt ?? "");
        setEnabled(data.enabled);
        setMediaPaths(data.media_paths ?? []);
      }
      setLoadingRecovery(false);
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [supabase, user.id, onError]);

  useEffect(() => {
    let revoked: string[] = [];
    let cancelled = false;

    const run = async () => {
      if (mediaPaths.length === 0) {
        setMediaPreviews([]);
        return;
      }
      const next: { path: string; url: string }[] = [];
      for (const path of mediaPaths) {
        const { data } = await supabase.storage.from("vault").createSignedUrl(path, 3600);
        if (data?.signedUrl) next.push({ path, url: data.signedUrl });
      }
      if (!cancelled) setMediaPreviews(next);
    };

    void run();
    return () => {
      cancelled = true;
      revoked.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [mediaPaths, supabase]);

  const reauth = async (password: string) => {
    const mail = user.email;
    if (!mail) throw new Error("No hay email en la sesión.");
    const { error } = await supabase.auth.signInWithPassword({ email: mail, password });
    if (error) throw new Error("La contraseña actual no es correcta.");
  };

  const changeEmail = async (event: FormEvent) => {
    event.preventDefault();
    if (!currentPassword) {
      onError("Confirma con tu contraseña actual.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await reauth(currentPassword);
      const next = email.trim();
      if (!next || next === user.email) throw new Error("Escribe un email nuevo.");
      const { error } = await supabase.auth.updateUser({ email: next });
      if (error) throw error;
      onNotify("Revisa el correo nuevo (y a veces el actual) para confirmar el cambio.");
      setCurrentPassword("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo cambiar el email");
    } finally {
      setBusy(false);
    }
  };

  const changePassword = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      onError("La nueva contraseña debe tener al menos 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      onError("Las contraseñas no coinciden.");
      return;
    }
    setBusy(true);
    onError(null);
    try {
      await reauth(currentPassword);
      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw error;
      onNotify("Contraseña actualizada.");
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo cambiar la contraseña");
    } finally {
      setBusy(false);
    }
  };

  const uploadRecoveryMedia = async (file: File | null) => {
    if (!file) return;

    const isImage = file.type.startsWith("image/");
    const isAudio = file.type.startsWith("audio/");

    if (challengeType === "audio") {
      if (!isAudio) {
        onError("Elige un archivo de audio (mp3, m4a, wav…).");
        return;
      }
      if (file.size > 8 * 1024 * 1024) {
        onError("El clip debe pesar menos de 8 MB. Usa un fragmento corto.");
        return;
      }
    } else if (challengeType === "photo" || challengeType === "photo_pick") {
      if (!isImage) {
        onError("Elige una imagen.");
        return;
      }
    } else {
      return;
    }

    const max =
      challengeType === "photo" || challengeType === "audio"
        ? 1
        : challengeType === "photo_pick"
          ? 4
          : 0;
    if (mediaPaths.length >= max) {
      onError(
        challengeType === "audio"
          ? "Solo un clip. Elimina el actual para cambiarlo."
          : challengeType === "photo"
            ? "Solo una foto-pista. Elimina la actual para cambiarla."
            : "Máximo 4 fotos en el puzzle.",
      );
      return;
    }

    setBusy(true);
    onError(null);
    try {
      const ext = file.name.split(".").pop()?.toLowerCase() || (isAudio ? "mp3" : "jpg");
      const path = `${user.id}/recovery/${crypto.randomUUID()}.${ext}`;
      const { error } = await supabase.storage.from("vault").upload(path, file, {
        contentType: file.type,
        upsert: false,
      });
      if (error) throw error;
      setMediaPaths((prev) => [...prev, path]);
      onNotify(isAudio ? "Clip añadido al acertijo" : "Foto añadida al acertijo");
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo subir el archivo");
    } finally {
      setBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const removeMedia = async (path: string) => {
    setBusy(true);
    try {
      await supabase.storage.from("vault").remove([path]);
      setMediaPaths((prev) => prev.filter((p) => p !== path));
      if (pickIndex >= mediaPaths.length - 1) setPickIndex(0);
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo eliminar");
    } finally {
      setBusy(false);
    }
  };

  const saveRecovery = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    onError(null);

    try {
      if (enabled) {
        if (!prompt.trim()) throw new Error("Escribe la pregunta o pista visible.");
        const answerErr = validateAnswerInput(
          challengeType,
          challengeType === "photo_pick" ? mediaPaths[pickIndex] ?? "" : answer,
        );
        if (answerErr && challengeType !== "photo_pick") throw new Error(answerErr);

        if (challengeType === "photo" && mediaPaths.length < 1) {
          throw new Error("Sube la foto-pista.");
        }
        if (challengeType === "audio" && mediaPaths.length < 1) {
          throw new Error("Sube el clip de audio.");
        }
        if (challengeType === "photo_pick") {
          if (mediaPaths.length < 2) throw new Error("Sube al menos 2 fotos (mejor 3–4).");
          if (!mediaPaths[pickIndex]) throw new Error("Marca cuál es la foto correcta.");
        }

        const salt = newSalt();
        const rawAnswer =
          challengeType === "photo_pick" ? mediaPaths[pickIndex] : answer;
        const normalized = normalizeAnswer(challengeType, rawAnswer);
        const answer_hash = await hashAnswer(salt, normalized);

        const payload = {
          user_id: user.id,
          enabled: true,
          challenge_type: challengeType,
          prompt: prompt.trim(),
          answer_hash,
          salt,
          media_paths:
            challengeType === "photo" ||
            challengeType === "photo_pick" ||
            challengeType === "audio"
              ? mediaPaths
              : [],
          fail_count: 0,
          locked_until: null,
          updated_at: new Date().toISOString(),
        };

        const { error } = await supabase.from("account_recovery").upsert(payload, {
          onConflict: "user_id",
        });
        if (error) throw error;
        setRecovery(payload as AccountRecoveryRow);
        setAnswer("");
        onNotify("Acertijo de recuperación guardado y activo.");
      } else {
        const payload = {
          user_id: user.id,
          enabled: false,
          challenge_type: challengeType,
          prompt: prompt.trim() || recovery?.prompt || "",
          answer_hash: recovery?.answer_hash ?? null,
          salt: recovery?.salt ?? null,
          media_paths: mediaPaths,
          updated_at: new Date().toISOString(),
        };
        const { error } = await supabase.from("account_recovery").upsert(payload, {
          onConflict: "user_id",
        });
        if (error) throw error;
        onNotify("Recuperación desactivada.");
      }
    } catch (err) {
      onError(err instanceof Error ? err.message : "No se pudo guardar el acertijo");
    } finally {
      setBusy(false);
    }
  };

  const meta = CHALLENGE_OPTIONS.find((o) => o.type === challengeType);

  return (
    <div className="space-y-6 sm:space-y-10">
      <AdminCard>
        <h3 className="font-serif text-lg tracking-tight text-charcoal sm:text-2xl">Correo</h3>
        <p className="mt-1.5 hidden max-w-xl font-sans text-sm leading-relaxed text-charcoal/55 sm:mt-2 sm:block">
          Supabase puede pedirte confirmar el cambio en el correo nuevo (y a veces en el actual).
        </p>
        <form onSubmit={changeEmail} className="mt-6 max-w-lg space-y-5">
          <AdminField label="Email">
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className={adminInputClass}
              autoComplete="email"
            />
          </AdminField>
          <AdminField label="Contraseña actual" hint="Necesaria para confirmar que eres tú.">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={adminInputClass}
              autoComplete="current-password"
            />
          </AdminField>
          <button type="submit" disabled={busy} className={adminBtnPrimary}>
            Actualizar correo
          </button>
        </form>
      </AdminCard>

      <AdminCard>
        <h3 className="font-serif text-lg tracking-tight text-charcoal sm:text-2xl">Contraseña</h3>
        <p className="mt-1.5 hidden max-w-xl font-sans text-sm leading-relaxed text-charcoal/55 sm:mt-2 sm:block">
          Mínimo 8 caracteres. Si la olvidas, usa el acertijo del login (no el email).
        </p>
        <form onSubmit={changePassword} className="mt-6 max-w-lg space-y-5">
          <AdminField label="Contraseña actual">
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className={adminInputClass}
              autoComplete="current-password"
              required
            />
          </AdminField>
          <AdminField label="Nueva contraseña">
            <input
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className={adminInputClass}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </AdminField>
          <AdminField label="Repetir nueva">
            <input
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className={adminInputClass}
              autoComplete="new-password"
              required
              minLength={8}
            />
          </AdminField>
          <button type="submit" disabled={busy} className={adminBtnPrimary}>
            Cambiar contraseña
          </button>
        </form>
      </AdminCard>

      <AdminCard>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h3 className="font-serif text-lg tracking-tight text-charcoal sm:text-2xl">
              Recuperación por acertijo
            </h3>
            <p className="mt-1.5 hidden max-w-xl font-sans text-sm leading-relaxed text-charcoal/55 sm:mt-2 sm:block">
              Sustituye el “olvidé mi contraseña” por un reto personal. La respuesta se guarda
              hasheada; nunca en texto claro.
            </p>
          </div>
          <label className="inline-flex min-h-11 cursor-pointer items-center gap-3 font-sans text-sm text-charcoal/70">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-charcoal"
            />
            Activo
          </label>
        </div>

        {loadingRecovery ? (
          <p className="mt-6 font-sans text-sm text-charcoal/45">Cargando…</p>
        ) : (
          <form onSubmit={saveRecovery} className="mt-8 space-y-6">
            <div>
              <p className="mb-2.5 font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/45">
                Tipo de reto
              </p>
              {/* Móvil: chips compactos. Desktop: tarjetas con hint. */}
              <div className="flex gap-1.5 overflow-x-auto pb-1 [-ms-overflow-style:none] [scrollbar-width:none] sm:hidden [&::-webkit-scrollbar]:hidden">
                {CHALLENGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => {
                      setChallengeType(opt.type);
                      if (opt.type === "photo" || opt.type === "audio") {
                        setMediaPaths((p) => p.slice(0, 1));
                      }
                    }}
                    className={`shrink-0 border px-3 py-2 font-sans text-[10px] uppercase tracking-[0.1em] transition-colors ${
                      challengeType === opt.type
                        ? "border-charcoal bg-charcoal text-off-white"
                        : "border-sand/70 text-charcoal/60"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              {meta && (
                <p className="mt-2 font-sans text-xs leading-relaxed text-charcoal/45 sm:hidden">
                  {meta.hint}
                </p>
              )}
              <div className="hidden gap-2 sm:grid sm:grid-cols-2">
                {CHALLENGE_OPTIONS.map((opt) => (
                  <button
                    key={opt.type}
                    type="button"
                    onClick={() => {
                      setChallengeType(opt.type);
                      if (opt.type === "photo" || opt.type === "audio") {
                        setMediaPaths((p) => p.slice(0, 1));
                      }
                    }}
                    className={`border px-4 py-3.5 text-left transition-colors ${
                      challengeType === opt.type
                        ? "border-charcoal bg-charcoal text-off-white"
                        : "border-sand/70 text-charcoal hover:border-charcoal/35"
                    }`}
                  >
                    <span className="block font-sans text-[11px] uppercase tracking-[0.12em]">
                      {opt.label}
                    </span>
                    <span
                      className={`mt-1.5 block font-sans text-xs leading-relaxed ${
                        challengeType === opt.type ? "text-off-white/70" : "text-charcoal/45"
                      }`}
                    >
                      {opt.hint}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <AdminField label="Pregunta o pista (se ve en el login)">
              <input
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className={adminInputClass}
                placeholder={
                  challengeType === "lyric"
                    ? "Ej. Primera línea de nuestra canción…"
                    : challengeType === "audio"
                      ? "Ej. ¿Cómo se llama esta canción? / ¿Quién canta?"
                      : challengeType === "pin"
                        ? "Ej. PIN de la caja de negativos"
                        : challengeType === "photo_pick"
                          ? "Ej. ¿Cuál es la foto del viaje?"
                          : "Ej. ¿Cómo se llamaba tu primera cámara?"
                }
              />
            </AdminField>

            {(challengeType === "riddle" ||
              challengeType === "lyric" ||
              challengeType === "pin" ||
              challengeType === "photo" ||
              challengeType === "audio") && (
              <AdminField
                label={
                  challengeType === "pin"
                    ? "PIN (4–8 dígitos)"
                    : challengeType === "lyric"
                      ? "Letra / frase secreta"
                      : challengeType === "audio"
                        ? "Respuesta (título, artista, palabra…)"
                        : "Respuesta secreta"
                }
                hint="Al guardar se hashea. Si ya hay un acertijo, vuelve a escribir la respuesta para renovarlo."
              >
                <input
                  type={challengeType === "pin" ? "password" : "text"}
                  inputMode={challengeType === "pin" ? "numeric" : "text"}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  className={adminInputClass}
                  autoComplete="off"
                  placeholder={recovery?.answer_hash ? "•••••••• (escribir de nuevo)" : ""}
                />
              </AdminField>
            )}

            {(challengeType === "photo" ||
              challengeType === "photo_pick" ||
              challengeType === "audio") && (
              <div className="space-y-3">
                <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/45">
                  {challengeType === "audio"
                    ? "Clip de audio"
                    : challengeType === "photo"
                      ? "Foto pista"
                      : "Fotos del puzzle"}
                </p>
                <p className="font-sans text-xs leading-relaxed text-charcoal/45">{meta?.hint}</p>
                {challengeType === "audio" && mediaPreviews[0] && (
                  <div className="border border-sand/60 bg-sand/15 px-4 py-4">
                    <audio controls src={mediaPreviews[0].url} className="w-full" preload="metadata" />
                    <button
                      type="button"
                      onClick={() => void removeMedia(mediaPreviews[0].path)}
                      className="mt-3 font-sans text-[10px] uppercase tracking-[0.12em] text-charcoal/50 hover:text-charcoal"
                    >
                      Quitar clip
                    </button>
                  </div>
                )}
                {(challengeType === "photo" || challengeType === "photo_pick") &&
                  mediaPreviews.length > 0 && (
                  <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {mediaPreviews.map((item, index) => (
                      <li key={item.path} className="relative aspect-square overflow-hidden bg-sand/30">
                        <img src={item.url} alt="" className="h-full w-full object-cover" />
                        {challengeType === "photo_pick" && (
                          <button
                            type="button"
                            onClick={() => setPickIndex(index)}
                            className={`absolute inset-x-0 bottom-0 py-1 font-sans text-[9px] uppercase tracking-[0.12em] ${
                              pickIndex === index
                                ? "bg-charcoal text-off-white"
                                : "bg-charcoal/50 text-off-white/90"
                            }`}
                          >
                            {pickIndex === index ? "Correcta" : "Elegir"}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void removeMedia(item.path)}
                          className="absolute right-1 top-1 bg-off-white/90 px-1.5 py-0.5 font-sans text-[9px] uppercase text-charcoal"
                        >
                          ×
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => fileRef.current?.click()}
                  className={`${adminBtnGhost} !min-h-11 !text-[10px]`}
                >
                  {challengeType === "audio" ? "Añadir audio" : "Añadir foto"}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept={challengeType === "audio" ? "audio/*" : "image/*"}
                  className="hidden"
                  onChange={(e) => void uploadRecoveryMedia(e.target.files?.[0] ?? null)}
                />
              </div>
            )}

            <div className="flex flex-col gap-3 border-t border-sand/60 pt-6 sm:flex-row">
              <button type="submit" disabled={busy} className={adminBtnPrimary}>
                {busy ? "Guardando…" : enabled ? "Guardar acertijo" : "Desactivar recuperación"}
              </button>
            </div>

            <p className="font-sans text-[11px] leading-relaxed text-charcoal/40">
              Consejo: elige algo memorable y poco adivinable. Tras 5 fallos en el login se bloquea
              15 minutos. Necesitas <code className="text-charcoal/55">SUPABASE_SERVICE_ROLE_KEY</code>{" "}
              en el servidor para que el reset funcione.
            </p>
          </form>
        )}
      </AdminCard>
    </div>
  );
}
