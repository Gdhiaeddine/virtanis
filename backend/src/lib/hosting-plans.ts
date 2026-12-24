// Backend-local copy: the frontend derives Locale from its translations file.
export type Locale = 'en' | 'fr';

export type PlanId = 'v-student' | 'v-start' | 'v-business' | 'v-pro';

export interface HostingPlanSpecs {
  diskGb: number;
  mailboxes: number;
  databases: number;
  subdomains: number;
  inodes: number;
  php: boolean;
  nodejs: boolean;
  redis: boolean;
  ssl: boolean;
  backups: boolean;
}

export interface HostingPlan {
  id: string;
  name: string;
  priceDzd: number;
  billingPeriod: 'year';
  popular?: boolean;
  badge?: Record<Locale, string>;
  audience: Record<Locale, string>;
  /** Provisional comparison note against reference market plans. */
  comparisonNote?: Record<Locale, string>;
  specs: HostingPlanSpecs;
}

/**
 * Catalog values are provisional: they must be validated against the purchased
 * provider plans and actual operating costs before being treated as final.
 */
export const HOSTING_CATALOG_DISCLAIMER: Record<Locale, string> = {
  en: 'Provisional catalog — final package limits and prices depend on validation against purchased provider plans and actual operating costs.',
  fr: 'Catalogue provisoire — les limites finales des packs et les tarifs dépendent de la validation avec les offres fournisseurs achetées et les coûts d’exploitation réels.',
};

export const HOSTING_PLANS: HostingPlan[] = [
  {
    id: 'v-student',
    name: 'V-Student',
    priceDzd: 1990,
    billingPeriod: 'year',
    audience: {
      en: 'Personal portfolios and student projects',
      fr: 'Portfolios personnels et projets étudiants',
    },
    comparisonNote: {
      en: 'No equivalent market plan',
      fr: 'Aucun équivalent sur le marché',
    },
    specs: {
      diskGb: 3,
      mailboxes: 5,
      databases: 2,
      subdomains: 3,
      inodes: 50000,
      php: true,
      nodejs: false,
      redis: false,
      ssl: true,
      backups: true,
    },
  },
  {
    id: 'v-start',
    name: 'V-Start',
    priceDzd: 3900,
    billingPeriod: 'year',
    audience: {
      en: 'Freelancers and small websites',
      fr: 'Freelances et petits sites web',
    },
    comparisonNote: {
      en: '13% cheaper than Starter',
      fr: '13 % moins cher que Starter',
    },
    specs: {
      diskGb: 20,
      mailboxes: 15,
      databases: 10,
      subdomains: 15,
      inodes: 150000,
      php: true,
      nodejs: true,
      redis: false,
      ssl: true,
      backups: true,
    },
  },
  {
    id: 'v-business',
    name: 'V-Business',
    priceDzd: 8500,
    billingPeriod: 'year',
    popular: true,
    badge: {
      en: 'Most Popular',
      fr: 'Plus Populaire',
    },
    audience: {
      en: 'Small companies and business websites',
      fr: "PME et sites web d'entreprise",
    },
    comparisonNote: {
      en: '39% cheaper than Medium',
      fr: '39 % moins cher que Medium',
    },
    specs: {
      diskGb: 50,
      mailboxes: 50,
      databases: 25,
      subdomains: 50,
      inodes: 300000,
      php: true,
      nodejs: true,
      redis: true,
      ssl: true,
      backups: true,
    },
  },
  {
    id: 'v-pro',
    name: 'V-Pro',
    priceDzd: 16000,
    billingPeriod: 'year',
    badge: {
      en: 'Max Power',
      fr: 'Haute Puissance',
    },
    audience: {
      en: 'Agencies and multiple websites',
      fr: 'Agences et sites multiples',
    },
    comparisonNote: {
      en: '48% cheaper than Power',
      fr: '48 % moins cher que Power',
    },
    specs: {
      diskGb: 100,
      mailboxes: 100,
      databases: 50,
      subdomains: 100,
      inodes: 600000,
      php: true,
      nodejs: true,
      redis: true,
      ssl: true,
      backups: true,
    },
  },
];

export type VpsPlanId = 'v-vps-1' | 'v-vps-2' | 'v-vps-3' | 'v-vps-4';

export interface VpsPlan {
  id: VpsPlanId;
  name: string;
  priceDzd: number;
  billingPeriod: 'month';
  popular?: boolean;
  badge?: Record<Locale, string>;
  audience: Record<Locale, string>;
  specs: {
    vcpu: number;
    ramGb: number;
    nvmeGb: number;
    bandwidthTb: number;
    rootAccess: boolean;
    dedicatedIp: boolean;
    ddosProtection: boolean;
  };
}

export const VPS_PLANS: VpsPlan[] = [
  {
    id: 'v-vps-1',
    name: 'V-VPS 1',
    priceDzd: 2500,
    billingPeriod: 'month',
    audience: {
      en: 'Lightweight apps, bots, and staging environments',
      fr: 'Applications légères, bots et environnements de test',
    },
    specs: {
      vcpu: 2,
      ramGb: 4,
      nvmeGb: 40,
      bandwidthTb: 2,
      rootAccess: true,
      dedicatedIp: true,
      ddosProtection: true,
    },
  },
  {
    id: 'v-vps-2',
    name: 'V-VPS 2',
    priceDzd: 4500,
    billingPeriod: 'month',
    popular: true,
    badge: {
      en: 'Most Popular',
      fr: 'Plus Populaire',
    },
    audience: {
      en: 'Production APIs, Docker workloads, and SaaS backends',
      fr: 'APIs en production, Docker et backends SaaS',
    },
    specs: {
      vcpu: 4,
      ramGb: 8,
      nvmeGb: 80,
      bandwidthTb: 4,
      rootAccess: true,
      dedicatedIp: true,
      ddosProtection: true,
    },
  },
  {
    id: 'v-vps-3',
    name: 'V-VPS 3',
    priceDzd: 8500,
    billingPeriod: 'month',
    audience: {
      en: 'High-traffic platforms and multi-container clusters',
      fr: 'Plateformes à fort trafic et clusters multi-conteneurs',
    },
    specs: {
      vcpu: 6,
      ramGb: 16,
      nvmeGb: 160,
      bandwidthTb: 6,
      rootAccess: true,
      dedicatedIp: true,
      ddosProtection: true,
    },
  },
  {
    id: 'v-vps-4',
    name: 'V-VPS 4',
    priceDzd: 15000,
    billingPeriod: 'month',
    badge: {
      en: 'Max Power',
      fr: 'Haute Puissance',
    },
    audience: {
      en: 'Enterprise databases, AI services, and heavy compute',
      fr: "Bases de données d'entreprise, IA et calcul intensif",
    },
    specs: {
      vcpu: 8,
      ramGb: 32,
      nvmeGb: 320,
      bandwidthTb: 10,
      rootAccess: true,
      dedicatedIp: true,
      ddosProtection: true,
    },
  },
];

export type ServiceCategoryId = 'web' | 'vps' | 'cloud' | 'domains';

export interface HostingServiceCategory {
  id: ServiceCategoryId;
  title: Record<Locale, string>;
  tag: Record<Locale, string>;
  summary: Record<Locale, string>;
  querySlug: string;
}

export const HOSTING_SERVICES: HostingServiceCategory[] = [
  {
    id: 'web',
    title: { en: 'Web Hosting', fr: 'Hébergement Web' },
    tag: { en: 'From 1,990 DA / yr', fr: 'Dès 1 990 DA / an' },
    summary: {
      en: 'NVMe web hosting for portfolios, businesses, PHP & Node.js apps with mailboxes and SSL.',
      fr: 'Hébergement web NVMe pour sites vitrines, PME, PHP & Node.js avec emails et SSL.',
    },
    querySlug: 'web-hosting',
  },
  {
    id: 'vps',
    title: { en: 'VPS Hosting', fr: 'Serveurs VPS' },
    tag: { en: 'Dedicated KVM', fr: 'KVM Dédié' },
    summary: {
      en: 'Isolated KVM virtual private servers with dedicated CPU, RAM, NVMe storage, and full root access.',
      fr: 'Serveurs privés virtuels KVM avec CPU/RAM dédiés, stockage NVMe et accès root complet.',
    },
    querySlug: 'vps-hosting',
  },
  {
    id: 'cloud',
    title: { en: 'Cloud Hosting', fr: 'Hébergement Cloud' },
    tag: { en: 'High Availability', fr: 'Haute Disponibilité' },
    summary: {
      en: 'Scalable infrastructure engineered for production APIs, Docker workloads, Redis, and high-traffic apps.',
      fr: 'Infrastructure évolutive conçue pour APIs, conteneurs Docker, Redis et applications à fort trafic.',
    },
    querySlug: 'cloud-hosting',
  },
  {
    id: 'domains',
    title: { en: 'Domains & Email', fr: 'Domaines & Email' },
    tag: { en: '.dz • .com • SSL', fr: '.dz • .com • SSL' },
    summary: {
      en: 'Register .dz or international domains with managed DNS, SSL security, and business mailboxes.',
      fr: 'Enregistrez vos domaines .dz ou internationaux avec DNS géré, SSL et boîtes mail pro.',
    },
    querySlug: 'domains-email',
  },
];

export const SUPPORTED_TLDS = ['.dz', '.com', '.net', '.org'] as const;

export const DOMAIN_PRICES_DZD: Record<string, number> = {
  '.dz': 1500,
  '.com': 2500,
  '.net': 2800,
  '.org': 2700,
};

export function getDomainTld(domain: string): string {
  const match = domain
    .trim()
    .toLowerCase()
    .match(/(\.[a-z0-9-]+)$/);
  return match ? match[1] : '';
}

export function getDomainPriceDzd(domain: string): number {
  const tld = getDomainTld(domain);
  return DOMAIN_PRICES_DZD[tld] ?? 2500;
}

export function formatPriceDzd(price: number): string {
  return price.toLocaleString('en-US');
}

export interface PanelPackageMapping {
  packageName: string;
  diskGb: number;
  mailboxes: number;
  databases: number;
  subdomains: number;
  inodes: number;
  php: boolean;
  nodejs: boolean;
  redis: boolean;
  ssl: boolean;
  backups: boolean;
}

export function mapHostingPlanToPanelPackage(plan: HostingPlan): PanelPackageMapping {
  return {
    packageName: `virtanis_${plan.id.replace(/-/g, '_')}`,
    diskGb: plan.specs.diskGb,
    mailboxes: plan.specs.mailboxes,
    databases: plan.specs.databases,
    subdomains: plan.specs.subdomains,
    inodes: plan.specs.inodes,
    php: plan.specs.php,
    nodejs: plan.specs.nodejs,
    redis: plan.specs.redis,
    ssl: plan.specs.ssl,
    backups: plan.specs.backups,
  };
}

export function mapPlanToPanelPackage(
  planId: string,
  plans: HostingPlan[] = HOSTING_PLANS,
): PanelPackageMapping {
  const plan = plans.find((p) => p.id === planId) ?? plans[0] ?? HOSTING_PLANS[0];
  return mapHostingPlanToPanelPackage(plan);
}
