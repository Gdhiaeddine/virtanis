"use client";

import { FormEvent, useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowRight, CheckCircle2, Eye, EyeOff, Lock, Mail, AlertCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import { api } from "@/lib/api-client";

interface AuthContentProps {
  locale?: Locale;
}

export default function AuthContent({ locale = "en" }: AuthContentProps) {
  const t = getTranslations(locale).auth;
  const isFr = locale === "fr";
  const router = useRouter();
  const searchParams = useSearchParams();
  const explicitNext = searchParams.get("next");
  const resetTokenParam = searchParams.get("resetToken");
  const defaultNext = isFr ? "/fr/dashboard" : "/dashboard";
  const loginPath = isFr ? "/fr/login" : "/login";

  type AuthMode =
    | "login"
    | "twoFactor"
    | "register"
    | "registerSuccess"
    | "forgotPassword"
    | "forgotPasswordSuccess"
    | "resetPassword"
    | "resetPasswordSuccess"
    | "resetPasswordError";

  const [mode, setMode] = useState<AuthMode>(resetTokenParam ? "resetPassword" : "login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [totpCode, setTotpCode] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showResetPassword, setShowResetPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  useEffect(() => {
    if (resetTokenParam) {
      setMode("resetPassword");
      setErrorMsg("");
    }
  }, [resetTokenParam]);

  const backToLogin = () => {
    setMode("login");
    setErrorMsg("");
    setPassword("");
    setConfirmPassword("");
    setTotpCode("");
    if (resetTokenParam) {
      router.replace(loginPath);
    }
  };

  const submitLogin = async (
    email: string,
    password: string,
    redirectOverride?: string,
    code?: string,
  ) => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      const data = await api.login(email, password, code);
      const loginData = data as Record<string, unknown>;
      if (loginData.requiresTwoFactor) {
        setMode("twoFactor");
        setTotpCode("");
        return;
      }
      const redirectTo = redirectOverride ?? (typeof loginData.redirectTo === 'string' ? loginData.redirectTo : defaultNext);
      router.push(explicitNext || redirectTo);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const submitRegister = async (data: { fullName: string; email: string; phone: string; password: string }) => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await api.register(data);
      // Registration successful - show success message, don't redirect
      setMode("registerSuccess");
      setErrorMsg("");
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Registration failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "login") {
      void submitLogin(email, password);
    } else if (mode === "register") {
      void submitRegister({ fullName, email, phone, password });
    }
  };

  const handleForgotPasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    if (!email || !email.includes("@")) {
      setErrorMsg(isFr ? "Veuillez entrer une adresse email valide." : "Please enter a valid email address.");
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/forgot-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setMode("forgotPasswordSuccess");
      } else {
        setErrorMsg(data.message || (isFr ? "Échec de l'envoi du lien." : "Failed to send reset link."));
      }
    } catch {
      setErrorMsg(isFr ? "Une erreur s'est produite. Veuillez réessayer." : "An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleResetPasswordSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setErrorMsg("");
    setSubmitting(true);

    if (password !== confirmPassword) {
      setErrorMsg(isFr ? "Les mots de passe ne correspondent pas." : "Passwords do not match.");
      setSubmitting(false);
      return;
    }

    if (password.length < 8) {
      setErrorMsg(isFr ? "Le mot de passe doit contenir au moins 8 caractères." : "Password must be at least 8 characters.");
      setSubmitting(false);
      return;
    }

    if (!resetTokenParam) {
      setErrorMsg(isFr ? "Jeton de réinitialisation invalide ou manquant." : "Invalid or missing reset token.");
      setSubmitting(false);
      return;
    }

    try {
      const res = await fetch("/api/auth/reset-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ token: resetTokenParam, password }),
      });

      const data = await res.json().catch(() => ({}));

      if (res.ok) {
        setMode("resetPasswordSuccess");
      } else {
        setMode("resetPasswordError");
        setErrorMsg(data.message || (isFr ? "Échec de la réinitialisation." : "Failed to reset password."));
      }
    } catch {
      setMode("resetPasswordError");
      setErrorMsg(isFr ? "Une erreur s'est produite. Veuillez réessayer." : "An error occurred. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = () => {
    void submitLogin("demo@virtanis.com", "Virtanis2026!");
  };

  const handleDemoAdminLogin = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      const data = await api.login("admin@virtanis.net", "VirtanisAdmin2026!");
      const loginData = data as Record<string, unknown>;
      router.push((typeof loginData.redirectTo === 'string' ? loginData.redirectTo : "/admin/dashboard") ?? "/admin/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  const homeHref = isFr ? "/fr" : "/";
  const highlights = isFr
    ? [
        "Hébergement NVMe haute vitesse, PHP 8.3, Node.js & Redis",
        "Facturation en DZD via CIB, Edahabia & BaridiMob",
        "Gestion complète DNS, SSL, e-mails et VPS KVM",
      ]
    : [
        "High-speed NVMe hosting with PHP 8.3, Node.js & Redis",
        "Local DZD billing via CIB, Edahabia & BaridiMob",
        "Centralized DNS, AutoSSL, mailboxes & KVM VPS control",
      ];

  return (
    <div className="min-h-screen bg-[#050505] text-white grid grid-cols-1 lg:grid-cols-2">
      {/* Left Section — Brand Logo & Website Editorial Copy */}
      <aside className="flex flex-col justify-between p-6 sm:p-10 lg:p-14 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#050505]">
        {/* Top Brand + Language Switcher */}
        <div className="flex items-center justify-between gap-4">
          <Link href={homeHref} className="inline-flex items-center gap-2.5">
            <Image
              src="/logo.png"
              alt="Virtanis Logo"
              width={34}
              height={28}
              priority
              className="object-contain"
            />
            <div className="flex items-baseline gap-2">
              <span className="text-lg font-bold tracking-wider text-white">
                VIRTANIS
              </span>
              <span className="text-[10px] font-semibold tracking-[0.18em] text-[#ef4444] uppercase">
                HOSTING
              </span>
            </div>
          </Link>

          <div className="flex items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] p-1 text-xs font-bold">
            <Link
              href="/login"
              className={`px-2.5 py-1 rounded-full transition-colors ${
                !isFr ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              EN
            </Link>
            <Link
              href="/fr/login"
              className={`px-2.5 py-1 rounded-full transition-colors ${
                isFr ? "bg-white text-black" : "text-zinc-300 hover:text-white"
              }`}
            >
              FR
            </Link>
          </div>
        </div>

        {/* Center Editorial Messaging */}
        <div className="py-10 lg:py-0 max-w-lg space-y-6">
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-3.5 py-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-[#ef4444]">
            {t.eyebrow}
          </span>

          <h1 className="text-3xl sm:text-4xl xl:text-5xl font-bold tracking-tight text-white leading-[1.1]">
            {isFr
              ? "Pilotez votre infrastructure web depuis un seul espace."
              : "Control your entire web infrastructure from one place."}
          </h1>

          <p className="text-sm sm:text-base text-zinc-400 leading-relaxed">
            {isFr
              ? "Accédez à vos hébergements NVMe, serveurs VPS KVM, domaines .dz, zones DNS et factures en DZD en toute sécurité."
              : "Access your NVMe web hosting, KVM VPS servers, .dz domains, DNS zones, and DZD billing in one unified portal."}
          </p>

          <ul className="space-y-3 pt-2">
            {highlights.map((item) => (
              <li
                key={item}
                className="flex items-start gap-2.5 text-sm text-zinc-300"
              >
                <CheckCircle2 className="w-4 h-4 text-[#ef4444] shrink-0 mt-0.5" />
                <span>{item}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom Back Link */}
        <div className="flex items-center justify-between gap-4 pt-6 border-t border-white/10 text-xs text-zinc-500">
          <Link
            href={homeHref}
            className="inline-flex items-center gap-1.5 text-zinc-300 hover:text-white transition-colors font-medium"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            {isFr ? "Retour au site" : "Back to website"}
          </Link>
          <span suppressHydrationWarning>
            &copy; {new Date().getFullYear()} Virtanis Hosting
          </span>
        </div>
      </aside>

      {/* Right Section — Login / Registration Component */}
      <main className="flex items-center justify-center p-6 sm:p-10 lg:p-14 bg-[#080808]">
        <div className="w-full max-w-[460px] rounded-2xl border border-white/12 bg-[#0d0d0d] p-7 sm:p-9">
          {mode === "registerSuccess" ? (
            // Registration Success Screen
            <div className="text-center">
              <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <svg className="w-8 h-8 text-[#ef4444]" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                </svg>
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t.registerSuccessTitle}
              </h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {t.registerSuccessSubtitle}
              </p>
              <p className="mt-4 text-sm text-zinc-400 leading-relaxed">
                {t.registerSuccessCheckEmail}
              </p>
              <div className="mt-8 space-y-3">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.registerSuccessBackToLogin}
                </button>
              </div>
            </div>
          ) : mode === "twoFactor" ? (
            // Two-Factor Authentication Challenge inside Login Card
            <>
              <div className="text-center">
                <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Lock className="w-8 h-8 text-[#ef4444]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {isFr ? "Vérification 2FA" : "Two-Factor Verification"}
                </h2>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {isFr
                    ? "Entrez le code à 6 chiffres de votre application d'authentification."
                    : "Enter the 6-digit code from your authenticator app."}
                </p>
              </div>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void submitLogin(email, password, undefined, totpCode);
                }}
                className="mt-6 flex flex-col gap-4"
              >
                <div>
                  <label
                    htmlFor="auth-totp"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {isFr ? "Code d'authentification" : "Authenticator Code"}
                  </label>
                  <input
                    id="auth-totp"
                    type="text"
                    inputMode="numeric"
                    pattern="[0-9]{6}"
                    maxLength={6}
                    required
                    autoFocus
                    value={totpCode}
                    onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                    placeholder="000000"
                    className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white tracking-[0.35em] text-center font-mono outline-none focus:border-[#dc2626]"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#ef4444] font-medium" role="alert">
                    {errorMsg}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={submitting || totpCode.length !== 6}
                  className="mt-2 relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                >
                  <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                    {submitting ? t.submittingBtn : t.loginBtn}
                  </span>
                  <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                    <ArrowRight className="w-5 h-5" />
                  </span>
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-white/10 text-center">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.resetPasswordBackToLogin}
                </button>
              </div>
            </>
          ) : mode === "forgotPassword" ? (
            // Forgot Password — Fill Email inside Login Card
            <>
              <div className="text-center">
                <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Mail className="w-8 h-8 text-[#ef4444]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {t.forgotPasswordTitle}
                </h2>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {t.forgotPasswordSubtitle}
                </p>
              </div>

              <form onSubmit={handleForgotPasswordSubmit} className="mt-6 flex flex-col gap-4">
                <div>
                  <label
                    htmlFor="forgot-email"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {t.emailLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="forgot-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full h-11 px-3.5 pl-11 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                      placeholder="you@example.com"
                    />
                    <Mail className="absolute left-3.5 top-1/2 -translate-y-1/2 w-5 h-5 text-zinc-400" />
                  </div>
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#ef4444] font-medium" role="alert">
                    {errorMsg}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                >
                  <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                    {submitting ? t.submittingBtn : t.forgotPasswordBtn}
                  </span>
                  <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                    <ArrowRight className="w-5 h-5" />
                  </span>
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-white/10 text-center">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.forgotPasswordBackToLogin}
                </button>
              </div>
            </>
          ) : mode === "forgotPasswordSuccess" || mode === "resetPasswordSuccess" ? (
            // Forgot / Reset Password Success Screen
            <div className="text-center">
              <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <CheckCircle2 className="w-8 h-8 text-[#ef4444]" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {mode === "forgotPasswordSuccess" ? t.forgotPasswordSent : t.resetPasswordSuccess}
              </h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {mode === "forgotPasswordSuccess" ? t.forgotPasswordSubtitle : t.resetPasswordSubtitle}
              </p>
              <div className="mt-8 space-y-3">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.resetPasswordBackToLogin}
                </button>
              </div>
            </div>
          ) : mode === "resetPassword" ? (
            // Reset Password — New Password Form inside Login Card (from email link)
            <>
              <div className="text-center">
                <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                  <Lock className="w-8 h-8 text-[#ef4444]" />
                </div>
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {t.resetPasswordTitle}
                </h2>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {t.resetPasswordSubtitle}
                </p>
              </div>

              <form onSubmit={handleResetPasswordSubmit} className="mt-6 flex flex-col gap-4">
                <div>
                  <label
                    htmlFor="reset-password"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {t.resetPasswordNewPasswordLabel}
                  </label>
                  <div className="relative">
                    <input
                      id="reset-password"
                      type={showResetPassword ? "text" : "password"}
                      required
                      minLength={8}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="w-full h-11 px-3.5 pr-12 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                      placeholder="••••••••"
                    />
                    <button
                      type="button"
                      onClick={() => setShowResetPassword(!showResetPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-zinc-400 hover:text-white transition-colors cursor-pointer"
                    >
                      {showResetPassword ? (
                        <EyeOff className="w-5 h-5" />
                      ) : (
                        <Eye className="w-5 h-5" />
                      )}
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="reset-confirm-password"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {t.resetPasswordConfirmPasswordLabel}
                  </label>
                  <input
                    id="reset-confirm-password"
                    type={showResetPassword ? "text" : "password"}
                    required
                    minLength={8}
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                    placeholder="••••••••"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#ef4444] font-medium" role="alert">
                    {errorMsg}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                >
                  <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                    {submitting ? t.submittingBtn : t.resetPasswordBtn}
                  </span>
                  <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                  </span>
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-white/10 text-center">
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.resetPasswordBackToLogin}
                </button>
              </div>
            </>
          ) : mode === "resetPasswordError" ? (
            // Reset Password Error Screen
            <div className="text-center">
              <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
                <AlertCircle className="w-8 h-8 text-[#ef4444]" />
              </div>
              <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                {t.resetPasswordError}
              </h2>
              <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                {errorMsg || t.resetPasswordExpired}
              </p>
              <div className="mt-8 space-y-3">
                <Button
                  type="button"
                  onClick={() => {
                    setMode("forgotPassword");
                    setErrorMsg("");
                  }}
                  className="w-full bg-white text-black hover:bg-zinc-100 cursor-pointer"
                >
                  {isFr ? "Réessayer" : "Try Again"}
                </Button>
                <button
                  type="button"
                  onClick={backToLogin}
                  className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  <svg className="w-4 h-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  {t.resetPasswordBackToLogin}
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="text-center">
                <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-white">
                  {mode === "login" ? t.loginTitle : t.registerTitle}
                </h2>
                <p className="mt-2 text-sm text-zinc-400 leading-relaxed">
                  {t.subtitle}
                </p>
              </div>

              {/* Mode Switcher */}
              <div
                className="mt-6 grid grid-cols-2 gap-1.5 rounded-full border border-white/14 bg-[#050505] p-1"
                role="tablist"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "login"}
                  onClick={() => {
                    setMode("login");
                    setErrorMsg("");
                  }}
                  className={`h-9 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "login"
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {t.loginTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === "register"}
                  onClick={() => {
                    setMode("register");
                    setErrorMsg("");
                  }}
                  className={`h-9 rounded-full text-xs font-semibold transition-colors cursor-pointer ${
                    mode === "register"
                      ? "bg-white text-black"
                      : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {t.registerTab}
                </button>
              </div>

              <form onSubmit={handleSubmit} className="mt-6 flex flex-col gap-4">
                {mode === "register" && (
                  <>
                    <div>
                      <label
                        htmlFor="auth-fullname"
                        className="block text-xs font-semibold text-zinc-300 mb-1.5"
                      >
                        {t.fullNameLabel}
                      </label>
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="auth-phone"
                        className="block text-xs font-semibold text-zinc-300 mb-1.5"
                      >
                        {t.phoneLabel}
                      </label>
                      <input
                        id="auth-phone"
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+213 ..."
                        className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                      />
                    </div>
                  </>
                )}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {t.emailLabel}
                  </label>
                  <input
                    id="auth-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                  />
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="block text-xs font-semibold text-zinc-300 mb-1.5"
                  >
                    {t.passwordLabel}
                  </label>
                  <input
                    id="auth-password"
                    type="password"
                    required
                    minLength={8}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#141414] text-sm text-white outline-none focus:border-[#dc2626]"
                  />
                </div>

                {errorMsg && (
                  <p className="text-xs text-[#ef4444] font-medium" role="alert">
                    {errorMsg}
                  </p>
                )}

                <Button
                  type="submit"
                  disabled={submitting}
                  className="mt-2 relative text-sm font-semibold rounded-full h-11 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100"
                >
                  <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                    {submitting
                      ? t.submittingBtn
                      : mode === "login"
                        ? t.loginBtn
                        : t.registerBtn}
                  </span>
                  <span className="absolute right-1 w-9 h-9 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-40px)] group-hover:rotate-45">
                    <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                      <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 5l7 7-7 7M5 5l7 7-7 7" />
                    </svg>
                  </span>
                </Button>
              </form>

              <div className="mt-6 pt-5 border-t border-white/10 text-center space-y-2.5">
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDemoLogin}
                  className="w-full h-10 rounded-full border border-white/20 bg-transparent text-xs font-semibold text-zinc-200 hover:bg-white/10 hover:text-white transition-colors cursor-pointer"
                >
                  {t.demoBtn}
                </button>
                <button
                  type="button"
                  disabled={submitting}
                  onClick={handleDemoAdminLogin}
                  className="w-full h-10 rounded-full border border-[#dc2626]/40 bg-[#dc2626]/10 text-xs font-semibold text-[#ef4444] hover:bg-[#dc2626]/20 transition-colors cursor-pointer"
                >
                  {isFr ? "Accès Démo Administration" : "Try Demo Admin Portal"}
                </button>
                <p className="mt-2 text-[11px] text-zinc-500">{t.demoHint}</p>

                {/* Forgot Password Button */}
                <button
                  type="button"
                  onClick={() => {
                    setMode("forgotPassword");
                    setErrorMsg("");
                  }}
                  className="mt-4 inline-block text-sm text-[#ef4444] hover:text-white transition-colors font-medium cursor-pointer"
                >
                  {isFr ? "Mot de passe oublié ?" : "Forgot Password?"}
                </button>
              </div>
            </>
          )}
        </div>
      </main>
    </div>
  );
}