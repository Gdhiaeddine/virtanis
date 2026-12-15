"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Loader2, CheckCircle2, AlertCircle, ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../../data/translations";

interface VerifyEmailPageProps {
  searchParams: Promise<{ token?: string; locale?: string }>;
}

export default function VerifyEmailPage({ searchParams }: VerifyEmailPageProps) {
  const t = getTranslations("en").auth;
  const [status, setStatus] = useState<"idle" | "loading" | "success" | "error">("idle");
  const [errorMsg, setErrorMsg] = useState("");
  const [locale, setLocale] = useState<Locale>("en");

  useEffect(() => {
    searchParams.then((params) => {
      const lang = params.locale || "en";
      setLocale(lang === "fr" ? "fr" : "en");
    });
  }, []);

  useEffect(() => {
    let mounted = true;

    searchParams.then(async (params) => {
      const token = params.token;
      if (!token) {
        if (mounted) {
          setStatus("error");
          setErrorMsg("Invalid verification link.");
        }
        return;
      }

      setStatus("loading");

      try {
        const res = await fetch(`/api/auth/verify-email?token=${encodeURIComponent(token)}`, {
          method: "GET",
          headers: { "Content-Type": "application/json" },
        });

        if (!mounted) return;

        if (res.ok) {
          setStatus("success");
        } else {
          const data = await res.json().catch(() => ({}));
          setStatus("error");
          setErrorMsg(data.message || "Invalid or expired verification link.");
        }
      } catch {
        if (mounted) {
          setStatus("error");
          setErrorMsg("Verification failed. Please try again.");
        }
      }
    });

    return () => {
      mounted = false;
    };
  }, []);

  if (status === "loading") {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0d0d0d] p-8 text-center">
          <Loader2 className="w-10 h-10 text-[#ef4444] animate-spin mx-auto mb-4" />
          <h1 className="text-xl font-bold text-white mb-2">Verifying Email...</h1>
          <p className="text-zinc-400">Please wait while we verify your email address.</p>
        </div>
      </div>
    );
  }

  if (status === "success") {
    return (
      <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
        <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0d0d0d] p-8 text-center">
          <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
            <CheckCircle2 className="w-8 h-8 text-[#ef4444]" />
          </div>
          <h1 className="text-2xl font-bold text-white mb-2">{t.verifyEmailSuccess}</h1>
          <p className="text-zinc-400 mb-6">{t.verifyEmailSubtitle}</p>
          <Link href="/login" className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium">
            <ArrowLeft className="w-4 h-4" />
            {t.verifyEmailBackToLogin}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#050505] text-white flex items-center justify-center p-6">
      <div className="w-full max-w-md rounded-2xl border border-white/12 bg-[#0d0d0d] p-8 text-center">
        <div className="w-16 h-16 bg-[#dc2626]/20 rounded-full flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-8 h-8 text-[#ef4444]" />
        </div>
        <h1 className="text-2xl font-bold text-white mb-2">{t.verifyEmailError}</h1>
        <p className="text-zinc-400 mb-6">{errorMsg || t.verifyEmailExpired}</p>
        <div className="space-y-3">
          <Button
            onClick={() => window.location.reload()}
            className="w-full bg-white text-black hover:bg-zinc-100"
          >
            Try Again
          </Button>
          <Link
            href="/login"
            className="inline-flex items-center gap-2 text-[#ef4444] hover:text-white transition-colors font-medium"
          >
            <ArrowLeft className="w-4 h-4" />
            {t.verifyEmailBackToLogin}
          </Link>
        </div>
      </div>
    </div>
  );
}