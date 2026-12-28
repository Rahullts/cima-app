"use client";

import * as React from "react";
import {
  X,
  Lock,
  Mail,
  User,
  ArrowRight,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Loader2,
  Info,
} from "lucide-react";
import { getBrowserClient, getSupabaseConfig } from "@/lib/supabase/client";
import { CimaBrandLogo } from "@/components/cima/cima-visuals";

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  defaultMode?: "signin" | "signup" | "reset";
  onSuccess?: () => void;
}

export function AuthModal({
  isOpen,
  onClose,
  defaultMode = "signin",
  onSuccess,
}: AuthModalProps) {
  const dialogRef = React.useRef<HTMLDialogElement>(null);
  const oauthInFlightRef = React.useRef(false);
  const [mode, setMode] = React.useState<"signin" | "signup" | "reset">(defaultMode);
  const [email, setEmail] = React.useState("");
  const [password, setPassword] = React.useState("");
  const [fullName, setFullName] = React.useState("");
  const [showPassword, setShowPassword] = React.useState(false);
  const [loading, setLoading] = React.useState(false);

  const config = React.useMemo(() => getSupabaseConfig(), [isOpen]);
  const isConfigured = config.isConfigured;

  const [emailError, setEmailError] = React.useState<string | null>(null);
  const [passwordError, setPasswordError] = React.useState<string | null>(null);
  const [fullNameError, setFullNameError] = React.useState<string | null>(null);
  const [formErrorMsg, setFormErrorMsg] = React.useState<string | null>(null);
  const [successMsg, setSuccessMsg] = React.useState<string | null>(null);

  React.useEffect(() => {
    oauthInFlightRef.current = false;
    setLoading(false);
    setMode(defaultMode);
    setEmailError(null);
    setPasswordError(null);
    setFullNameError(null);
    setFormErrorMsg(null);
    setSuccessMsg(null);
    setShowPassword(false);
  }, [defaultMode, isOpen]);

  // Sync native <dialog> top-layer state + light-dismiss fallback for browsers without closedby
  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        try {
          dialog.showModal();
        } catch {}
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  React.useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    const handleClose = () => {
      if (isOpen) onClose();
    };
    const handleCancel = (e: Event) => {
      e.preventDefault();
      onClose();
    };

    let pressedOutside = false;
    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };
    const handlePointerDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const handlePointerUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        onClose();
      }
      pressedOutside = false;
    };

    dialog.addEventListener("close", handleClose);
    dialog.addEventListener("cancel", handleCancel);
    if (!("closedBy" in HTMLDialogElement.prototype)) {
      dialog.addEventListener("pointerdown", handlePointerDown);
      dialog.addEventListener("pointerup", handlePointerUp);
    }

    return () => {
      dialog.removeEventListener("close", handleClose);
      dialog.removeEventListener("cancel", handleCancel);
      dialog.removeEventListener("pointerdown", handlePointerDown);
      dialog.removeEventListener("pointerup", handlePointerUp);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const validateEmail = (value: string) => {
    const trimmed = value.trim();
    if (!trimmed) return "Email address is required.";
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(trimmed)) {
      return "Please enter a valid email address (e.g. name@domain.com).";
    }
    return null;
  };

  const validatePassword = (value: string) => {
    if (!value) return "Password is required.";
    if (value.length < 6) return "Password must be at least 6 characters.";
    return null;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormErrorMsg(null);
    setSuccessMsg(null);

    let hasValidationError = false;

    if (mode === "signup") {
      if (!fullName.trim()) {
        setFullNameError("Please enter your name or cinephile handle.");
        hasValidationError = true;
      } else {
        setFullNameError(null);
      }
    }

    const emailErr = validateEmail(email);
    if (emailErr) {
      setEmailError(emailErr);
      hasValidationError = true;
    } else {
      setEmailError(null);
    }

    if (mode !== "reset") {
      const passErr = validatePassword(password);
      if (passErr) {
        setPasswordError(passErr);
        hasValidationError = true;
      } else {
        setPasswordError(null);
      }
    }

    if (hasValidationError) return;

    const supabase = getBrowserClient();
    if (!supabase || !isConfigured) {
      setFormErrorMsg(
        "Cloud database is not connected yet. Add your Supabase URL and Anon Key in environment settings to enable cloud sync."
      );
      return;
    }

    setLoading(true);

    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });

        if (error) {
          if (
            error.message?.includes("email_not_confirmed") ||
            (error as any).code === "email_not_confirmed"
          ) {
            setFormErrorMsg(
              "Email confirmation is pending. Confirm your email inbox or disable email confirmation in Supabase Authentication Settings."
            );
          } else {
            setFormErrorMsg(error.message);
          }
        } else {
          setSuccessMsg("Signed in successfully. Loading your personal library...");
          setTimeout(() => {
            onSuccess?.();
            onClose();
          }, 600);
        }
      } else if (mode === "signup") {
        const { error, data } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            data: {
              full_name: fullName.trim(),
            },
          },
        });

        if (error) {
          setFormErrorMsg(error.message);
        } else if (data.session) {
          setSuccessMsg("Account created successfully!");
          setTimeout(() => {
            onSuccess?.();
            onClose();
          }, 600);
        } else {
          setSuccessMsg("Registration received. Check your email inbox to confirm your account.");
        }
      } else if (mode === "reset") {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/auth/reset-password`,
        });

        if (error) {
          setFormErrorMsg(error.message);
        } else {
          setSuccessMsg("Password recovery instructions have been sent to your email.");
        }
      }
    } catch (err: any) {
      setFormErrorMsg(err?.message || "An unexpected authentication error occurred.");
    } finally {
      setLoading(false);
    }
  };

function formatOAuthError(provider: "google" | "github", rawMessage?: string | null): string {
  const label = provider === "google" ? "Google" : "GitHub";
  const msg = String(rawMessage || "").trim();
  const lower = msg.toLowerCase();
  if (lower.includes("provider is not enabled") || lower.includes("unsupported provider")) {
    return `${label} sign-in isn't enabled yet in Supabase (Authentication → Providers → ${label}). Use Email below or enable ${label} first.`;
  }
  if (lower.includes("redirect") && lower.includes("url")) {
    return `${label} redirect URL mismatch. Ensure ${typeof window !== "undefined" ? `${window.location.origin}/auth/callback` : "/auth/callback"} is listed in Supabase Redirect URLs.`;
  }
  if (lower.includes("access_denied") || lower.includes("cancelled")) {
    return `${label} sign-in was cancelled. You can try again anytime.`;
  }
  return msg || `Failed to initiate ${label} authentication.`;
}

  const handleOAuthSignIn = async (provider: "google" | "github") => {
    if (oauthInFlightRef.current || loading) return;

    setFormErrorMsg(null);
    setSuccessMsg(null);

    const supabase = getBrowserClient();
    if (!supabase || !isConfigured) {
      setFormErrorMsg(
        "Social authentication requires an active Supabase connection. Please check your environment configuration."
      );
      return;
    }

    oauthInFlightRef.current = true;
    setLoading(true);
    try {
      // Preflight Supabase's public /auth/v1/settings so disabled OAuth providers show
      // a clear in-modal message instead of redirecting the user to a raw HTTP 400 JSON page.
      if (config.url && config.anonKey) {
        try {
          const settingsRes = await fetch(`${config.url.replace(/\/+$/, "")}/auth/v1/settings`, {
            headers: { apikey: config.anonKey },
            cache: "no-store",
          });
          if (settingsRes.ok) {
            const settings = await settingsRes.json().catch(() => null);
            if (settings?.external && settings.external[provider] === false) {
              setFormErrorMsg(formatOAuthError(provider, "Unsupported provider: provider is not enabled"));
              oauthInFlightRef.current = false;
              setLoading(false);
              return;
            }
          }
        } catch {
          // Proceed normally to signInWithOAuth if preflight cannot be read
        }
      }

      // Derive callback strictly from the active browser origin so production stays on Render
      // and local development stays on its localhost port. Preserve /share-target context when
      // signing in during an incoming Share-to-Watchlist flow.
      const nextPath =
        window.location.pathname === "/share-target"
          ? `${window.location.pathname}${window.location.search}`
          : "/dashboard";
      const redirectUrl = `${window.location.origin}/auth/callback?next=${encodeURIComponent(
        nextPath
      )}`;

      const { data, error } = await supabase.auth.signInWithOAuth({
        provider,
        options: {
          redirectTo: redirectUrl,
        },
      });

      if (error) {
        setFormErrorMsg(formatOAuthError(provider, error.message));
        oauthInFlightRef.current = false;
        setLoading(false);
        return;
      }

      if (!data?.url) {
        setFormErrorMsg(formatOAuthError(provider, `Unable to start ${provider} sign-in. Please try again.`));
        oauthInFlightRef.current = false;
        setLoading(false);
      }
    } catch (err: any) {
      setFormErrorMsg(formatOAuthError(provider, err?.message));
      oauthInFlightRef.current = false;
      setLoading(false);
    }
  };

  return (
    <dialog
      ref={dialogRef}
      aria-labelledby="auth-modal-title"
      {...({ closedby: "any" } as any)}
      data-testid="auth-modal"
      className="cima-body m-auto w-[calc(100%-2rem)] max-w-[356px] max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-[24px] bg-[#0D0D11] text-[#F5F5F7] p-0 ring-1 ring-white/[0.08] shadow-[0_28px_80px_rgba(0,0,0,0.82)] backdrop:bg-black/75 backdrop:backdrop-blur-md border-0"
    >
      <div className="relative p-6 sm:p-[26px] overflow-hidden">
        {/* Subtle ambient champagne cinema glow */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-20 left-1/2 -translate-x-1/2 w-56 h-36 rounded-full bg-[#E0A958]/[0.09] blur-3xl"
        />

        {/* Compact top row: CIMA brand + close button */}
        <div className="relative z-10 flex items-center justify-between mb-5">
          <CimaBrandLogo size="sm" />
          <button
            type="button"
            onClick={onClose}
            aria-label="Close sign in dialog"
            className="w-8 h-8 rounded-full bg-white/[0.06] hover:bg-white/[0.12] text-[#A1A1AA] hover:text-[#F5F5F7] grid place-items-center transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Minimal heading */}
        <div className="relative z-10 space-y-1 mb-5">
          <h1
            id="auth-modal-title"
            className="cima-display text-[20px] font-semibold tracking-[-0.02em] text-[#F5F5F7] leading-tight"
          >
            {mode === "signin"
              ? "Sign in"
              : mode === "signup"
              ? "Create account"
              : "Reset password"}
          </h1>
          <p className="text-[12.5px] text-[#8E8E98] leading-snug">
            {mode === "signin"
              ? "Sync your watchlist, diary & shelves."
              : mode === "signup"
              ? "Keep your films synced across devices."
              : "We'll email you a recovery link."}
          </p>
        </div>

        <div className="relative z-10 space-y-3.5">
          {!isConfigured && (
            <div className="p-2.5 rounded-xl bg-white/[0.05] text-[#D4D4D8] text-[11.5px] flex items-start gap-2">
              <Info className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#E0A958]" />
              <span className="leading-snug">
                Cloud auth is not configured in this environment.
              </span>
            </div>
          )}

          {formErrorMsg && (
            <div
              role="alert"
              className="p-2.5 rounded-xl bg-rose-500/[0.12] ring-1 ring-rose-500/20 text-rose-200 text-[11.5px] flex items-start gap-2"
            >
              <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-rose-400" />
              <span className="leading-snug">{formErrorMsg}</span>
            </div>
          )}

          {successMsg && (
            <div
              role="status"
              className="p-2.5 rounded-xl bg-[#E0A958]/[0.12] ring-1 ring-[#E0A958]/25 text-[#F6DFBA] text-[11.5px] flex items-start gap-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5 shrink-0 mt-0.5 text-[#E0A958]" />
              <span className="leading-snug">{successMsg}</span>
            </div>
          )}

          {mode !== "reset" && (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleOAuthSignIn("google")}
                  className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] ring-1 ring-white/[0.08] text-[#F5F5F7] text-[13px] font-medium flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.66-5.17 3.66-9.17z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.1-6.72-4.93H1.25v3.15C3.26 21.36 7.36 24 12 24z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.28 14.27c-.25-.72-.38-1.49-.38-2.27s.13-1.55.38-2.27V6.58H1.25C.45 8.18 0 9.99 0 12s.45 3.82 1.25 5.42l4.03-3.15z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.36 0 3.26 2.64 1.25 6.58l4.03 3.15c.95-2.83 3.6-4.98 6.72-4.98z"
                    />
                  </svg>
                  <span>Google</span>
                </button>

                <button
                  type="button"
                  disabled={loading}
                  onClick={() => handleOAuthSignIn("github")}
                  className="h-10 px-3 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] ring-1 ring-white/[0.08] text-[#F5F5F7] text-[13px] font-medium flex items-center justify-center gap-2 transition active:scale-[0.98] disabled:opacity-50 cursor-pointer"
                >
                  <svg className="w-4 h-4 fill-current shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fillRule="evenodd"
                      clipRule="evenodd"
                      d="M12 2C6.477 2 2 6.484 2 12.017c0 4.425 2.865 8.18 6.839 9.504.5.092.682-.217.682-.483 0-.237-.008-.868-.013-1.703-2.782.605-3.369-1.343-3.369-1.343-.454-1.158-1.11-1.466-1.11-1.466-.908-.62.069-.608.069-.608 1.003.07 1.53 1.032 1.53 1.032.892 1.53 2.341 1.088 2.91.832.092-.647.35-1.088.636-1.338-2.22-.253-4.555-1.113-4.555-4.951 0-1.093.39-1.988 1.029-2.688-.103-.253-.446-1.272.098-2.65 0 0 .84-.27 2.75 1.026A9.564 9.564 0 0112 6.844c.85.004 1.705.115 2.504.337 1.909-1.296 2.747-1.027 2.747-1.027.546 1.379.202 2.398.1 2.651.64.7 1.028 1.595 1.028 2.688 0 3.848-2.339 4.695-4.566 4.943.359.309.678.92.678 1.855 0 1.338-.012 2.419-.012 2.747 0 .268.18.58.688.482A10.019 10.019 0 0022 12.017C22 6.484 17.522 2 12 2z"
                    />
                  </svg>
                  <span>GitHub</span>
                </button>
              </div>

              <div className="flex items-center gap-3">
                <span className="h-px flex-1 bg-white/[0.08]" />
                <span className="text-[11px] uppercase tracking-[0.12em] text-[#71717A]">
                  or
                </span>
                <span className="h-px flex-1 bg-white/[0.08]" />
              </div>
            </div>
          )}

          <form noValidate onSubmit={handleSubmit} className="space-y-3">
            {mode === "signup" && (
              <div className="space-y-1">
                <label htmlFor="auth-fullname" className="text-[11.5px] font-medium text-[#A1A1AA] block">
                  Name
                </label>
                <div className="relative">
                  <User className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
                  <input
                    id="auth-fullname"
                    name="fullname"
                    type="text"
                    autoComplete="name"
                    enterKeyHint="next"
                    required
                    value={fullName}
                    disabled={loading}
                    onChange={(e) => {
                      setFullName(e.target.value);
                      if (fullNameError) setFullNameError(null);
                    }}
                    placeholder="Your name"
                    className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.04] focus:bg-white/[0.07] ring-1 ring-white/[0.07] focus:ring-white/[0.22] text-[13px] text-[#F5F5F7] placeholder:text-[#5C5C66] outline-none transition disabled:opacity-50"
                  />
                </div>
                {fullNameError && (
                  <p role="alert" className="text-[11px] text-rose-400 flex items-center gap-1 pt-0.5">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{fullNameError}</span>
                  </p>
                )}
              </div>
            )}

            <div className="space-y-1">
              <label htmlFor="auth-email" className="text-[11.5px] font-medium text-[#A1A1AA] block">
                Email
              </label>
              <div className="relative">
                <Mail className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
                <input
                  id="auth-email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  spellCheck={false}
                  enterKeyHint={mode === "reset" ? "done" : "next"}
                  required
                  autoFocus={mode === "reset"}
                  value={email}
                  disabled={loading}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (emailError) setEmailError(null);
                  }}
                  placeholder="you@example.com"
                  className="w-full h-10 pl-9 pr-3 rounded-xl bg-white/[0.04] focus:bg-white/[0.07] ring-1 ring-white/[0.07] focus:ring-white/[0.22] text-[13px] text-[#F5F5F7] placeholder:text-[#5C5C66] outline-none transition disabled:opacity-50"
                />
              </div>
              {emailError && (
                <p role="alert" className="text-[11px] text-rose-400 flex items-center gap-1 pt-0.5">
                  <AlertCircle className="w-3 h-3 shrink-0" />
                  <span>{emailError}</span>
                </p>
              )}
            </div>

            {mode !== "reset" && (
              <div className="space-y-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="auth-password" className="text-[11.5px] font-medium text-[#A1A1AA]">
                    Password
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("reset");
                        setFormErrorMsg(null);
                        setEmailError(null);
                        setPasswordError(null);
                      }}
                      className="text-[11px] text-[#E0A958] hover:text-[#F6DFBA] font-medium transition cursor-pointer"
                    >
                      Forgot?
                    </button>
                  )}
                </div>
                <div className="relative">
                  <Lock className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#71717A]" />
                  <input
                    id="auth-password"
                    name={mode === "signup" ? "new-password" : "password"}
                    type={showPassword ? "text" : "password"}
                    autoComplete={mode === "signup" ? "new-password" : "current-password"}
                    enterKeyHint="done"
                    required
                    value={password}
                    disabled={loading}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (passwordError) setPasswordError(null);
                    }}
                    placeholder={mode === "signup" ? "Min 6 characters" : "Password"}
                    className="w-full h-10 pl-9 pr-9 rounded-xl bg-white/[0.04] focus:bg-white/[0.07] ring-1 ring-white/[0.07] focus:ring-white/[0.22] text-[13px] text-[#F5F5F7] placeholder:text-[#5C5C66] outline-none transition disabled:opacity-50"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? "Hide password" : "Show password"}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#71717A] hover:text-[#F5F5F7] transition p-1 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                  </button>
                </div>
                {passwordError && (
                  <p role="alert" className="text-[11px] text-rose-400 flex items-center gap-1 pt-0.5">
                    <AlertCircle className="w-3 h-3 shrink-0" />
                    <span>{passwordError}</span>
                  </p>
                )}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full h-10 mt-1 rounded-xl bg-[#F5F5F7] hover:bg-white text-[#08080A] font-semibold text-[13px] inline-flex items-center justify-center gap-1.5 transition disabled:opacity-50 active:scale-[0.98] cursor-pointer"
            >
              {loading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#08080A]" />
                  <span>
                    {mode === "signin"
                      ? "Signing in…"
                      : mode === "signup"
                      ? "Creating…"
                      : "Sending…"}
                  </span>
                </>
              ) : (
                <>
                  <span>
                    {mode === "signin"
                      ? "Sign in"
                      : mode === "signup"
                      ? "Create account"
                      : "Send reset link"}
                  </span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </>
              )}
            </button>
          </form>

          <div className="pt-1 text-center text-[12px] text-[#8E8E98]">
            {mode === "signin" ? (
              <p>
                New here?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setFormErrorMsg(null);
                    setEmailError(null);
                    setPasswordError(null);
                    setFullNameError(null);
                  }}
                  className="text-[#F5F5F7] hover:text-[#E0A958] font-medium transition cursor-pointer"
                >
                  Create account
                </button>
              </p>
            ) : (
              <p>
                Have an account?{" "}
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setFormErrorMsg(null);
                    setEmailError(null);
                    setPasswordError(null);
                    setFullNameError(null);
                  }}
                  className="text-[#F5F5F7] hover:text-[#E0A958] font-medium transition cursor-pointer"
                >
                  Sign in
                </button>
              </p>
            )}
          </div>
        </div>
      </div>
    </dialog>
  );
}
