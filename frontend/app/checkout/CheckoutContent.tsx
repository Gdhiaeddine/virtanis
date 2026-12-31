"use client";

import { FormEvent, useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { ArrowUpRight, CheckCircle2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { getTranslations, Locale } from "../data/translations";
import {
  HOSTING_PLANS as DEFAULT_HOSTING_PLANS,
  VPS_PLANS as DEFAULT_VPS_PLANS,
  formatPriceDzd,
} from "../data/hosting-plans";
import { useHostingCatalog } from "@/lib/use-hosting-catalog";
import styles from "./CheckoutContent.module.css";
import { api, type DomainCheckResponse, type CheckoutSubmitResponse } from "@/lib/api-client";

interface CheckoutContentProps {
  locale?: Locale;
}

type PaymentMethod = "chargily" | "baridimob" | "international";
type DomainOption = "new" | "existing" | "subdomain";

interface CheckoutDomainItem {
  domain: string;
  tld: string;
  priceDzd: number;
  status: "available" | "taken" | "unknown";
}

export default function CheckoutContent({ locale = "en" }: CheckoutContentProps) {
  const t = getTranslations(locale).checkout;
  const plansT = getTranslations(locale).hostingPlans;
  const { plans: webPlans, vpsPlans, notice } = useHostingCatalog();
  const isFr = locale === "fr";
  const homeHref = isFr ? "/fr" : "/";
  const searchParams = useSearchParams();

  const initialPlanParam = searchParams.get("plan") ?? "";
  const initialServiceParam = searchParams.get("service") ?? "";
  const initialDomainParam = searchParams.get("domain") ?? "";
  const returnStatus = searchParams.get("status");
  const returnOrder = searchParams.get("order");

  const initialIsVps =
    DEFAULT_VPS_PLANS.some((v) => v.id === initialPlanParam) ||
    initialServiceParam === "vps-hosting";

  const [userCategory, setCategory] = useState<"web" | "vps">(
    initialIsVps ? "vps" : "web"
  );
  const [userSelectedPlanId, setSelectedPlanId] = useState<string>(() => {
    if (DEFAULT_HOSTING_PLANS.some((p) => p.id === initialPlanParam)) {
      return initialPlanParam;
    }
    if (DEFAULT_VPS_PLANS.some((v) => v.id === initialPlanParam)) {
      return initialPlanParam;
    }
    return initialIsVps ? "v-vps-2" : "v-business";
  });
  const [planSelectionTouched, setPlanSelectionTouched] = useState(false);

  const initialPlanIsWeb =
    Boolean(initialPlanParam) && webPlans.some((p) => p.id === initialPlanParam);
  const initialPlanIsVps =
    Boolean(initialPlanParam) && vpsPlans.some((v) => v.id === initialPlanParam);
  const category: "web" | "vps" =
    !planSelectionTouched && (initialPlanIsWeb || initialPlanIsVps)
      ? initialPlanIsWeb
        ? "web"
        : "vps"
      : userCategory;
  const selectedPlanId =
    !planSelectionTouched && (initialPlanIsWeb || initialPlanIsVps)
      ? initialPlanParam
      : userSelectedPlanId;

  const [domainOption, setDomainOption] = useState<DomainOption>("new");
  const [domainName, setDomainName] = useState(initialDomainParam);
  const [domainQueryType, setDomainQueryType] = useState<"name" | "domain">("domain");
  const [domainStatus, setDomainStatus] = useState<CheckoutDomainItem | null>(null);
  const [domainSuggestions, setDomainSuggestions] = useState<CheckoutDomainItem[]>([]);
  const [checkingDomain, setCheckingDomain] = useState(
    Boolean(initialDomainParam)
  );

  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [company, setCompany] = useState("");
  const [notes, setNotes] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>("chargily");
  const [receiptRef, setReceiptRef] = useState("");
  const [billingPeriod, setBillingPeriod] = useState<"year" | "month">(
    initialIsVps ? "month" : "year"
  );
  const effectiveBillingPeriod: "year" | "month" =
    category === "web" ? "year" : billingPeriod;
  const [couponCode, setCouponCode] = useState("");
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [agreeTerms, setAgreeTerms] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [orderResult, setOrderResult] = useState<{
    orderId: string;
    planName?: string;
    amountDzd?: number;
    couponCode?: string;
    couponDiscountDzd?: number;
    invoiceNumber?: string;
  } | null>(
    null
  );
  const [verifyingPayment, setVerifyingPayment] = useState(false);
  const [paymentVerified, setPaymentVerified] = useState(false);

  const activePlan = useMemo(() => {
    if (category === "web") {
      return (
        webPlans.find((p) => p.id === selectedPlanId) ??
        webPlans.find((p) => p.id === "v-business") ??
        webPlans[0] ??
        DEFAULT_HOSTING_PLANS[0]
      );
    }
    return (
      vpsPlans.find((v) => v.id === selectedPlanId) ??
      vpsPlans.find((v) => v.id === "v-vps-2") ??
      vpsPlans[0] ??
      DEFAULT_VPS_PLANS[1]
    );
  }, [category, selectedPlanId, webPlans, vpsPlans]);

  const handleCategorySwitch = (nextCat: "web" | "vps") => {
    setPlanSelectionTouched(true);
    setCategory(nextCat);
    setBillingPeriod(nextCat === "web" ? "year" : "month");
    setSelectedPlanId(
      nextCat === "web"
        ? (webPlans.find((p) => p.id === "v-business")?.id ??
            webPlans[0]?.id ??
            "v-business")
        : (vpsPlans.find((v) => v.id === "v-vps-2")?.id ??
            vpsPlans[0]?.id ??
            "v-vps-2")
    );
  };

  const handlePlanSelect = (planId: string) => {
    setPlanSelectionTouched(true);
    setSelectedPlanId(planId);
    const targetPlan = (category === "web" ? webPlans : vpsPlans).find(
      (p) => p.id === planId
    );
    if (targetPlan?.billingPeriod) {
      setBillingPeriod(targetPlan.billingPeriod);
    }
  };

  const checkDomainAvailability = useCallback(async (raw: string) => {
    const trimmed = raw.trim().toLowerCase();
    if (!trimmed) return;
    setCheckingDomain(true);
    setErrorMsg("");
    try {
      const data = await api.checkDomain(trimmed);
      // The typed response matches the structure we need
      const typed = data as {
        queryType?: "name" | "domain";
        primary?: CheckoutDomainItem;
        alternatives?: CheckoutDomainItem[];
        results?: CheckoutDomainItem[];
        error?: string;
      };
      if (typed.primary) {
        setDomainQueryType(typed.queryType ?? "domain");
        if (typed.queryType === "name") {
          setDomainStatus(null);
          setDomainSuggestions(
            (typed.results ?? []).filter((item) => item.status === "available")
          );
        } else {
          setDomainStatus(typed.primary);
          setDomainSuggestions(
            (typed.alternatives ?? []).filter(
              (item) => item.status === "available"
            )
          );
        }
      } else if (typed.error) {
        setDomainStatus(null);
        setDomainSuggestions([]);
        setErrorMsg(typed.error);
      }
    } catch {
      setErrorMsg("Unable to check domain right now.");
    } finally {
      setCheckingDomain(false);
    }
  }, []);

  useEffect(() => {
    const trimmed = initialDomainParam.trim().toLowerCase();
    if (!trimmed) return;
    let cancelled = false;

    api.checkDomain(trimmed)
      .then((data) => {
        if (cancelled) return;
        const typed = data as {
          queryType?: "name" | "domain";
          primary?: CheckoutDomainItem;
          alternatives?: CheckoutDomainItem[];
          results?: CheckoutDomainItem[];
          error?: string;
        };
        if (typed.primary) {
          setDomainQueryType(typed.queryType ?? "domain");
          if (typed.queryType === "name") {
            setDomainStatus(null);
            setDomainSuggestions(
              (typed.results ?? []).filter((item) => item.status === "available")
            );
          } else {
            setDomainStatus(typed.primary);
            setDomainSuggestions(
              (typed.alternatives ?? []).filter(
                (item) => item.status === "available"
              )
            );
          }
        } else if (typed.error) {
          setDomainStatus(null);
          setDomainSuggestions([]);
          setErrorMsg(typed.error);
        }
      })
      .catch(() => {
        if (!cancelled) setErrorMsg("Unable to check domain right now.");
      })
      .finally(() => {
        if (!cancelled) setCheckingDomain(false);
      });

    return () => {
      cancelled = true;
    };
  }, [initialDomainParam]);

  const handleDomainCheck = () => {
    void checkDomainAvailability(domainName);
  };

  const isNewDomainBlocked =
    domainOption === "new" &&
    (!domainStatus || domainStatus.status !== "available");

  const domainFeeDzd =
    domainOption === "new" && domainStatus?.status === "available"
      ? domainStatus.priceDzd
      : 0;

  const subtotalDzd = activePlan.priceDzd + domainFeeDzd;
  const totalDueDzd = Math.max(0, subtotalDzd - couponDiscount);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (isNewDomainBlocked) {
      setErrorMsg(t.domainBlockedBtn);
      return;
    }
    setSubmitting(true);
    setErrorMsg("");

    try {
      if (!agreeTerms) {
        setErrorMsg(t.termsRequiredMsg);
        return;
      }
      const data = await api.checkout({
        planId: activePlan.id,
        locale,
        fullName,
        email,
        phone,
        company,
        domainOption,
        domainName,
        paymentMethod,
        receiptRef,
        notes,
        billingPeriod: effectiveBillingPeriod,
        ...(couponCode ? { couponCode } : {}),
      });

      const typed = data as Record<string, unknown>;

      const mode = typeof typed.mode === 'string' ? typed.mode : undefined;
      const checkoutUrl = typeof typed.checkoutUrl === 'string' ? typed.checkoutUrl : undefined;
      if (mode === "chargily" && checkoutUrl) {
        window.location.href = checkoutUrl;
        return;
      }

      const orderId = typeof typed.orderId === 'string' ? typed.orderId : undefined;
      const planName = typeof typed.planName === 'string' ? typed.planName : undefined;
      const amountDzd = typeof typed.amountDzd === 'number' ? typed.amountDzd : undefined;
      const couponDiscountDzd = typeof typed.couponDiscountDzd === 'number' ? typed.couponDiscountDzd : undefined;
      const invoiceNumber = typeof typed.invoiceNumber === 'string' ? typed.invoiceNumber : undefined;
      if (orderId) {
        setOrderResult({
          orderId,
          planName,
          amountDzd,
          couponCode: couponCode || undefined,
          couponDiscountDzd,
          invoiceNumber,
        });
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Could not process your order."
      );
    } finally {
      setSubmitting(false);
    }
  };

  // When returning from the Chargily redirect, verify payment with the backend
  // before showing success. The frontend redirect alone is never treated as
  // proof of payment.
  useEffect(() => {
    if (!returnOrder || paymentVerified || verifyingPayment) return;

    let cancelled = false;
    setVerifyingPayment(true);

    const verify = async () => {
      try {
        const res = await fetch(
          `${window.location.origin}/api/checkout/status/${returnOrder}`,
          { method: 'GET', credentials: 'include' },
        );
        if (cancelled) return;
        if (res.ok) {
          const data = await res.json();
          if (data.paid) {
            setPaymentVerified(true);
            setOrderResult({
              orderId: data.orderId,
              amountDzd: data.amountDzd,
            });
          }
        }
      } catch {
        // Ignore network errors; will retry on next tick
      } finally {
        if (!cancelled) setVerifyingPayment(false);
      }
    };

    verify();
    const timer = setInterval(verify, 3000);
    return () => {
      cancelled = true;
      clearInterval(timer);
    };
  }, [returnOrder, paymentVerified, verifyingPayment]);

  if (paymentVerified && orderResult) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.successCard}>
            <CheckCircle2
              size={44}
              className="text-[#ef4444] mx-auto mb-4"
              aria-hidden="true"
            />
            <h1 className="text-3xl font-bold text-white">{t.successTitle}</h1>
            <p className="text-zinc-400 mt-3 leading-relaxed">
              {t.successSubtitle}
            </p>
            <div className="mt-6 rounded-xl bg-[#121212] border border-white/10 p-4">
              <div className="text-xs uppercase tracking-wider text-zinc-400">
                {t.orderRefLabel}
              </div>
              <div className="text-xl font-bold text-[#ef4444] mt-1">
                {orderResult.orderId}
              </div>
              {orderResult.invoiceNumber && (
                <>
                  <div className="text-xs uppercase tracking-wider text-zinc-400 mt-2">
                    {t.invoiceNumberLabel}
                  </div>
                  <div className="text-lg font-bold text-[#ef4444] mt-1">
                    {orderResult.invoiceNumber}
                  </div>
                </>
              )}
              {orderResult.couponCode && (
                <>
                  <div className="text-xs uppercase tracking-wider text-zinc-400 mt-2">
                    {t.couponAppliedMsg}
                  </div>
                  <div className="text-lg font-bold text-[#4ade80] mt-1">
                    {orderResult.couponCode}
                    {orderResult.couponDiscountDzd !== undefined && (
                      <>
                        {" -"}
                        <span className="text-white">
                          {formatPriceDzd(orderResult.couponDiscountDzd)} DA
                        </span>
                      </>
                    )}
                  </div>
                </>
              )}
              <div className="text-xs uppercase tracking-wider text-zinc-400 mt-2">
                {t.orderAmountLabel}
              </div>
              <div className="text-xl font-bold text-[#ef4444] mt-1">
                {formatPriceDzd(orderResult.amountDzd ?? totalDueDzd)} DA
              </div>
            </div>
            <div className="mt-7 flex justify-center">
              <Button
                asChild
                className="h-11 px-7 rounded-full bg-white text-black hover:bg-zinc-200 font-bold"
              >
                <Link href={homeHref}>{t.backHomeBtn}</Link>
              </Button>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (verifyingPayment && returnOrder) {
    return (
      <div className={styles.page}>
        <div className={styles.container}>
          <div className={styles.successCard}>
            <div className="flex flex-col items-center justify-center text-center py-20">
              <div className="w-12 h-12 rounded-full border-4 border-[#ef4444]/30 border-t-[#ef4444] animate-spin mb-4"></div>
              <h2 className="text-xl font-bold text-white">{t.verifyingPaymentTitle}</h2>
              <p className="text-zinc-400 mt-3">{t.verifyingPaymentSubtitle}</p>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className={styles.page}>
      <div className={styles.container}>
        <div className={styles.header}>
          <span className={styles.eyebrow}>{t.eyebrow}</span>
          <h1 className={styles.title}>{t.title}</h1>
          <p className={styles.subtitle}>{t.subtitle}</p>
        </div>

        <form onSubmit={handleSubmit} className={styles.layout}>
          {/* Left Column: Configuration */}
          <div>
            {/* 1. Category & Package Selection */}
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>{t.planLabel}</h2>

              <div className={styles.tabRow} role="tablist">
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === "web"}
                  onClick={() => handleCategorySwitch("web")}
                  className={`${styles.tabBtn} ${
                    category === "web" ? styles.tabBtnActive : ""
                  }`}
                >
                  {t.webTab}
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={category === "vps"}
                  onClick={() => handleCategorySwitch("vps")}
                  className={`${styles.tabBtn} ${
                    category === "vps" ? styles.tabBtnActive : ""
                  }`}
                >
                  {t.vpsTab}
                </button>
              </div>

              <div className={styles.planGrid}>
                {(category === "web" ? webPlans : vpsPlans).map(
                  (item) => {
                    const isActive = item.id === activePlan.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handlePlanSelect(item.id)}
                        className={`${styles.planOption} ${
                          isActive ? styles.planOptionActive : ""
                        }`}
                      >
                        <div className="flex w-full items-center justify-between gap-2">
                          <span className="font-bold text-white text-sm">
                            {item.name}
                          </span>
                          <span className="text-xs font-bold text-[#ef4444]">
                            {formatPriceDzd(item.priceDzd)}{" "}
                            {category === "web"
                              ? plansT.perYear
                              : plansT.perMonth}
                          </span>
                        </div>
                        <span className="text-xs text-zinc-400 mt-1">
                          {item.audience[locale]}
                        </span>
                      </button>
                    );
                  }
                )}
              </div>
              {notice[locale] && (
                <p className="mt-3 text-[11px] leading-relaxed text-zinc-400" role="note">
                  {notice[locale]}
                </p>
              )}
            </div>

            {/* Billing Period Selection (VPS only: shared hosting is annual only) */}
            {category === "vps" && (
              <div className={styles.card}>
                <h2 className={styles.cardTitle}>{t.billingPeriodLabel}</h2>
                <div className={styles.billingPeriodGrid}>
                  {
                    (["year", "month"] as const).map(
                      (period: "year" | "month") => (
                        <button
                          key={period}
                          type="button"
                          onClick={() => setBillingPeriod(period)}
                          className={`${styles.billingPeriodBtn} ${
                            billingPeriod === period
                              ? styles.billingPeriodBtnActive
                              : ""
                          }`}
                        >
                          {period === "year" ? t.billingYear : t.billingMonth}
                          {activePlan.billingPeriod &&
                            activePlan.billingPeriod !== period && (
                              <span className="text-[10px] text-zinc-500 ml-1">
                                ({t.noteDifferentPeriod})
                              </span>
                            )}
                        </button>
                      )
                    )
                  }
                </div>
              </div>
            )}

            {/* 2. Domain Configuration */}
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>{t.domainSectionTitle}</h2>

              <div className={styles.domainModeGrid}>
                {(["new", "existing", "subdomain"] as DomainOption[]).map(
                  (opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setDomainOption(opt)}
                      className={`${styles.domainModeBtn} ${
                        domainOption === opt ? styles.domainModeActive : ""
                      }`}
                    >
                      {t.domainOptions[opt]}
                    </button>
                  )
                )}
              </div>

              {domainOption !== "subdomain" && (
                <div>
                  <div className={styles.domainCheckRow}>
                    <input
                      type="text"
                      value={domainName}
                      onChange={(e) => {
                        setDomainName(e.target.value);
                        if (domainOption === "new") {
                          setDomainStatus(null);
                        }
                      }}
                      placeholder={t.domainInputPlaceholder}
                      className={styles.input}
                    />
                    {domainOption === "new" && (
                      <button
                        type="button"
                        onClick={handleDomainCheck}
                        disabled={checkingDomain}
                        className={styles.checkBtn}
                      >
                        {checkingDomain ? "..." : t.domainCheckBtn}
                      </button>
                    )}
                  </div>

                  {domainOption === "new" &&
                    domainQueryType === "domain" &&
                    domainStatus && (
                      <div
                        role="status"
                        className={`mt-3 rounded-xl px-4 py-3 text-xs font-medium border ${
                          domainStatus.status === "available"
                            ? "border-[#22c55e]/50 bg-[#22c55e]/10 text-[#d1fae5]"
                            : "border-[#dc2626]/50 bg-[#dc2626]/10 text-[#fecaca]"
                        }`}
                      >
                        {domainStatus.status === "available" ? (
                          <span>
                            <strong className="text-[#4ade80]">
                              {domainStatus.domain}
                            </strong>{" "}
                            {t.domainAvailableMsg} —{" "}
                            <strong className="text-white">
                              +{formatPriceDzd(domainStatus.priceDzd)}{" "}
                              {plansT.perYear}
                            </strong>
                          </span>
                        ) : (
                          <span>
                            <strong className="text-[#ef4444]">
                              {domainStatus.domain}
                            </strong>{" "}
                            {t.domainTakenMsg}
                          </span>
                        )}
                      </div>
                    )}

                  {domainOption === "new" && domainSuggestions.length > 0 && (
                    <div className="mt-3 rounded-xl border border-white/10 bg-[#111111] p-3">
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400 mb-2">
                        {t.domainSuggestionsTitle}
                      </p>
                      <div className="flex flex-col gap-1.5">
                        {domainSuggestions.map((alt) => (
                          <div
                            key={alt.domain}
                            className="flex items-center justify-between gap-2 rounded-lg border border-[#22c55e]/25 bg-[#22c55e]/5 px-3 py-2"
                          >
                            <div className="flex items-center gap-2">
                              <span className="w-2 h-2 rounded-full bg-[#22c55e]" />
                              <span className="text-xs font-bold text-white">
                                {alt.domain}
                              </span>
                            </div>
                            <div className="flex items-center gap-3">
                              <span className="text-xs font-bold text-[#4ade80]">
                                {formatPriceDzd(alt.priceDzd)} {plansT.perYear}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setDomainName(alt.domain);
                                  setDomainQueryType("domain");
                                  setDomainStatus(alt);
                                  setErrorMsg("");
                                }}
                                className="px-2.5 py-1 rounded-full bg-[#22c55e] text-black text-[11px] font-bold hover:bg-[#16a34a] cursor-pointer"
                              >
                                {t.domainSelectBtn}
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* 3. Customer & Billing Details */}
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>{t.customerSectionTitle}</h2>

              <div className={styles.formGrid}>
                <div className={styles.field}>
                  <label className={styles.label} htmlFor="checkout-name">
                    {t.labels.fullName}
                  </label>
                  <input
                    id="checkout-name"
                    type="text"
                    required
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="checkout-email">
                    {t.labels.email}
                  </label>
                  <input
                    id="checkout-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="checkout-phone">
                    {t.labels.phone}
                  </label>
                  <input
                    id="checkout-phone"
                    type="tel"
                    required
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+213 ..."
                    className={styles.input}
                  />
                </div>

                <div className={styles.field}>
                  <label className={styles.label} htmlFor="checkout-company">
                    {t.labels.company}
                  </label>
                  <input
                    id="checkout-company"
                    type="text"
                    value={company}
                    onChange={(e) => setCompany(e.target.value)}
                    className={styles.input}
                  />
                </div>

                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.label} htmlFor="checkout-notes">
                    {t.labels.notes}
                  </label>
                  <textarea
                    id="checkout-notes"
                    rows={2}
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={styles.textarea}
                  />
                </div>
              </div>
            </div>

            {/* Coupon Code */}
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>{t.couponLabel}</h2>
              <div className={styles.formGrid}>
                <div className={`${styles.field} ${styles.fieldFull}`}>
                  <label className={styles.label} htmlFor="checkout-coupon">
                    {t.couponInputLabel}
                  </label>
                  <div className={styles.domainCheckRow}>
                    <input
                      id="checkout-coupon"
                      type="text"
                      value={couponCode}
                      onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                      placeholder={t.couponPlaceholder}
                      className={styles.input}
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setCouponCode("");
                        setCouponDiscount(0);
                      }}
                      disabled={!couponCode}
                      className={styles.clearBtn}
                    >
                      {t.couponClearBtn}
                    </button>
                  </div>
                  {couponDiscount > 0 && (
                    <p className="mt-1 text-[10px] text-[#4ade80] font-medium">
                      {t.couponAppliedMsg} {formatPriceDzd(couponDiscount)} DA
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* 4. Payment Method */}
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>{t.paymentSectionTitle}</h2>

              <div className={styles.paymentList}>
                {(["chargily", "baridimob", "international"] as PaymentMethod[]).map(
                  (method) => (
                    <button
                      key={method}
                      type="button"
                      onClick={() => setPaymentMethod(method)}
                      className={`${styles.paymentCard} ${
                        paymentMethod === method ? styles.paymentCardActive : ""
                      }`}
                    >
                      <span className="font-bold text-sm text-white">
                        {t.paymentMethods[method].title}
                      </span>
                      <span className="text-xs text-zinc-400 mt-1">
                        {t.paymentMethods[method].subtitle}
                      </span>
                    </button>
                  )
                )}
              </div>

              {paymentMethod === "baridimob" && (
                <div className="mt-4 p-4 rounded-xl bg-[#121212] border border-white/10">
                  <p className="text-xs text-zinc-300 leading-relaxed mb-3">
                    {t.paymentMethods.baridimob.instructions}
                  </p>
                  <label className={styles.label} htmlFor="checkout-receipt">
                    {t.labels.receiptRef}
                  </label>
                  <input
                    id="checkout-receipt"
                    type="text"
                    required
                    value={receiptRef}
                    onChange={(e) => setReceiptRef(e.target.value)}
                    placeholder="RIP / CCP Ref #"
                    className={`${styles.input} mt-1.5`}
                  />
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Order Summary */}
          <aside className={styles.summaryCard}>
            <h2 className={styles.cardTitle}>{t.summaryTitle}</h2>

            <div className={styles.summaryRow}>
              <span>{activePlan.name}</span>
              <span className="font-bold text-white">
                {formatPriceDzd(activePlan.priceDzd)}{" "}
                {effectiveBillingPeriod === "year"
                  ? plansT.perYear
                  : plansT.perMonth}
              </span>
            </div>

            {domainName && domainOption !== "subdomain" && (
              <div className={styles.summaryRow}>
                <span>
                  {domainOption === "new"
                    ? `${t.domainRegistrationLabel} (${domainName})`
                    : t.domainSectionTitle}
                </span>
                <span
                  className={
                    domainFeeDzd > 0
                      ? "text-[#4ade80] font-bold"
                      : "text-white font-medium"
                  }
                >
                  {domainFeeDzd > 0
                    ? `+${formatPriceDzd(domainFeeDzd)} ${plansT.perYear}`
                    : domainName}
                </span>
              </div>
            )}

            <div className={styles.summaryRow}>
              <span>{t.sslLabel}</span>
              <span className="text-[#ef4444] font-bold">{t.sslValue}</span>
            </div>

            <div className={styles.summaryTotal}>
              <span className="text-base font-bold text-white">
                {t.totalLabel}
              </span>
              <div className="text-right">
                <div className="text-2xl font-bold text-white">
                  {formatPriceDzd(totalDueDzd)} DA
                </div>
                <div className="text-xs font-semibold text-[#ef4444]">
                  {effectiveBillingPeriod === "year"
                    ? plansT.perYear
                    : plansT.perMonth}
                </div>
              </div>
            </div>

            {couponDiscount > 0 && (
              <div className={styles.summaryRow}>
                <span>{t.couponDiscountLabel}</span>
                <span className="text-[#4ade80] font-bold">
                  -{formatPriceDzd(couponDiscount)} DA
                </span>
              </div>
            )}

            {errorMsg && (
              <p className="text-xs text-[#ef4444] mb-4 font-medium" role="alert">
                {errorMsg}
              </p>
            )}

            {/* Terms and Conditions */}
            <div className="flex items-start gap-2 mb-4">
              <input
                type="checkbox"
                id="checkout-terms"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-[#EAEAEA] text-[#ef4444] focus:ring-[#ef4444]"
              />
              <label
                htmlFor="checkout-terms"
                className="text-xs text-zinc-400 leading-relaxed cursor-pointer"
              >
                {t.termsLabel}{" "}
                <a
                  href="/terms"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-[#ef4444] hover:underline"
                >
                  {t.termsLink}
                </a>
              </label>
            </div>

            <Button
              type="submit"
              disabled={submitting || checkingDomain || isNewDomainBlocked || !agreeTerms}
              className="relative text-sm font-semibold rounded-full h-12 p-1 ps-6 pe-14 group transition-all duration-500 hover:ps-14 hover:pe-6 w-full justify-between overflow-hidden cursor-pointer bg-white text-black hover:bg-zinc-100 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              <span className="relative z-10 transition-all duration-500 font-semibold tracking-tight">
                {submitting
                  ? t.submittingBtn
                  : isNewDomainBlocked
                    ? t.domainBlockedBtn
                    : t.submitBtn}
              </span>
              <span className="absolute right-1 w-10 h-10 bg-[#dc2626] text-white rounded-full flex items-center justify-center transition-all duration-500 group-hover:right-[calc(100%-44px)] group-hover:rotate-45">
                <ArrowUpRight size={18} />
              </span>
            </Button>
          </aside>
        </form>
      </div>
    </div>
  );
}
