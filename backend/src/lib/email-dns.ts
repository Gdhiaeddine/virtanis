import { resolveTxt } from 'node:dns/promises';

export interface EmailDnsCheckItem {
  recordType: 'SPF' | 'DKIM' | 'DMARC';
  host: string;
  configured: boolean;
  foundRecords: string[];
  recommendedValue: string;
}

export interface EmailDnsVerificationResult {
  domain: string;
  checkedAt: string;
  allConfigured: boolean;
  checks: EmailDnsCheckItem[];
}

async function safeResolveTxt(host: string): Promise<string[]> {
  try {
    const chunks = await resolveTxt(host);
    return chunks.map((parts) => parts.join(''));
  } catch {
    return [];
  }
}

/**
 * Verifies SPF, DKIM, and DMARC TXT records for the transactional email
 * sending domain using DNS TXT lookups.
 */
export async function verifyEmailDnsRecords(
  domainInput: string,
  dkimSelector = 'mail',
): Promise<EmailDnsVerificationResult> {
  const domain = domainInput.trim().toLowerCase();
  const dkimHost = `${dkimSelector}._domainkey.${domain}`;
  const dmarcHost = `_dmarc.${domain}`;

  const [rootTxt, dkimTxt, dmarcTxt] = await Promise.all([
    safeResolveTxt(domain),
    safeResolveTxt(dkimHost),
    safeResolveTxt(dmarcHost),
  ]);

  const spfRecords = rootTxt.filter((r) =>
    r.toLowerCase().startsWith('v=spf1'),
  );
  const dkimRecords = dkimTxt.filter(
    (r) => r.toLowerCase().includes('v=dkim1') || r.toLowerCase().includes('p='),
  );
  const dmarcRecords = dmarcTxt.filter((r) =>
    r.toLowerCase().startsWith('v=dmarc1'),
  );

  const checks: EmailDnsCheckItem[] = [
    {
      recordType: 'SPF',
      host: domain,
      configured: spfRecords.length > 0,
      foundRecords: spfRecords,
      recommendedValue: 'v=spf1 include:spf.brevo.com ~all',
    },
    {
      recordType: 'DKIM',
      host: dkimHost,
      configured: dkimRecords.length > 0,
      foundRecords: dkimRecords,
      recommendedValue: 'v=DKIM1; k=rsa; p=<BREVO_PUBLIC_KEY>',
    },
    {
      recordType: 'DMARC',
      host: dmarcHost,
      configured: dmarcRecords.length > 0,
      foundRecords: dmarcRecords,
      recommendedValue: `v=DMARC1; p=quarantine; rua=mailto:dmarc@${domain}; adkim=r; aspf=r`,
    },
  ];

  return {
    domain,
    checkedAt: new Date().toISOString(),
    allConfigured: checks.every((c) => c.configured),
    checks,
  };
}
