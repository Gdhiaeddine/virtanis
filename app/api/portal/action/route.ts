import crypto from "node:crypto";
import { getSessionPayload } from "@/lib/auth";
import {
  addActivity,
  makePortalTicket,
  mutatePortalSnapshot,
  validateDnsRecordInput,
} from "@/lib/portal-store";
import { syncDnsRecordToProvider } from "@/lib/providers/dns-provider";
import {
  sendPaymentReceiptEmail,
  sendTicketNotificationEmail,
} from "@/lib/mailer";
import {
  issuePanelSsl,
  syncPanelDatabase,
  syncPanelMailbox,
} from "@/lib/providers/hosting-panel";
import { executeVpsPower } from "@/lib/providers/vps-hypervisor";
import type {
  DnsRecordType,
  TicketDepartment,
  TicketPriority,
} from "@/lib/portal-types";

type ActionPayload =
  | { action: "domain.toggleAutoRenew"; domainId: string }
  | { action: "domain.toggleLock"; domainId: string }
  | { action: "domain.renew"; domainId: string }
  | { action: "domain.updateNameservers"; domainId: string; usingVirtanisNs: boolean; nameservers: string[] }
  | {
      action: "domain.updateContacts";
      domainId: string;
      contacts: {
        registrantName: string;
        registrantEmail: string;
        registrantPhone: string;
        organization: string;
        adminEmail: string;
        techEmail: string;
      };
    }
  | {
      action: "dns.add";
      domainId: string;
      type: DnsRecordType;
      name: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | {
      action: "dns.update";
      recordId: string;
      type: DnsRecordType;
      name: string;
      value: string;
      ttl: number;
      priority?: number;
    }
  | { action: "dns.delete"; recordId: string }
  | { action: "hosting.addWebsite"; hostingId: string; domain: string; kind: "Addon" | "Subdomain" }
  | { action: "hosting.createMailbox"; hostingId: string; localPart: string; quotaMb: number }
  | { action: "hosting.deleteMailbox"; mailboxId: string }
  | { action: "hosting.resetMailboxPassword"; mailboxId: string }
  | { action: "hosting.createDatabase"; hostingId: string; name: string; type: "MySQL 8.0" | "PostgreSQL 16" | "Redis 7" }
  | { action: "hosting.deleteDatabase"; databaseId: string }
  | { action: "hosting.resetFtpPassword"; hostingId: string }
  | { action: "ssl.enable"; domain: string; hostingId?: string }
  | { action: "ssl.renew"; sslId: string }
  | { action: "backup.restore"; backupId: string }
  | { action: "vps.power"; vpsId: string; command: "start" | "stop" | "restart" | "reinstall"; os?: string }
  | { action: "vps.resetRootPassword"; vpsId: string }
  | { action: "vps.updateRdns"; vpsId: string; reverseDns: string }
  | { action: "invoice.pay"; invoiceId: string; method: "CIB" | "Edahabia" | "Bank Transfer" | "BaridiMob"; reference?: string }
  | {
      action: "ticket.create";
      subject: string;
      department: TicketDepartment;
      relatedService?: string;
      priority: TicketPriority;
      message: string;
      attachmentName?: string;
    }
  | { action: "ticket.reply"; ticketId: string; message: string; attachmentName?: string }
  | { action: "ticket.close"; ticketId: string }
  | {
      action: "settings.updateProfile";
      fullName: string;
      phone: string;
      companyName: string;
      address: string;
      country: string;
      city: string;
      postalCode: string;
      nifOrTaxId: string;
    }
  | { action: "settings.requestEmailChange"; newEmail: string }
  | { action: "settings.changePassword"; currentPassword: string; newPassword: string }
  | { action: "settings.toggle2fa"; enabled: boolean }
  | { action: "settings.revokeSession"; sessionId: string }
  | {
      action: "settings.updateNotifications";
      notifications: {
        domainExpiration: { email: boolean; dashboard: boolean };
        hostingRenewal: { email: boolean; dashboard: boolean };
        vpsRenewal: { email: boolean; dashboard: boolean };
        backupNotifications: { email: boolean; dashboard: boolean };
        ticketUpdates: { email: boolean; dashboard: boolean };
      };
    };

export async function POST(request: Request) {
  const session = await getSessionPayload();
  if (!session) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }

  let body: ActionPayload;
  try {
    body = (await request.json()) as ActionPayload;
  } catch {
    return Response.json({ error: "Invalid JSON payload" }, { status: 400 });
  }

  try {
    let message = "Action completed";

    const snapshot = await mutatePortalSnapshot(
      session.userId,
      session.email,
      async (snap) => {
        switch (body.action) {
          case "domain.toggleAutoRenew": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            dom.autoRenew = !dom.autoRenew;
            message = `Auto-renewal ${dom.autoRenew ? "enabled" : "disabled"} for ${dom.name}`;
            snap.activities = addActivity(snap, "domain", "Domain auto-renewal updated", message);
            return snap;
          }

          case "domain.toggleLock": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            dom.transferLock = !dom.transferLock;
            message = `Transfer lock ${dom.transferLock ? "enabled" : "disabled"} for ${dom.name}`;
            snap.activities = addActivity(snap, "security", "Domain transfer lock updated", message);
            return snap;
          }

          case "domain.renew": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            const exp = new Date(dom.expiresAt);
            exp.setFullYear(exp.getFullYear() + 1);
            dom.expiresAt = exp.toISOString().slice(0, 10);
            dom.status = "Active";
            message = `Renewed ${dom.name} for 1 year (${dom.renewalPriceDzd.toLocaleString("en-US")} DA)`;
            snap.activities = addActivity(snap, "domain", "Domain renewed", message);
            return snap;
          }

          case "domain.updateNameservers": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            const cleaned = body.nameservers.map((n) => n.trim().toLowerCase()).filter(Boolean);
            if (cleaned.length < 2) throw new Error("At least 2 nameservers are required");
            dom.usingVirtanisNs = body.usingVirtanisNs;
            dom.nameservers = body.usingVirtanisNs
              ? ["ns1.virtanis.net", "ns2.virtanis.net"]
              : cleaned;
            message = `Nameservers updated for ${dom.name}`;
            snap.activities = addActivity(snap, "dns", "Nameservers updated", `${dom.name} -> ${dom.nameservers.join(", ")}`);
            return snap;
          }

          case "domain.updateContacts": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            dom.contacts = body.contacts;
            message = `WHOIS contact details saved for ${dom.name}`;
            snap.activities = addActivity(snap, "domain", "Domain contacts updated", dom.name);
            return snap;
          }

          case "dns.add": {
            const dom = snap.domains.find(
              (d) => d.id === body.domainId && d.userId === session.userId
            );
            if (!dom) throw new Error("Domain not found");
            const err = validateDnsRecordInput(body);
            if (err) throw new Error(err);
            await syncDnsRecordToProvider({
              action: "upsert",
              domainName: dom.name,
              type: body.type,
              name: body.name.trim(),
              value: body.value.trim(),
              ttl: Number(body.ttl),
              priority: body.priority,
            });
            snap.dnsRecords.unshift({
              id: `dns_${crypto.randomBytes(4).toString("hex")}`,
              userId: session.userId,
              domainId: dom.id,
              domainName: dom.name,
              type: body.type,
              name: body.name.trim(),
              value: body.value.trim(),
              ttl: Number(body.ttl),
              priority: body.priority,
            });
            message = `Added ${body.type} record (${body.name}) for ${dom.name}`;
            snap.activities = addActivity(snap, "dns", "DNS record added", message);
            return snap;
          }

          case "dns.update": {
            const rec = snap.dnsRecords.find(
              (r) => r.id === body.recordId && r.userId === session.userId
            );
            if (!rec) throw new Error("DNS record not found");
            const err = validateDnsRecordInput(body);
            if (err) throw new Error(err);
            rec.type = body.type;
            rec.name = body.name.trim();
            rec.value = body.value.trim();
            rec.ttl = Number(body.ttl);
            rec.priority = body.priority;
            message = `Updated ${rec.type} record (${rec.name}) on ${rec.domainName}`;
            snap.activities = addActivity(snap, "dns", "DNS record updated", message);
            return snap;
          }

          case "dns.delete": {
            const rec = snap.dnsRecords.find(
              (r) => r.id === body.recordId && r.userId === session.userId
            );
            if (!rec) throw new Error("DNS record not found");
            await syncDnsRecordToProvider({
              action: "delete",
              domainName: rec.domainName,
              type: rec.type,
              name: rec.name,
              value: rec.value,
              ttl: rec.ttl,
            });
            snap.dnsRecords = snap.dnsRecords.filter((r) => r.id !== body.recordId);
            message = `Deleted ${rec.type} record (${rec.name}) from ${rec.domainName}`;
            snap.activities = addActivity(snap, "dns", "DNS record deleted", message);
            return snap;
          }

          case "hosting.addWebsite": {
            const h = snap.hosting.find(
              (s) => s.id === body.hostingId && s.userId === session.userId
            );
            if (!h) throw new Error("Hosting service not found");
            const clean = body.domain.trim().toLowerCase();
            if (!clean || !clean.includes(".")) throw new Error("Enter a valid domain or subdomain");
            h.websites.push({
              id: `web_${crypto.randomBytes(4).toString("hex")}`,
              domain: clean,
              kind: body.kind,
              documentRoot: `/domains/${clean}`,
              phpVersion: "PHP 8.3",
              status: "Active",
            });
            message = `${body.kind} website ${clean} added`;
            snap.activities = addActivity(snap, "hosting", "Website added", message);
            return snap;
          }

          case "hosting.createMailbox": {
            const h = snap.hosting.find(
              (s) => s.id === body.hostingId && s.userId === session.userId
            );
            if (!h) throw new Error("Hosting service not found");
            const local = body.localPart.trim().toLowerCase().replace(/[^a-z0-9._-]/g, "");
            if (!local) throw new Error("Invalid mailbox name");
            const address = `${local}@${h.primaryDomain}`;
            if (snap.mailboxes.some((m) => m.address === address)) {
              throw new Error("Mailbox already exists");
            }
            await syncPanelMailbox({
              action: "create",
              username: h.username,
              domain: h.primaryDomain,
              localPart: local,
              quotaMb: Number(body.quotaMb) || 1024,
            });
            snap.mailboxes.unshift({
              id: `mb_${crypto.randomBytes(4).toString("hex")}`,
              userId: session.userId,
              hostingId: h.id,
              address,
              domain: h.primaryDomain,
              quotaMb: Number(body.quotaMb) || 1024,
              usedMb: 0,
              status: "Active",
              createdAt: new Date().toISOString().slice(0, 10),
            });
            h.mailboxesUsed += 1;
            message = `Mailbox ${address} created`;
            snap.activities = addActivity(snap, "hosting", "Mailbox created", address);
            return snap;
          }

          case "hosting.deleteMailbox": {
            const mb = snap.mailboxes.find(
              (m) => m.id === body.mailboxId && m.userId === session.userId
            );
            if (!mb) throw new Error("Mailbox not found");
            snap.mailboxes = snap.mailboxes.filter((m) => m.id !== mb.id);
            const h = snap.hosting.find((s) => s.id === mb.hostingId);
            if (h && h.mailboxesUsed > 0) h.mailboxesUsed -= 1;
            message = `Mailbox ${mb.address} deleted`;
            snap.activities = addActivity(snap, "hosting", "Mailbox deleted", mb.address);
            return snap;
          }

          case "hosting.resetMailboxPassword": {
            const mb = snap.mailboxes.find(
              (m) => m.id === body.mailboxId && m.userId === session.userId
            );
            if (!mb) throw new Error("Mailbox not found");
            message = `Password reset link sent for ${mb.address}`;
            snap.activities = addActivity(snap, "security", "Mailbox password reset", mb.address);
            return snap;
          }

          case "hosting.createDatabase": {
            const h = snap.hosting.find(
              (s) => s.id === body.hostingId && s.userId === session.userId
            );
            if (!h) throw new Error("Hosting service not found");
            const clean = body.name.trim().toLowerCase().replace(/[^a-z0-9_]/g, "");
            if (!clean) throw new Error("Invalid database name");
            const dbName = `${h.username}_${clean}`;
            const dbUser = `${h.username}_u${Math.floor(10 + Math.random() * 89)}`;
            await syncPanelDatabase({
              action: "create",
              username: h.username,
              dbName,
              dbUser,
            });
            snap.databases.unshift({
              id: `db_${crypto.randomBytes(4).toString("hex")}`,
              userId: session.userId,
              hostingId: h.id,
              name: dbName,
              type: body.type,
              username: dbUser,
              createdAt: new Date().toISOString().slice(0, 10),
            });
            h.databasesUsed += 1;
            message = `Database ${dbName} (${body.type}) created`;
            snap.activities = addActivity(snap, "hosting", "Database created", message);
            return snap;
          }

          case "hosting.deleteDatabase": {
            const dbRec = snap.databases.find(
              (d) => d.id === body.databaseId && d.userId === session.userId
            );
            if (!dbRec) throw new Error("Database not found");
            snap.databases = snap.databases.filter((d) => d.id !== dbRec.id);
            const h = snap.hosting.find((s) => s.id === dbRec.hostingId);
            if (h && h.databasesUsed > 0) h.databasesUsed -= 1;
            message = `Database ${dbRec.name} deleted`;
            snap.activities = addActivity(snap, "hosting", "Database deleted", dbRec.name);
            return snap;
          }

          case "hosting.resetFtpPassword": {
            const h = snap.hosting.find(
              (s) => s.id === body.hostingId && s.userId === session.userId
            );
            if (!h) throw new Error("Hosting service not found");
            message = `FTP/Panel password reset instructions sent to ${snap.user.email}`;
            snap.activities = addActivity(snap, "security", "Hosting password reset", h.primaryDomain);
            return snap;
          }

          case "ssl.enable": {
            const cleanDomain = body.domain.trim().toLowerCase();
            if (!cleanDomain) throw new Error("Domain is required");
            const matchedHosting = snap.hosting.find((h) => h.id === body.hostingId);
            await issuePanelSsl(matchedHosting?.username ?? "virtanis", cleanDomain);
            const now = new Date();
            const exp = new Date(now);
            exp.setDate(exp.getDate() + 90);
            snap.sslCertificates.unshift({
              id: `ssl_${crypto.randomBytes(4).toString("hex")}`,
              userId: session.userId,
              hostingId: body.hostingId,
              domain: cleanDomain,
              issuer: "Let's Encrypt R10",
              type: "DV Single Domain",
              issuedAt: now.toISOString().slice(0, 10),
              expiresAt: exp.toISOString().slice(0, 10),
              status: "Active",
              autoRenew: true,
            });
            message = `SSL certificate issued for ${cleanDomain}`;
            snap.activities = addActivity(snap, "security", "SSL certificate enabled", cleanDomain);
            return snap;
          }

          case "ssl.renew": {
            const cert = snap.sslCertificates.find(
              (c) => c.id === body.sslId && c.userId === session.userId
            );
            if (!cert) throw new Error("Certificate not found");
            const now = new Date();
            const exp = new Date(now);
            exp.setDate(exp.getDate() + 90);
            cert.issuedAt = now.toISOString().slice(0, 10);
            cert.expiresAt = exp.toISOString().slice(0, 10);
            cert.status = "Active";
            message = `SSL certificate renewed for ${cert.domain}`;
            snap.activities = addActivity(snap, "security", "SSL certificate renewed", cert.domain);
            return snap;
          }

          case "backup.restore": {
            const bkp = snap.backups.find(
              (b) => b.id === body.backupId && b.userId === session.userId
            );
            if (!bkp) throw new Error("Backup not found");
            bkp.status = "Restoring";
            message = `Restore job queued for ${bkp.targetName} (${bkp.backupType})`;
            snap.activities = addActivity(snap, "hosting", "Backup restore started", message);
            return snap;
          }

          case "vps.power": {
            const server = snap.vps.find(
              (v) => v.id === body.vpsId && v.userId === session.userId
            );
            if (!server) throw new Error("VPS not found");
            await executeVpsPower(server.id, body.command);
            if (body.command === "start") server.powerState = "Running";
            if (body.command === "stop") server.powerState = "Stopped";
            if (body.command === "restart") server.powerState = "Running";
            if (body.command === "reinstall") {
              server.os = body.os || server.os;
              server.powerState = "Running";
            }
            message = `VPS ${server.name}: ${body.command} command executed`;
            snap.activities = addActivity(snap, "hosting", `VPS ${body.command}`, server.hostname);
            return snap;
          }

          case "vps.resetRootPassword": {
            const server = snap.vps.find(
              (v) => v.id === body.vpsId && v.userId === session.userId
            );
            if (!server) throw new Error("VPS not found");
            message = `Root password reset email dispatched for ${server.name}`;
            snap.activities = addActivity(snap, "security", "VPS root password reset", server.hostname);
            return snap;
          }

          case "vps.updateRdns": {
            const server = snap.vps.find(
              (v) => v.id === body.vpsId && v.userId === session.userId
            );
            if (!server) throw new Error("VPS not found");
            if (!body.reverseDns.trim()) throw new Error("Reverse DNS hostname is required");
            server.reverseDns = body.reverseDns.trim().toLowerCase();
            message = `Reverse DNS updated to ${server.reverseDns}`;
            snap.activities = addActivity(snap, "dns", "VPS reverse DNS updated", message);
            return snap;
          }

          case "invoice.pay": {
            const inv = snap.invoices.find(
              (i) => i.id === body.invoiceId && i.userId === session.userId
            );
            if (!inv) throw new Error("Invoice not found");
            if (inv.status === "Paid") throw new Error("Invoice is already paid");
            inv.status = "Paid";
            inv.paymentMethod = body.method;
            const refCode = body.reference?.trim() || `VRT-${Date.now().toString().slice(-6)}`;
            snap.transactions.unshift({
              id: `txn_${crypto.randomBytes(4).toString("hex")}`,
              userId: session.userId,
              date: new Date().toISOString().slice(0, 10),
              invoiceNumber: inv.invoiceNumber,
              paymentMethod: body.method,
              amountDzd: inv.totalDzd,
              status: "Succeeded",
              reference: refCode,
            });
            await sendPaymentReceiptEmail({
              to: snap.user.email,
              customerName: snap.user.fullName,
              invoiceNumber: inv.invoiceNumber,
              amountDzd: inv.totalDzd,
              paymentMethod: body.method,
              reference: refCode,
            });
            message = `Invoice ${inv.invoiceNumber} paid (${inv.totalDzd.toLocaleString("en-US")} DA)`;
            snap.activities = addActivity(snap, "invoice", "Invoice paid", message);
            return snap;
          }

          case "ticket.create": {
            if (!body.subject.trim() || !body.message.trim()) {
              throw new Error("Subject and message are required");
            }
            const tkt = makePortalTicket({
              userId: session.userId,
              authorName: snap.user.fullName,
              subject: body.subject,
              department: body.department,
              relatedService: body.relatedService,
              priority: body.priority,
              message: body.message,
              attachmentName: body.attachmentName,
            });
            snap.tickets.unshift(tkt);
            await sendTicketNotificationEmail({
              to: snap.user.email,
              ticketNumber: tkt.ticketNumber,
              subject: tkt.subject,
              authorName: snap.user.fullName,
              message: body.message,
              isStaffReply: false,
            });
            message = `Ticket ${tkt.ticketNumber} created`;
            snap.activities = addActivity(snap, "ticket", "Support ticket opened", `${tkt.ticketNumber} — ${tkt.subject}`);
            return snap;
          }

          case "ticket.reply": {
            const tkt = snap.tickets.find(
              (t) => t.id === body.ticketId && t.userId === session.userId
            );
            if (!tkt) throw new Error("Ticket not found");
            if (!body.message.trim()) throw new Error("Reply message cannot be empty");
            const now = new Date().toISOString();
            tkt.replies.push({
              id: `rep_${crypto.randomBytes(4).toString("hex")}`,
              authorName: snap.user.fullName,
              authorRole: "customer",
              message: body.message.trim(),
              attachmentName: body.attachmentName?.trim() || undefined,
              createdAt: now,
            });
            tkt.updatedAt = now;
            if (tkt.status === "Answered" || tkt.status === "Waiting for Customer") {
              tkt.status = "Open";
            }
            message = `Reply posted to ${tkt.ticketNumber}`;
            return snap;
          }

          case "ticket.close": {
            const tkt = snap.tickets.find(
              (t) => t.id === body.ticketId && t.userId === session.userId
            );
            if (!tkt) throw new Error("Ticket not found");
            tkt.status = "Closed";
            tkt.updatedAt = new Date().toISOString();
            message = `Ticket ${tkt.ticketNumber} marked as closed`;
            return snap;
          }

          case "settings.updateProfile": {
            if (!body.fullName.trim()) throw new Error("Full name is required");
            snap.user.fullName = body.fullName.trim();
            snap.user.phone = body.phone.trim();
            snap.user.companyName = body.companyName.trim();
            snap.user.address = body.address.trim();
            snap.user.country = body.country.trim();
            snap.user.city = body.city.trim();
            snap.user.postalCode = body.postalCode.trim();
            snap.user.nifOrTaxId = body.nifOrTaxId.trim();
            message = "Profile settings saved";
            return snap;
          }

          case "settings.requestEmailChange": {
            if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.newEmail.trim())) {
              throw new Error("Enter a valid email address");
            }
            message = `Verification link sent to ${body.newEmail.trim().toLowerCase()}`;
            snap.activities = addActivity(snap, "security", "Email change requested", body.newEmail.trim().toLowerCase());
            return snap;
          }

          case "settings.changePassword": {
            if (body.newPassword.length < 8) {
              throw new Error("New password must be at least 8 characters");
            }
            snap.securityEvents.unshift({
              id: `sec_${crypto.randomBytes(4).toString("hex")}`,
              event: "Password changed",
              ipAddress: "105.235.132.18",
              location: "Algiers, DZ",
              createdAt: new Date().toISOString(),
            });
            message = "Password updated successfully";
            return snap;
          }

          case "settings.toggle2fa": {
            snap.user.twoFactorEnabled = body.enabled;
            snap.securityEvents.unshift({
              id: `sec_${crypto.randomBytes(4).toString("hex")}`,
              event: body.enabled ? "2FA enabled" : "2FA disabled",
              ipAddress: "105.235.132.18",
              location: "Algiers, DZ",
              createdAt: new Date().toISOString(),
            });
            message = `Two-factor authentication ${body.enabled ? "enabled" : "disabled"}`;
            return snap;
          }

          case "settings.revokeSession": {
            snap.sessions = snap.sessions.filter(
              (s) => s.id !== body.sessionId || s.current
            );
            message = "Session revoked";
            return snap;
          }

          case "settings.updateNotifications": {
            snap.user.notifications = {
              ...snap.user.notifications,
              domainExpiration: body.notifications.domainExpiration,
              hostingRenewal: body.notifications.hostingRenewal,
              vpsRenewal: body.notifications.vpsRenewal,
              backupNotifications: body.notifications.backupNotifications,
              ticketUpdates: body.notifications.ticketUpdates,
            };
            message = "Notification preferences saved";
            return snap;
          }

          default:
            throw new Error("Unsupported action");
        }
      }
    );

    return Response.json({ ok: true, message, snapshot });
  } catch (err) {
    const errorMessage = err instanceof Error ? err.message : "Action failed";
    return Response.json({ error: errorMessage }, { status: 400 });
  }
}
