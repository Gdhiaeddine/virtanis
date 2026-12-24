"use client";

import { useEffect, useState } from "react";
import {
  HOSTING_CATALOG_DISCLAIMER,
  HOSTING_PLANS,
  VPS_PLANS,
  type HostingPlan,
  type VpsPlan,
} from "@/app/data/hosting-plans";
import { api } from "./api-client";

export interface HostingCatalogState {
  plans: HostingPlan[];
  vpsPlans: VpsPlan[];
  notice: Record<"en" | "fr", string>;
  source: "database" | "defaults";
  loading: boolean;
}

/**
 * Loads the admin-configurable hosting catalog and falls back to the static
 * defaults when the API is unavailable. The static disclaimer is always kept
 * until final package limits and prices are validated.
 */
export function useHostingCatalog(): HostingCatalogState {
  const [state, setState] = useState<HostingCatalogState>({
    plans: HOSTING_PLANS,
    vpsPlans: VPS_PLANS,
    notice: HOSTING_CATALOG_DISCLAIMER,
    source: "defaults",
    loading: true,
  });

  useEffect(() => {
    let cancelled = false;

    api.catalog
      .hosting()
      .then((response) => {
        if (cancelled) return;
        const plans =
          Array.isArray(response?.plans) && response.plans.length > 0
            ? response.plans
            : HOSTING_PLANS;
        const vpsPlans =
          Array.isArray(response?.vpsPlans) && response.vpsPlans.length > 0
            ? response.vpsPlans
            : VPS_PLANS;
        const notice =
          response?.notice?.en || response?.notice?.fr
            ? {
                en: response.notice.en || HOSTING_CATALOG_DISCLAIMER.en,
                fr: response.notice.fr || HOSTING_CATALOG_DISCLAIMER.fr,
              }
            : HOSTING_CATALOG_DISCLAIMER;
        setState({
          plans,
          vpsPlans,
          notice,
          source: response?.source === "database" ? "database" : "defaults",
          loading: false,
        });
      })
      .catch(() => {
        if (!cancelled) {
          setState((previous) => ({ ...previous, loading: false }));
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return state;
}
