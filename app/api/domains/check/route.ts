import { NextRequest } from "next/server";
import { SUPPORTED_TLDS } from "@/app/data/hosting-plans";
import {
  BARE_NAME_REGEX,
  FULL_DOMAIN_REGEX,
  checkSingleDomain,
} from "@/lib/domain-check";

export async function GET(request: NextRequest) {
  const raw =
    request.nextUrl.searchParams.get("domain")?.trim().toLowerCase() ?? "";

  // Optional TLDs to skip, e.g. "exclude=dz" (used by the home hero, which
  // can't verify .dz availability online).
  const excludeParam =
    request.nextUrl.searchParams.get("exclude")?.trim().toLowerCase() ?? "";
  const excludedTlds = excludeParam
    ? excludeParam
        .split(",")
        .map((t) => (t.startsWith(".") ? t : `.${t}`))
        .filter(Boolean)
    : [];
  const tlds = SUPPORTED_TLDS.filter((tld) => !excludedTlds.includes(tld));

  if (!raw || raw.length > 253) {
    return Response.json(
      { error: "Please enter a valid domain or name (e.g. mybrand or mybrand.dz)." },
      { status: 400 }
    );
  }

  // Case 1: Bare brand/name without TLD (e.g. "virtanis") -> check all supported TLDs
  if (!raw.includes(".")) {
    if (!BARE_NAME_REGEX.test(raw)) {
      return Response.json(
        { error: "Please enter a valid name using letters, numbers, or hyphens." },
        { status: 400 }
      );
    }

    const checkedTlDs = tlds.length > 0 ? tlds : SUPPORTED_TLDS;
    const results = await Promise.all(
      checkedTlDs.map((tld) => checkSingleDomain(`${raw}${tld}`))
    );

    const firstAvailable = results.find((r) => r.status === "available") ?? results[0];
    const alternatives = results.filter((r) => r.domain !== firstAvailable.domain);

    return Response.json({
      queryType: "name" as const,
      primary: firstAvailable,
      alternatives,
      results,
    });
  }

  // Case 2: Full domain with TLD (e.g. "virtanis.com")
  if (!FULL_DOMAIN_REGEX.test(raw)) {
    return Response.json(
      { error: "Please enter a valid domain name (e.g. mybrand.dz)." },
      { status: 400 }
    );
  }

  const baseName = raw.replace(/\.[a-z0-9-]+$/i, "");
  const otherTlds = tlds.filter((tld) => `${baseName}${tld}` !== raw);

  const [primary, ...alternatives] = await Promise.all([
    checkSingleDomain(raw),
    ...otherTlds.map((tld) => checkSingleDomain(`${baseName}${tld}`)),
  ]);

  return Response.json({
    queryType: "domain" as const,
    primary,
    alternatives,
    results: [primary, ...alternatives],
  });
}
