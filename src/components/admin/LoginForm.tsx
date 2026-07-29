import { useEffect, useState, type FormEvent } from "react";
import { useAuth } from "../../lib/auth";
import type { ChallengeType } from "../../lib/recovery-crypto";

function mapAuthError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login") || m.includes("invalid credentials")) {
    return "Email o contraseña incorrectos.";
  }
  if (m.includes("email")) return "Revisa el formato del email.";
  if (m.includes("network") || m.includes("fetch")) {
    return "No hay conexión. Inténtalo de nuevo.";
  }
  return "No se pudo iniciar sesión. Revisa tus datos.";
}

type Screen = "login" | "challenge" | "reset";

interface ChallengePayload {
  enabled: boolean;
  locked?: boolean;
  lockedUntil?: string;
  type?: ChallengeType;
  prompt?: string;
  media?: { path: string; url: string }[];
  hint?: string;
  message?: string;
  error?: string;
}

export default function LoginForm() {
  const { signIn, loading, user } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [screen, setScreen] = useState<Screen>("login");
  const [challenge, setChallenge] = useState<ChallengePayload | null>(null);
  const [answer, setAnswer] = useState("");
  const [pickedPath, setPickedPath] = useState<string | null>(null);
  const [recoveryToken, setRecoveryToken] = useState<string | null>(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadingChallenge, setLoadingChallenge] = useState(false);

  useEffect(() => {
    if (screen === "login") {
      setAnswer("");
      setPickedPath(null);
      setNewPassword("");
      setConfirmPassword("");
    }
  }, [screen]);

  if (!loading && user) {
    if (typeof window !== "undefined") {
      window.location.replace("/admin/panel");
    }
    return (
      <div className="border border-sand/80 bg-off-white px-5 py-6 text-center shadow-sm">
        <p className="font-sans text-sm text-charcoal/70">Sesión activa. Entrando al panel…</p>
        <a
          href="/admin/panel"
          className="mt-4 inline-block font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal underline underline-offset-4"
        >
          Ir al panel
        </a>
      </div>
    );
  }

  const onSubmit = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const { error: authError } = await signIn(email.trim(), password);
    setSubmitting(false);
    if (authError) {
      setError(mapAuthError(authError.message));
      return;
    }
    window.location.assign("/admin/panel");
  };

  const openRecovery = async () => {
    setError(null);
    setLoadingChallenge(true);
    setScreen("challenge");
    try {
      const res = await fetch("/api/recovery/challenge");
      const data = (await res.json()) as ChallengePayload;
      setChallenge(data);
      if (!data.enabled) {
        setError(data.hint || data.error || "No hay acertijo configurado.");
      } else if (data.locked) {
        setError(data.message || "Bloqueado temporalmente.");
      }
    } catch {
      setError("No se pudo cargar el acertijo.");
      setChallenge(null);
    } finally {
      setLoadingChallenge(false);
    }
  };

  const submitChallenge = async (event: FormEvent) => {
    event.preventDefault();
    setSubmitting(true);
    setError(null);
    const value =
      challenge?.type === "photo_pick" ? pickedPath ?? "" : answer;
    if (!value) {
      setError(
        challenge?.type === "photo_pick"
          ? "Elige la foto correcta."
          : "Escribe la respuesta.",
      );
      setSubmitting(false);
      return;
    }
    try {
      const res = await fetch("/api/recovery/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: value }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        token?: string;
        error?: string;
        remaining?: number;
      };
      if (!data.ok || !data.token) {
        setError(
          data.error ||
            (typeof data.remaining === "number"
              ? `Incorrecto. Quedan ${data.remaining} intentos.`
              : "Incorrecto."),
        );
        return;
      }
      setRecoveryToken(data.token);
      setScreen("reset");
    } catch {
      setError("Error al verificar.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitReset = async (event: FormEvent) => {
    event.preventDefault();
    if (newPassword.length < 8) {
      setError("Mínimo 8 caracteres.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Las contraseñas no coinciden.");
      return;
    }
    if (!recoveryToken) {
      setError("Sesión de recuperación expirada.");
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/recovery/reset", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: recoveryToken, password: newPassword }),
      });
      const data = (await res.json()) as {
        ok?: boolean;
        email?: string;
        error?: string;
      };
      if (!data.ok) {
        setError(data.error || "No se pudo cambiar la contraseña.");
        return;
      }
      const loginEmail = data.email || email;
      if (loginEmail) {
        const { error: authError } = await signIn(loginEmail, newPassword);
        if (!authError) {
          window.location.assign("/admin/panel");
          return;
        }
        setEmail(loginEmail);
      }
      setScreen("login");
      setPassword("");
      setError(null);
      setRecoveryToken(null);
      // soft success via clearing to login — show message
      setError("Contraseña lista. Entra con la nueva.");
    } catch {
      setError("Error al guardar la contraseña.");
    } finally {
      setSubmitting(false);
    }
  };

  const shell =
    "w-full space-y-6 border border-sand/70 bg-off-white px-5 py-7 shadow-[0_16px_40px_-28px_rgba(26,26,26,0.45)] sm:px-7 sm:py-8";

  if (screen === "challenge") {
    return (
      <div className={shell}>
        <div className="flex items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              setScreen("login");
              setError(null);
            }}
            className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/50 hover:text-charcoal"
          >
            ← Login
          </button>
          <p className="font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/40">
            Acertijo
          </p>
        </div>

        {loadingChallenge ? (
          <p className="font-sans text-sm text-charcoal/50">Cargando reto…</p>
        ) : challenge?.enabled && !challenge.locked ? (
          <form onSubmit={submitChallenge} className="space-y-5">
            <p className="font-serif text-2xl leading-snug tracking-tight text-charcoal">
              {challenge.prompt}
            </p>

            {challenge.type === "photo" && challenge.media?.[0] && (
              <img
                src={challenge.media[0].url}
                alt=""
                className="aspect-[4/3] w-full object-cover"
              />
            )}

            {challenge.type === "audio" && challenge.media?.[0] && (
              <div className="border border-sand/60 bg-sand/15 px-4 py-5">
                <p className="mb-3 font-sans text-[10px] uppercase tracking-[0.16em] text-charcoal/40">
                  Escucha
                </p>
                <audio
                  controls
                  src={challenge.media[0].url}
                  className="w-full"
                  preload="metadata"
                  controlsList="nodownload"
                />
              </div>
            )}

            {challenge.type === "photo_pick" && challenge.media && (
              <ul className="grid grid-cols-2 gap-2">
                {challenge.media.map((m) => (
                  <li key={m.path}>
                    <button
                      type="button"
                      onClick={() => setPickedPath(m.path)}
                      className={`block w-full overflow-hidden border-2 transition-colors ${
                        pickedPath === m.path
                          ? "border-charcoal"
                          : "border-transparent opacity-80 hover:opacity-100"
                      }`}
                    >
                      <img src={m.url} alt="" className="aspect-square w-full object-cover" />
                    </button>
                  </li>
                ))}
              </ul>
            )}

            {challenge.type !== "photo_pick" && (
              <div>
                <label className="mb-2 block font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/55">
                  {challenge.type === "pin" ? "PIN" : "Respuesta"}
                </label>
                <input
                  type={challenge.type === "pin" ? "password" : "text"}
                  inputMode={challenge.type === "pin" ? "numeric" : "text"}
                  value={answer}
                  onChange={(e) => setAnswer(e.target.value)}
                  className="w-full border-b border-sand bg-transparent py-3.5 font-sans text-base outline-none focus:border-charcoal"
                  autoComplete="off"
                  autoFocus
                />
              </div>
            )}

            {error && (
              <p className="border border-charcoal/15 bg-sand/30 px-3 py-3 font-sans text-sm text-charcoal" role="alert">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex min-h-12 w-full items-center justify-center bg-charcoal font-sans text-xs uppercase tracking-[0.16em] text-off-white disabled:opacity-40"
            >
              {submitting ? "Comprobando…" : "Continuar"}
            </button>
          </form>
        ) : (
          <div className="space-y-4">
            <p className="font-sans text-sm leading-relaxed text-charcoal/65">
              {error ||
                challenge?.hint ||
                "Cuando puedas entrar, configura el acertijo en Perfil → Cuenta."}
            </p>
            <button
              type="button"
              onClick={() => setScreen("login")}
              className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal underline underline-offset-4"
            >
              Volver al login
            </button>
          </div>
        )}
      </div>
    );
  }

  if (screen === "reset") {
    return (
      <form onSubmit={submitReset} className={shell} noValidate>
        <button
          type="button"
          onClick={() => setScreen("challenge")}
          className="font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/50 hover:text-charcoal"
        >
          ← Acertijo
        </button>
        <div>
          <p className="font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/45">
            Nueva contraseña
          </p>
          <p className="mt-2 font-serif text-2xl tracking-tight text-charcoal">
            Elige una nueva
          </p>
        </div>
        <div>
          <label className="mb-2 block font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/55">
            Contraseña
          </label>
          <input
            type="password"
            value={newPassword}
            onChange={(e) => setNewPassword(e.target.value)}
            className="w-full border-b border-sand bg-transparent py-3.5 outline-none focus:border-charcoal"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        <div>
          <label className="mb-2 block font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/55">
            Repetir
          </label>
          <input
            type="password"
            value={confirmPassword}
            onChange={(e) => setConfirmPassword(e.target.value)}
            className="w-full border-b border-sand bg-transparent py-3.5 outline-none focus:border-charcoal"
            autoComplete="new-password"
            minLength={8}
            required
          />
        </div>
        {error && (
          <p className="border border-charcoal/15 bg-sand/30 px-3 py-3 font-sans text-sm text-charcoal" role="alert">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={submitting}
          className="flex min-h-12 w-full items-center justify-center bg-charcoal font-sans text-xs uppercase tracking-[0.16em] text-off-white disabled:opacity-40"
        >
          {submitting ? "Guardando…" : "Guardar y entrar"}
        </button>
      </form>
    );
  }

  return (
    <form onSubmit={onSubmit} className={shell} noValidate>
      <div>
        <label
          htmlFor="email"
          className="mb-2 block font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/55"
        >
          Email
        </label>
        <input
          id="email"
          type="email"
          autoComplete="email"
          required
          inputMode="email"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="w-full border-b border-sand bg-transparent px-0 py-3.5 font-sans text-base text-charcoal outline-none transition-colors placeholder:text-charcoal/30 focus:border-charcoal"
          placeholder="tu@email.com"
        />
      </div>

      <div>
        <div className="mb-2 flex items-center justify-between gap-3">
          <label
            htmlFor="password"
            className="font-sans text-[11px] uppercase tracking-[0.16em] text-charcoal/55"
          >
            Contraseña
          </label>
          <button
            type="button"
            onClick={() => setShowPassword((v) => !v)}
            className="min-h-9 font-sans text-[11px] uppercase tracking-[0.12em] text-charcoal/50 transition-colors hover:text-charcoal"
          >
            {showPassword ? "Ocultar" : "Mostrar"}
          </button>
        </div>
        <input
          id="password"
          type={showPassword ? "text" : "password"}
          autoComplete="current-password"
          required
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          className="w-full border-b border-sand bg-transparent px-0 py-3.5 font-sans text-base text-charcoal outline-none transition-colors focus:border-charcoal"
        />
      </div>

      {error && (
        <p
          className="border border-charcoal/15 bg-sand/30 px-3 py-3 font-sans text-sm leading-relaxed text-charcoal"
          role="alert"
        >
          {error}
        </p>
      )}

      <button
        type="submit"
        disabled={submitting || loading || !email.trim() || !password}
        className="flex min-h-12 w-full items-center justify-center gap-2 bg-charcoal px-4 py-3.5 font-sans text-xs uppercase tracking-[0.16em] text-off-white transition-opacity hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-35"
      >
        {submitting ? (
          <>
            <span
              className="inline-block size-3.5 animate-spin rounded-full border-2 border-off-white/30 border-t-off-white"
              aria-hidden="true"
            />
            Entrando…
          </>
        ) : (
          "Entrar"
        )}
      </button>

      <button
        type="button"
        onClick={() => void openRecovery()}
        className="w-full text-center font-sans text-[11px] uppercase tracking-[0.14em] text-charcoal/45 transition-colors hover:text-charcoal"
      >
        ¿Olvidaste la contraseña?
      </button>
    </form>
  );
}
