import crypto from "node:crypto";
import fs from "node:fs/promises";
import path from "node:path";
import type {
  ActivityEvent,
  BackupRecord,
  CustomerProfile,
  DnsRecord,
  DnsRecordType,
  DomainRecord,
  EmailMailbox,
  HostingDatabase,
  HostingServiceRecord,
  InvoiceRecord,
  PortalOrderRecord,
  PortalSnapshot,
  SslCertificate,
  TicketDepartment,
  TicketPriority,
  TicketRecord,
  TransactionRecord,
  VpsServerRecord,
} from "./portal-types";
import { findUserById, getUserPortalData } from "./store";

const DATA_DIR = path.join(process.cwd(), ".data");
const PORTAL_FILE = path.join(DATA_DIR, "virtanis-portal.json");

type PortalDb = Record<string, PortalSnapshot>;

function isoDateOffset(days: number): string {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().slice(0, 10);
}

function isoTimestampOffset(hours: number): string {
  const d = new Date();
  d.setHours(d.getHours() + hours);
  return d.toISOString();
}

function buildDefaultProfile(
  userId: string,
  fullName: string,
  email: string,
  phone: string
): CustomerProfile {
  return {
    id: userId,
    fullName,
    email,
    phone,
    companyName: userId === "usr_demo_virtanis" ? "Atlas Tech SARL" : "",
    address: userId === "usr_demo_virtanis" ? "Rue Didouche Mourad, Hydra" : "",
    country: "Algeria",
    city: userId === "usr_demo_virtanis" ? "Algiers" : "",
    postalCode: userId === "usr_demo_virtanis" ? "16035" : "",
    nifOrTaxId: userId === "usr_demo_virtanis" ? "001916048291044" : "",
    twoFactorEnabled: false,
    notifications: {
      domainExpiration: { email: true, dashboard: true },
      hostingRenewal: { email: true, dashboard: true },
      vpsRenewal: { email: true, dashboard: true },
      invoiceReminders: { email: true, dashboard: true, locked: true },
      paymentConfirmation: { email: true, dashboard: true, locked: true },
      serviceSuspension: { email: true, dashboard: true, locked: true },
      backupNotifications: { email: true, dashboard: true },
      ticketUpdates: { email: true, dashboard: true },
      securityAlerts: { email: true, dashboard: true, locked: true },
    },
  };
}

function buildDemoSnapshot(
  userId: string,
  fullName: string,
  email: string,
  phone: string
): PortalSnapshot {
  const domains: DomainRecord[] = [
    {
      id: "dom_atlas_dz",
      userId,
      name: "atlas-tech.dz",
      tld: ".dz",
      registrar: "NIC.DZ / Virtanis Registry Partner",
      registeredAt: isoDateOffset(-210),
      expiresAt: isoDateOffset(155),
      autoRenew: true,
      transferLock: true,
      status: "Active",
      renewalPriceDzd: 1500,
      nameservers: ["ns1.virtanis.net", "ns2.virtanis.net"],
      usingVirtanisNs: true,
      contacts: {
        registrantName: fullName,
        registrantEmail: email,
        registrantPhone: phone,
        organization: "Atlas Tech SARL",
        adminEmail: email,
        techEmail: "ops@atlas-tech.dz",
      },
      isDemo: true,
    },
    {
      id: "dom_virtanis_demo_com",
      userId,
      name: "virtanis-demo.com",
      tld: ".com",
      registrar: "Virtanis ICANN Accredited Registrar",
      registeredAt: isoDateOffset(-140),
      expiresAt: isoDateOffset(225),
      autoRenew: true,
      transferLock: true,
      status: "Active",
      renewalPriceDzd: 2500,
      nameservers: ["ns1.virtanis.net", "ns2.virtanis.net"],
      usingVirtanisNs: true,
      contacts: {
        registrantName: fullName,
        registrantEmail: email,
        registrantPhone: phone,
        organization: "Atlas Tech SARL",
        adminEmail: email,
        techEmail: email,
      },
      isDemo: true,
    },
    {
      id: "dom_maghreb_net",
      userId,
      name: "maghreb-cloud.net",
      tld: ".net",
      registrar: "Virtanis ICANN Accredited Registrar",
      registeredAt: isoDateOffset(-347),
      expiresAt: isoDateOffset(18),
      autoRenew: false,
      transferLock: false,
      status: "Expiring Soon",
      renewalPriceDzd: 2800,
      nameservers: ["ns1.virtanis.net", "ns2.virtanis.net"],
      usingVirtanisNs: true,
      contacts: {
        registrantName: fullName,
        registrantEmail: email,
        registrantPhone: phone,
        organization: "Atlas Tech SARL",
        adminEmail: email,
        techEmail: email,
      },
      isDemo: true,
    },
  ];

  const dnsRecords: DnsRecord[] = [
    {
      id: "dns_1",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "A",
      name: "@",
      value: "197.204.88.14",
      ttl: 3600,
      isDemo: true,
    },
    {
      id: "dns_2",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "A",
      name: "api",
      value: "197.204.88.42",
      ttl: 1800,
      isDemo: true,
    },
    {
      id: "dns_3",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "CNAME",
      name: "www",
      value: "atlas-tech.dz",
      ttl: 3600,
      isDemo: true,
    },
    {
      id: "dns_4",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "MX",
      name: "@",
      value: "mail.virtanis.net",
      ttl: 3600,
      priority: 10,
      protected: true,
      isDemo: true,
    },
    {
      id: "dns_5",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "TXT",
      name: "@",
      value: "v=spf1 include:spf.virtanis.net ~all",
      ttl: 3600,
      protected: true,
      isDemo: true,
    },
    {
      id: "dns_6",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "TXT",
      name: "_dmarc",
      value: "v=DMARC1; p=quarantine; rua=mailto:dmarc@atlas-tech.dz",
      ttl: 3600,
      protected: true,
      isDemo: true,
    },
    {
      id: "dns_7",
      userId,
      domainId: "dom_atlas_dz",
      domainName: "atlas-tech.dz",
      type: "CAA",
      name: "@",
      value: '0 issue "letsencrypt.org"',
      ttl: 3600,
      isDemo: true,
    },
    {
      id: "dns_8",
      userId,
      domainId: "dom_virtanis_demo_com",
      domainName: "virtanis-demo.com",
      type: "A",
      name: "@",
      value: "197.204.88.14",
      ttl: 3600,
      isDemo: true,
    },
    {
      id: "dns_9",
      userId,
      domainId: "dom_virtanis_demo_com",
      domainName: "virtanis-demo.com",
      type: "MX",
      name: "@",
      value: "mail.virtanis.net",
      ttl: 3600,
      priority: 10,
      protected: true,
      isDemo: true,
    },
  ];

  const hosting: HostingServiceRecord[] = [
    {
      id: "hst_business_1",
      userId,
      planId: "v-business",
      planName: "V-Business Hosting",
      primaryDomain: "atlas-tech.dz",
      serverName: "dz-alg-web02.virtanis.net",
      serverLocation: "Algiers, DZ (Tier III)",
      ipAddress: "197.204.88.14",
      status: "Active",
      createdAt: isoDateOffset(-210),
      renewsAt: isoDateOffset(155),
      priceDzd: 7000,
      billingPeriod: "year",
      username: "atlastech",
      ftpHost: "ftp.dz-alg-web02.virtanis.net",
      ftpPort: 21,
      controlPanelUrl: "https://panel.virtanis.net:8443",
      nameservers: ["ns1.virtanis.net", "ns2.virtanis.net"],
      diskUsedGb: 4.8,
      diskLimitGb: 15,
      softQuota: false,
      trafficUsedGb: 64.2,
      trafficLimitGb: 500,
      mailboxesUsed: 3,
      mailboxesLimit: 25,
      databasesUsed: 2,
      databasesLimit: 10,
      websites: [
        {
          id: "web_1",
          domain: "atlas-tech.dz",
          kind: "Primary",
          documentRoot: "/public_html",
          phpVersion: "PHP 8.3 + Node 20",
          status: "Active",
        },
        {
          id: "web_2",
          domain: "portal.atlas-tech.dz",
          kind: "Subdomain",
          documentRoot: "/domains/portal.atlas-tech.dz",
          phpVersion: "Node 20",
          status: "Active",
        },
      ],
      isDemo: true,
    },
    {
      id: "hst_student_1",
      userId,
      planId: "v-student",
      planName: "V-Student Hosting",
      primaryDomain: "virtanis-demo.com",
      serverName: "dz-alg-web01.virtanis.net",
      serverLocation: "Algiers, DZ (Tier III)",
      ipAddress: "197.204.88.14",
      status: "Active",
      createdAt: isoDateOffset(-140),
      renewsAt: isoDateOffset(225),
      priceDzd: 1990,
      billingPeriod: "year",
      username: "vdemo",
      ftpHost: "ftp.dz-alg-web01.virtanis.net",
      ftpPort: 21,
      controlPanelUrl: "https://panel.virtanis.net:8443",
      nameservers: ["ns1.virtanis.net", "ns2.virtanis.net"],
      diskUsedGb: 2.4,
      diskLimitGb: 5,
      softQuota: true,
      trafficUsedGb: 18.5,
      trafficLimitGb: 150,
      mailboxesUsed: 1,
      mailboxesLimit: 5,
      databasesUsed: 1,
      databasesLimit: 3,
      websites: [
        {
          id: "web_3",
          domain: "virtanis-demo.com",
          kind: "Primary",
          documentRoot: "/public_html",
          phpVersion: "PHP 8.2",
          status: "Active",
        },
      ],
      isDemo: true,
    },
  ];

  const vps: VpsServerRecord[] = [
    {
      id: "vps_01",
      userId,
      name: "vps-01",
      hostname: "api.atlas-tech.dz",
      planName: "V-VPS 2",
      os: "Ubuntu 24.04 LTS",
      location: "Algiers DC-1",
      publicIp: "197.204.88.42",
      additionalIps: ["2a0b:4e00:10::42"],
      reverseDns: "api.atlas-tech.dz",
      vcpu: 4,
      ramGb: 8,
      diskGb: 80,
      diskUsedGb: 26,
      bandwidthTb: 4,
      bandwidthUsedGb: 412,
      cpuPercent: 28,
      ramPercent: 54,
      sshUser: "root",
      sshPort: 22,
      status: "Active",
      powerState: "Running",
      priceDzd: 4500,
      renewsAt: isoDateOffset(24),
      backupSchedule: "Daily at 03:00 UTC (7-day retention)",
      isDemo: true,
    },
    {
      id: "vps_02",
      userId,
      name: "vps-02",
      hostname: "worker.atlas-tech.dz",
      planName: "V-VPS 1",
      os: "Debian 12 Bookworm",
      location: "Paris EU-West",
      publicIp: "51.159.44.118",
      additionalIps: [],
      reverseDns: "worker.atlas-tech.dz",
      vcpu: 2,
      ramGb: 4,
      diskGb: 40,
      diskUsedGb: 14,
      bandwidthTb: 2,
      bandwidthUsedGb: 190,
      cpuPercent: 16,
      ramPercent: 41,
      sshUser: "root",
      sshPort: 22,
      status: "Active",
      powerState: "Running",
      priceDzd: 2500,
      renewsAt: isoDateOffset(12),
      backupSchedule: "Weekly Sunday at 02:00 UTC",
      isDemo: true,
    },
  ];

  const mailboxes: EmailMailbox[] = [
    {
      id: "mb_1",
      userId,
      hostingId: "hst_business_1",
      address: "contact@atlas-tech.dz",
      domain: "atlas-tech.dz",
      quotaMb: 2048,
      usedMb: 480,
      status: "Active",
      createdAt: isoDateOffset(-200),
      isDemo: true,
    },
    {
      id: "mb_2",
      userId,
      hostingId: "hst_business_1",
      address: "billing@atlas-tech.dz",
      domain: "atlas-tech.dz",
      quotaMb: 1024,
      usedMb: 215,
      status: "Active",
      createdAt: isoDateOffset(-180),
      isDemo: true,
    },
    {
      id: "mb_3",
      userId,
      hostingId: "hst_business_1",
      address: "devops@atlas-tech.dz",
      domain: "atlas-tech.dz",
      quotaMb: 2048,
      usedMb: 890,
      status: "Active",
      createdAt: isoDateOffset(-120),
      isDemo: true,
    },
    {
      id: "mb_4",
      userId,
      hostingId: "hst_student_1",
      address: "hello@virtanis-demo.com",
      domain: "virtanis-demo.com",
      quotaMb: 1024,
      usedMb: 92,
      status: "Active",
      createdAt: isoDateOffset(-110),
      isDemo: true,
    },
  ];

  const databases: HostingDatabase[] = [
    {
      id: "db_1",
      userId,
      hostingId: "hst_business_1",
      name: "atlastech_prod",
      type: "PostgreSQL 16",
      username: "atlastech_pg",
      createdAt: isoDateOffset(-205),
      isDemo: true,
    },
    {
      id: "db_2",
      userId,
      hostingId: "hst_business_1",
      name: "atlastech_cache",
      type: "Redis 7",
      username: "atlastech_rd",
      createdAt: isoDateOffset(-90),
      isDemo: true,
    },
    {
      id: "db_3",
      userId,
      hostingId: "hst_student_1",
      name: "vdemo_wp",
      type: "MySQL 8.0",
      username: "vdemo_sql",
      createdAt: isoDateOffset(-135),
      isDemo: true,
    },
  ];

  const sslCertificates: SslCertificate[] = [
    {
      id: "ssl_1",
      userId,
      hostingId: "hst_business_1",
      domain: "atlas-tech.dz",
      issuer: "Let's Encrypt R10",
      type: "DV Wildcard + SAN",
      issuedAt: isoDateOffset(-45),
      expiresAt: isoDateOffset(45),
      status: "Active",
      autoRenew: true,
      isDemo: true,
    },
    {
      id: "ssl_2",
      userId,
      hostingId: "hst_business_1",
      domain: "portal.atlas-tech.dz",
      issuer: "Let's Encrypt R10",
      type: "DV Single Domain",
      issuedAt: isoDateOffset(-45),
      expiresAt: isoDateOffset(45),
      status: "Active",
      autoRenew: true,
      isDemo: true,
    },
    {
      id: "ssl_3",
      userId,
      hostingId: "hst_student_1",
      domain: "virtanis-demo.com",
      issuer: "Let's Encrypt E5",
      type: "DV Single Domain",
      issuedAt: isoDateOffset(-76),
      expiresAt: isoDateOffset(14),
      status: "Expiring Soon",
      autoRenew: true,
      isDemo: true,
    },
  ];

  const backups: BackupRecord[] = [
    {
      id: "bkp_1",
      userId,
      serviceId: "hst_business_1",
      serviceName: "V-Business Hosting",
      targetName: "atlas-tech.dz",
      serviceType: "Web Hosting",
      createdAt: isoTimestampOffset(-6),
      sizeGb: 4.1,
      backupType: "Automated Daily",
      retentionUntil: isoDateOffset(14),
      status: "Available",
      downloadSupported: true,
      isDemo: true,
    },
    {
      id: "bkp_2",
      userId,
      serviceId: "hst_student_1",
      serviceName: "V-Student Hosting",
      targetName: "virtanis-demo.com",
      serviceType: "Web Hosting",
      createdAt: isoTimestampOffset(-18),
      sizeGb: 1.9,
      backupType: "Automated Daily",
      retentionUntil: isoDateOffset(7),
      status: "Available",
      downloadSupported: true,
      isDemo: true,
    },
    {
      id: "bkp_3",
      userId,
      serviceId: "vps_01",
      serviceName: "vps-01 (V-VPS 2)",
      targetName: "api.atlas-tech.dz",
      serviceType: "VPS",
      createdAt: isoTimestampOffset(-10),
      sizeGb: 24.6,
      backupType: "Pre-Update Snapshot",
      retentionUntil: isoDateOffset(7),
      status: "Available",
      downloadSupported: false,
      isDemo: true,
    },
  ];

  const orders: PortalOrderRecord[] = [
    {
      orderId: "VRT-20261201-A1B2",
      userId,
      product: "V-Business Hosting + atlas-tech.dz",
      category: "Web Hosting",
      domainName: "atlas-tech.dz",
      amountDzd: 8500,
      paymentMethod: "CIB / Edahabia",
      paymentStatus: "Paid",
      status: "Active",
      invoiceId: "inv_1041",
      createdAt: isoDateOffset(-14),
      steps: [
        { label: "Order placed", completed: true },
        { label: "Payment verified", completed: true },
        { label: "Container & SSL provisioned", completed: true },
        { label: "Service active", completed: true },
      ],
      isDemo: true,
    },
    {
      orderId: "VRT-20261203-C4D9",
      userId,
      product: "V-VPS 2 Monthly Renewal",
      category: "VPS",
      domainName: "api.atlas-tech.dz",
      amountDzd: 4500,
      paymentMethod: "BaridiMob",
      paymentStatus: "Review",
      status: "Provisioning",
      invoiceId: "inv_1042",
      createdAt: isoDateOffset(-1),
      steps: [
        { label: "Order placed", completed: true },
        { label: "Receipt uploaded", completed: true },
        { label: "Finance verification", completed: false },
        { label: "Renewal applied", completed: false },
      ],
      isDemo: true,
    },
  ];

  const invoices: InvoiceRecord[] = [
    {
      id: "inv_1042",
      invoiceNumber: "INV-2026-1042",
      userId,
      issueDate: isoDateOffset(-1),
      dueDate: isoDateOffset(6),
      description: "V-VPS 2 — Monthly Compute Renewal (api.atlas-tech.dz)",
      items: [
        { label: "V-VPS 2 (4 vCPU, 8 GB RAM, 80 GB NVMe)", qty: 1, unitPriceDzd: 4500 },
      ],
      subtotalDzd: 4500,
      taxDzd: 0,
      totalDzd: 4500,
      status: "Unpaid",
      paymentMethod: "BaridiMob",
      isDemo: true,
    },
    {
      id: "inv_1041",
      invoiceNumber: "INV-2026-1041",
      userId,
      issueDate: isoDateOffset(-14),
      dueDate: isoDateOffset(-14),
      description: "V-Business Hosting (Annual) + .dz Domain Registration",
      items: [
        { label: "V-Business Hosting — 12 Months", qty: 1, unitPriceDzd: 7000 },
        { label: "Domain Registration: atlas-tech.dz", qty: 1, unitPriceDzd: 1500 },
      ],
      subtotalDzd: 8500,
      taxDzd: 0,
      totalDzd: 8500,
      status: "Paid",
      paymentMethod: "CIB",
      isDemo: true,
    },
    {
      id: "inv_1035",
      invoiceNumber: "INV-2026-1035",
      userId,
      issueDate: isoDateOffset(-45),
      dueDate: isoDateOffset(-45),
      description: "V-Student Hosting (Annual) — virtanis-demo.com",
      items: [
        { label: "V-Student Hosting — 12 Months", qty: 1, unitPriceDzd: 1990 },
      ],
      subtotalDzd: 1990,
      taxDzd: 0,
      totalDzd: 1990,
      status: "Paid",
      paymentMethod: "Edahabia",
      isDemo: true,
    },
  ];

  const transactions: TransactionRecord[] = [
    {
      id: "txn_9912",
      userId,
      date: isoDateOffset(-14),
      invoiceNumber: "INV-2026-1041",
      paymentMethod: "CIB",
      amountDzd: 8500,
      status: "Succeeded",
      reference: "CHG-CIB-884120",
      isDemo: true,
    },
    {
      id: "txn_9840",
      userId,
      date: isoDateOffset(-45),
      invoiceNumber: "INV-2026-1035",
      paymentMethod: "Edahabia",
      amountDzd: 1990,
      status: "Succeeded",
      reference: "CHG-EDH-772310",
      isDemo: true,
    },
  ];

  const tickets: TicketRecord[] = [
    {
      id: "tkt_demo_1",
      ticketNumber: "TKT-4821",
      userId,
      subject: "Enable Redis cache for Node.js app",
      department: "Technical Support",
      relatedService: "V-Business Hosting (atlas-tech.dz)",
      priority: "Normal",
      status: "Answered",
      createdAt: isoTimestampOffset(-48),
      updatedAt: isoTimestampOffset(-12),
      replies: [
        {
          id: "rep_1",
          authorName: fullName,
          authorRole: "customer",
          message: "Please confirm the Unix socket / Redis endpoint details for atlas-tech.dz.",
          createdAt: isoTimestampOffset(-48),
        },
        {
          id: "rep_2",
          authorName: "Karim B. — L2 Infrastructure",
          authorRole: "support",
          message:
            "Redis 7 has been enabled on your V-Business container. Connect via 127.0.0.1:6379 or your panel environment variables. Let us know if you need anything else.",
          createdAt: isoTimestampOffset(-12),
        },
      ],
      isDemo: true,
    },
    {
      id: "tkt_demo_2",
      ticketNumber: "TKT-4849",
      userId,
      subject: "NIC.DZ registrar contact update verification",
      department: "Domains",
      relatedService: "atlas-tech.dz",
      priority: "High",
      status: "Open",
      createdAt: isoTimestampOffset(-5),
      updatedAt: isoTimestampOffset(-5),
      replies: [
        {
          id: "rep_3",
          authorName: fullName,
          authorRole: "customer",
          message:
            "We updated our technical contact email for atlas-tech.dz. Please confirm if NIC.DZ requires signed authorization.",
          createdAt: isoTimestampOffset(-5),
        },
      ],
      isDemo: true,
    },
  ];

  const activities: ActivityEvent[] = [
    {
      id: "act_1",
      userId,
      type: "ticket",
      title: "Support ticket answered",
      detail: "TKT-4821 — Enable Redis cache for Node.js app",
      createdAt: isoTimestampOffset(-12),
      isDemo: true,
    },
    {
      id: "act_2",
      userId,
      type: "dns",
      title: "DNS record updated",
      detail: "Added A record api.atlas-tech.dz -> 197.204.88.42",
      createdAt: isoTimestampOffset(-30),
      isDemo: true,
    },
    {
      id: "act_3",
      userId,
      type: "invoice",
      title: "Invoice paid",
      detail: "INV-2026-1041 (8,500 DA via CIB)",
      createdAt: isoTimestampOffset(-336),
      isDemo: true,
    },
    {
      id: "act_4",
      userId,
      type: "hosting",
      title: "Hosting activated",
      detail: "V-Business Hosting provisioned on dz-alg-web02",
      createdAt: isoTimestampOffset(-337),
      isDemo: true,
    },
    {
      id: "act_5",
      userId,
      type: "domain",
      title: "Domain registered",
      detail: "atlas-tech.dz registered via NIC.DZ partner",
      createdAt: isoTimestampOffset(-338),
      isDemo: true,
    },
  ];

  return {
    user: buildDefaultProfile(userId, fullName, email, phone),
    domains,
    dnsRecords,
    hosting,
    vps,
    mailboxes,
    databases,
    sslCertificates,
    backups,
    orders,
    invoices,
    transactions,
    tickets,
    activities,
    sessions: [
      {
        id: "sess_current",
        device: "Windows Workstation",
        browser: "Chrome 131",
        ipAddress: "105.235.132.18",
        lastActivity: "Active now",
        current: true,
      },
      {
        id: "sess_mobile",
        device: "iPhone 15 Pro",
        browser: "Safari Mobile",
        ipAddress: "154.121.44.91",
        lastActivity: "2 hours ago",
        current: false,
      },
    ],
    securityEvents: [
      {
        id: "sec_1",
        event: "Signed in via password",
        ipAddress: "105.235.132.18",
        location: "Algiers, DZ",
        createdAt: isoTimestampOffset(-1),
      },
      {
        id: "sec_2",
        event: "API session refreshed",
        ipAddress: "154.121.44.91",
        location: "Algiers, DZ",
        createdAt: isoTimestampOffset(-26),
      },
    ],
  };
}

function buildEmptySnapshot(
  userId: string,
  fullName: string,
  email: string,
  phone: string
): PortalSnapshot {
  return {
    user: buildDefaultProfile(userId, fullName, email, phone),
    domains: [],
    dnsRecords: [],
    hosting: [],
    vps: [],
    mailboxes: [],
    databases: [],
    sslCertificates: [],
    backups: [],
    orders: [],
    invoices: [],
    transactions: [],
    tickets: [],
    activities: [],
    sessions: [
      {
        id: "sess_current",
        device: "Current Browser",
        browser: "Web Session",
        ipAddress: "127.0.0.1",
        lastActivity: "Active now",
        current: true,
      },
    ],
    securityEvents: [
      {
        id: "sec_1",
        event: "Account created",
        ipAddress: "127.0.0.1",
        location: "Algeria",
        createdAt: new Date().toISOString(),
      },
    ],
  };
}

async function readPortalDb(): Promise<PortalDb> {
  try {
    const raw = await fs.readFile(PORTAL_FILE, "utf8");
    return JSON.parse(raw) as PortalDb;
  } catch {
    return {};
  }
}

async function writePortalDb(db: PortalDb): Promise<void> {
  await fs.mkdir(DATA_DIR, { recursive: true });
  await fs.writeFile(PORTAL_FILE, JSON.stringify(db, null, 2), "utf8");
}

export async function getFullPortalSnapshot(
  userId: string,
  email: string
): Promise<PortalSnapshot> {
  const db = await readPortalDb();
  let snap = db[userId];

  if (!snap) {
    const user = await findUserById(userId);
    const fullName = user?.fullName ?? "Virtanis Client";
    const phone = user?.phone ?? "+213 560 00 00 00";
    snap =
      userId === "usr_demo_virtanis"
        ? buildDemoSnapshot(userId, fullName, email, phone)
        : buildEmptySnapshot(userId, fullName, email, phone);
    db[userId] = snap;
    await writePortalDb(db);
  }

  // Merge any live checkout orders/tickets stored in virtanis-db.json
  const legacy = await getUserPortalData(userId, email);
  const existingOrderIds = new Set(snap.orders.map((o) => o.orderId));
  const mergedOrders = [...snap.orders];
  for (const o of legacy.orders) {
    if (!existingOrderIds.has(o.orderId)) {
      mergedOrders.unshift({
        orderId: o.orderId,
        userId,
        product: `${o.planName} (${o.domainName})`,
        category: o.category === "vps" ? "VPS" : "Web Hosting",
        domainName: o.domainName,
        amountDzd: o.totalAmountDzd,
        paymentMethod: o.paymentMethod,
        paymentStatus: o.status === "paid" ? "Paid" : "Review",
        status: o.status === "paid" ? "Active" : "Payment Review",
        invoiceId: `inv_${o.orderId}`,
        createdAt: o.createdAt.slice(0, 10),
        steps: [
          { label: "Order placed", completed: true },
          { label: "Payment verification", completed: o.status === "paid" },
          { label: "Provisioning", completed: o.status === "paid" },
        ],
      });
    }
  }

  const existingTicketIds = new Set(snap.tickets.map((t) => t.id));
  const mergedTickets = [...snap.tickets];
  for (const t of legacy.tickets) {
    if (!existingTicketIds.has(t.id)) {
      mergedTickets.unshift({
        id: t.id,
        ticketNumber: `TKT-${t.id.slice(-4).toUpperCase()}`,
        userId,
        subject: t.subject,
        department: "Technical Support",
        priority: "Normal",
        status: t.status === "answered" ? "Answered" : "Open",
        createdAt: t.createdAt,
        updatedAt: t.createdAt,
        replies: [
          {
            id: `rep_${t.id}`,
            authorName: snap.user.fullName,
            authorRole: "customer",
            message: t.message,
            createdAt: t.createdAt,
          },
        ],
      });
    }
  }

  return {
    ...snap,
    orders: mergedOrders,
    tickets: mergedTickets,
  };
}

export async function mutatePortalSnapshot(
  userId: string,
  email: string,
  updater: (snap: PortalSnapshot) => PortalSnapshot | Promise<PortalSnapshot>
): Promise<PortalSnapshot> {
  const current = await getFullPortalSnapshot(userId, email);
  const updated = await updater(current);
  const db = await readPortalDb();
  db[userId] = updated;
  await writePortalDb(db);
  return updated;
}

export function addActivity(
  snap: PortalSnapshot,
  type: ActivityEvent["type"],
  title: string,
  detail: string
): ActivityEvent[] {
  const event: ActivityEvent = {
    id: `act_${crypto.randomBytes(4).toString("hex")}`,
    userId: snap.user.id,
    type,
    title,
    detail,
    createdAt: new Date().toISOString(),
  };
  return [event, ...snap.activities].slice(0, 25);
}

export function validateDnsRecordInput(input: {
  type: DnsRecordType;
  name: string;
  value: string;
  ttl: number;
  priority?: number;
}): string | null {
  const allowed: DnsRecordType[] = ["A", "AAAA", "CNAME", "MX", "TXT", "SRV", "CAA"];
  if (!allowed.includes(input.type)) return "Unsupported DNS record type.";
  if (!input.name.trim()) return "Record host/name is required.";
  if (!input.value.trim()) return "Record value is required.";
  if (input.ttl < 60 || input.ttl > 86400) return "TTL must be between 60 and 86400 seconds.";
  if (input.type === "A" && !/^(?:\d{1,3}\.){3}\d{1,3}$/.test(input.value.trim())) {
    return "A record value must be a valid IPv4 address.";
  }
  if ((input.type === "MX" || input.type === "SRV") && (input.priority === undefined || input.priority < 0)) {
    return `${input.type} record requires a valid non-negative priority.`;
  }
  return null;
}

export function makePortalTicket(input: {
  userId: string;
  authorName: string;
  subject: string;
  department: TicketDepartment;
  relatedService?: string;
  priority: TicketPriority;
  message: string;
  attachmentName?: string;
}): TicketRecord {
  const now = new Date().toISOString();
  return {
    id: `tkt_${crypto.randomBytes(5).toString("hex")}`,
    ticketNumber: `TKT-${Math.floor(5000 + Math.random() * 4999)}`,
    userId: input.userId,
    subject: input.subject.trim(),
    department: input.department,
    relatedService: input.relatedService?.trim() || undefined,
    priority: input.priority,
    status: "Open",
    createdAt: now,
    updatedAt: now,
    replies: [
      {
        id: `rep_${crypto.randomBytes(4).toString("hex")}`,
        authorName: input.authorName,
        authorRole: "customer",
        message: input.message.trim(),
        attachmentName: input.attachmentName?.trim() || undefined,
        createdAt: now,
      },
    ],
  };
}
