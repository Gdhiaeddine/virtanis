"use client";

import { FormEvent, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowLeft, ArrowUpRight, CheckCircle2 } from "lucide-react";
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
  const defaultNext = isFr ? "/fr/dashboard" : "/dashboard";

  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const submitLogin = async (email: string, password: string, redirectOverride?: string) => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      const data = await api.login(email, password);
      const loginData = data as Record<string, unknown>;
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
      const regData = res as Record<string, unknown>;
      router.push(explicitNext || (typeof regData.redirectTo === 'string' ? regData.redirectTo : defaultNext));
      router.refresh();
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
    } else {
      void submitRegister({ fullName, email, phone, password });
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
                <ArrowUpRight size={18} />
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
          </div>
        </div>
      </main>
    </div>
  );
}
