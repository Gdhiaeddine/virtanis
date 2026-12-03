"use client";

import { FormEvent, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";

interface AuthContentProps {
  locale?: Locale;
}

export default function AuthContent({ locale = "en" }: AuthContentProps) {
  const t = getTranslations(locale).auth;
  const isFr = locale === "fr";
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath =
    searchParams.get("next") || (isFr ? "/fr/dashboard" : "/dashboard");

  const [mode, setMode] = useState<"login" | "register">("login");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");

  const submitAuth = async (payload: Record<string, string>, endpoint: string) => {
    setSubmitting(true);
    setErrorMsg("");
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        throw new Error(data.error || "Authentication failed.");
      }
      router.push(nextPath);
      router.refresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (mode === "login") {
      void submitAuth({ email, password }, "/api/auth/login");
    } else {
      void submitAuth(
        { fullName, email, phone, password },
        "/api/auth/register"
      );
    }
  };

  const handleDemoLogin = () => {
    void submitAuth(
      { email: "demo@virtanis.com", password: "Virtanis2026!" },
      "/api/auth/login"
    );
  };

  const handleDemoAdminLogin = async () => {
    setErrorMsg("");
    setSubmitting(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: "admin@virtanis.net",
          password: "VirtanisAdmin2026!",
        }),
      });
      const json = (await res.json()) as { error?: string; redirectTo?: string };
      if (!res.ok) {
        setErrorMsg(json.error ?? "Authentication failed. Please try again.");
        return;
      }
      router.push(json.redirectTo ?? "/admin/dashboard");
      router.refresh();
    } catch {
      setErrorMsg("Authentication failed. Please try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white pt-36 pb-24 px-4">
      <div className="max-w-[480px] mx-auto rounded-3xl border border-white/12 bg-[#0a0a0a] p-7 sm:p-9">
        <div className="text-center">
          <span className="inline-block text-xs font-semibold uppercase tracking-[0.14em] text-[#ef4444]">
            {t.eyebrow}
          </span>
          <h1 className="mt-3 text-3xl font-bold tracking-tight text-white">
            {mode === "login" ? t.loginTitle : t.registerTitle}
          </h1>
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
            className={`py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              mode === "login"
                ? "bg-[#dc2626] text-white"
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
            className={`py-2 rounded-full text-xs font-bold transition-colors cursor-pointer ${
              mode === "register"
                ? "bg-[#dc2626] text-white"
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
                  htmlFor="auth-name"
                  className="block text-xs font-semibold text-zinc-300 mb-1.5"
                >
                  {t.fullNameLabel}
                </label>
                <input
                  id="auth-name"
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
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
                  className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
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
              className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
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
              className="w-full h-11 px-3.5 rounded-xl border border-white/14 bg-[#111111] text-sm text-white outline-none focus:border-[#dc2626]"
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
    </div>
  );
}
