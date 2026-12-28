export type EmailTemplateKey =
  | 'welcome'
  | 'email_verification'
  | 'password_reset'
  | 'order_confirmation'
  | 'payment_confirmation'
  | 'payment_rejection'
  | 'invoice_generated'
  | 'hosting_activated'
  | 'hosting_provisioning_failed'
  | 'domain_registered'
  | 'domain_renewal_reminder'
  | 'hosting_renewal_reminder'
  | 'service_suspended'
  | 'service_reactivated'
  | 'ssl_notification'
  | 'backup_restore_notification'
  | 'support_ticket_created'
  | 'support_ticket_reply'
  | 'refund_confirmation';

export type EmailLocale = 'en' | 'fr' | 'bilingual';

interface TemplateCopy {
  eyebrowEn: string;
  eyebrowFr: string;
  subjectEn: string;
  subjectFr: string;
  headingEn: string;
  headingFr: string;
  bodyEn: string;
  bodyFr: string;
}

function esc(value: unknown): string {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function buildCopy(
  key: EmailTemplateKey,
  vars: Record<string, unknown>,
): TemplateCopy {
  const name = esc(vars.customerName || 'Client');
  const domain = esc(vars.domainOrHost || vars.domainName || 'your service');
  const service = esc(vars.serviceName || vars.planName || 'Hosting Service');
  const orderId = esc(vars.orderId || '');
  const invoiceNumber = esc(vars.invoiceNumber || '');
  const amount = Number(vars.amountDzd ?? 0).toLocaleString('en-US');
  const ticketNumber = esc(vars.ticketNumber || '');
  const subjectText = esc(vars.subject || '');
  const reason = esc(vars.reason || '');
  const dateStr = esc(vars.date || vars.expiresAt || vars.renewsAt || '');
  const link = esc(vars.url || 'https://virtanis.net/dashboard');

  switch (key) {
    case 'welcome':
      return {
        eyebrowEn: 'WELCOME',
        eyebrowFr: 'BIENVENUE',
        subjectEn: 'Welcome to Virtanis Hosting',
        subjectFr: 'Bienvenue chez Virtanis Hosting',
        headingEn: `Welcome, ${name}`,
        headingFr: `Bienvenue, ${name}`,
        bodyEn: `<p>Your Virtanis Hosting client account is ready. Access your services, domains, and DZD billing from your dashboard.</p>`,
        bodyFr: `<p>Votre compte client Virtanis Hosting est prêt. Accédez à vos services, domaines et facturation en DZD depuis votre tableau de bord.</p>`,
      };
    case 'email_verification':
      return {
        eyebrowEn: 'EMAIL VERIFICATION',
        eyebrowFr: 'VÉRIFICATION EMAIL',
        subjectEn: 'Verify your Virtanis Hosting email address',
        subjectFr: 'Vérifiez votre adresse e-mail Virtanis Hosting',
        headingEn: 'Confirm your email address',
        headingFr: 'Confirmez votre adresse e-mail',
        bodyEn: `<p>Hello ${name}, please verify your email using this link: <a href="${link}" style="color:#ef4444;">Verify Email</a></p>`,
        bodyFr: `<p>Bonjour ${name}, veuillez vérifier votre adresse e-mail via ce lien : <a href="${link}" style="color:#ef4444;">Vérifier l'e-mail</a></p>`,
      };
    case 'password_reset':
      return {
        eyebrowEn: 'SECURITY',
        eyebrowFr: 'SÉCURITÉ',
        subjectEn: 'Reset your Virtanis Hosting password',
        subjectFr: 'Réinitialisez votre mot de passe Virtanis Hosting',
        headingEn: 'Password Reset Request',
        headingFr: 'Demande de réinitialisation du mot de passe',
        bodyEn: `<p>Hello ${name}, click the link below to set a new password: <a href="${link}" style="color:#ef4444;">Reset Password</a></p>`,
        bodyFr: `<p>Bonjour ${name}, cliquez sur le lien ci-dessous pour définir un nouveau mot de passe : <a href="${link}" style="color:#ef4444;">Réinitialiser le mot de passe</a></p>`,
      };
    case 'order_confirmation':
      return {
        eyebrowEn: 'ORDER CONFIRMATION',
        eyebrowFr: 'CONFIRMATION DE COMMANDE',
        subjectEn: `Order Received — ${orderId}`,
        subjectFr: `Commande reçue — ${orderId}`,
        headingEn: `Order ${orderId} confirmed`,
        headingFr: `Commande ${orderId} confirmée`,
        bodyEn: `<p>Thank you ${name}. We received your order for <strong>${service}</strong> (${domain}) totaling <strong>${amount} DA</strong>.</p>`,
        bodyFr: `<p>Merci ${name}. Nous avons bien reçu votre commande pour <strong>${service}</strong> (${domain}) d'un montant de <strong>${amount} DA</strong>.</p>`,
      };
    case 'payment_confirmation':
      return {
        eyebrowEn: 'PAYMENT CONFIRMED',
        eyebrowFr: 'PAIEMENT CONFIRMÉ',
        subjectEn: `Payment Confirmed — ${invoiceNumber || orderId}`,
        subjectFr: `Paiement confirmé — ${invoiceNumber || orderId}`,
        headingEn: 'Payment Received',
        headingFr: 'Paiement reçu',
        bodyEn: `<p>Hello ${name}, your payment of <strong>${amount} DA</strong> for <strong>${invoiceNumber || orderId}</strong> has been confirmed.</p>`,
        bodyFr: `<p>Bonjour ${name}, votre paiement de <strong>${amount} DA</strong> pour <strong>${invoiceNumber || orderId}</strong> a été confirmé.</p>`,
      };
    case 'payment_rejection':
      return {
        eyebrowEn: 'PAYMENT REJECTED',
        eyebrowFr: 'PAIEMENT REFUSÉ',
        subjectEn: `Payment Verification Failed — ${orderId}`,
        subjectFr: `Échec de vérification du paiement — ${orderId}`,
        headingEn: 'Payment Could Not Be Verified',
        headingFr: 'Le paiement n’a pas pu être vérifié',
        bodyEn: `<p>Hello ${name}, your payment proof for <strong>${orderId}</strong> was rejected. ${reason ? `Reason: ${reason}` : ''}</p>`,
        bodyFr: `<p>Bonjour ${name}, votre justificatif de paiement pour <strong>${orderId}</strong> a été refusé. ${reason ? `Motif : ${reason}` : ''}</p>`,
      };
    case 'invoice_generated':
      return {
        eyebrowEn: 'INVOICE GENERATED',
        eyebrowFr: 'FACTURE GÉNÉRÉE',
        subjectEn: `New Invoice ${invoiceNumber} — ${amount} DA`,
        subjectFr: `Nouvelle facture ${invoiceNumber} — ${amount} DA`,
        headingEn: `Invoice ${invoiceNumber}`,
        headingFr: `Facture ${invoiceNumber}`,
        bodyEn: `<p>Hello ${name}, invoice <strong>${invoiceNumber}</strong> for <strong>${amount} DA</strong> (due ${dateStr}) is ready in your client portal.</p>`,
        bodyFr: `<p>Bonjour ${name}, la facture <strong>${invoiceNumber}</strong> de <strong>${amount} DA</strong> (échéance ${dateStr}) est disponible dans votre espace client.</p>`,
      };
    case 'hosting_activated':
      return {
        eyebrowEn: 'HOSTING ACTIVATED',
        eyebrowFr: 'HÉBERGEMENT ACTIVÉ',
        subjectEn: `Your service ${service} is active (${domain})`,
        subjectFr: `Votre service ${service} est actif (${domain})`,
        headingEn: 'Hosting Service Activated',
        headingFr: 'Service d’hébergement activé',
        bodyEn: `<p>Hello ${name}, your <strong>${service}</strong> service for <strong>${domain}</strong> is provisioned and ready in your dashboard.</p>`,
        bodyFr: `<p>Bonjour ${name}, votre service <strong>${service}</strong> pour <strong>${domain}</strong> est activé et prêt dans votre tableau de bord.</p>`,
      };
    case 'hosting_provisioning_failed':
      return {
        eyebrowEn: 'PROVISIONING ALERT',
        eyebrowFr: 'ALERTE DE PROVISIONNEMENT',
        subjectEn: `Provisioning delayed for ${domain}`,
        subjectFr: `Provisionnement retardé pour ${domain}`,
        headingEn: 'Provisioning Requires Attention',
        headingFr: 'Le provisionnement nécessite une attention',
        bodyEn: `<p>Hello ${name}, automated provisioning for <strong>${domain}</strong> (${orderId}) encountered an issue: ${reason}. Our team has been notified.</p>`,
        bodyFr: `<p>Bonjour ${name}, le provisionnement automatique de <strong>${domain}</strong> (${orderId}) a rencontré un incident : ${reason}. Notre équipe est informée.</p>`,
      };
    case 'domain_registered':
      return {
        eyebrowEn: 'DOMAIN REGISTERED',
        eyebrowFr: 'DOMAINE ENREGISTRÉ',
        subjectEn: `Domain Registered — ${domain}`,
        subjectFr: `Domaine enregistré — ${domain}`,
        headingEn: `${domain} is registered`,
        headingFr: `${domain} est enregistré`,
        bodyEn: `<p>Hello ${name}, your domain <strong>${domain}</strong> has been registered${dateStr ? ` and expires on ${dateStr}` : ''}.</p>`,
        bodyFr: `<p>Bonjour ${name}, votre domaine <strong>${domain}</strong> a été enregistré${dateStr ? ` et expire le ${dateStr}` : ''}.</p>`,
      };
    case 'domain_renewal_reminder':
      return {
        eyebrowEn: 'DOMAIN RENEWAL',
        eyebrowFr: 'RENOUVELLEMENT DE DOMAINE',
        subjectEn: `Domain Renewal Reminder — ${domain}`,
        subjectFr: `Rappel de renouvellement — ${domain}`,
        headingEn: `${domain} expires on ${dateStr}`,
        headingFr: `${domain} expire le ${dateStr}`,
        bodyEn: `<p>Hello ${name}, please renew <strong>${domain}</strong> (${amount} DA) before <strong>${dateStr}</strong> to avoid interruption.</p>`,
        bodyFr: `<p>Bonjour ${name}, veuillez renouveler <strong>${domain}</strong> (${amount} DA) avant le <strong>${dateStr}</strong> pour éviter toute interruption.</p>`,
      };
    case 'hosting_renewal_reminder':
      return {
        eyebrowEn: 'SERVICE RENEWAL',
        eyebrowFr: 'RENOUVELLEMENT DE SERVICE',
        subjectEn: `Renewal Reminder — ${service} (${domain})`,
        subjectFr: `Rappel de renouvellement — ${service} (${domain})`,
        headingEn: `Upcoming Renewal on ${dateStr}`,
        headingFr: `Renouvellement prévu le ${dateStr}`,
        bodyEn: `<p>Hello ${name}, your <strong>${service}</strong> (${domain}) renews on <strong>${dateStr}</strong> (${amount} DA).</p>`,
        bodyFr: `<p>Bonjour ${name}, votre service <strong>${service}</strong> (${domain}) arrive à échéance le <strong>${dateStr}</strong> (${amount} DA).</p>`,
      };
    case 'service_suspended':
      return {
        eyebrowEn: 'SERVICE SUSPENDED',
        eyebrowFr: 'SERVICE SUSPENDU',
        subjectEn: `Service Suspended — ${domain}`,
        subjectFr: `Service suspendu — ${domain}`,
        headingEn: `${domain} has been suspended`,
        headingFr: `${domain} a été suspendu`,
        bodyEn: `<p>Hello ${name}, your service <strong>${service}</strong> (${domain}) was suspended. ${reason ? `Reason: ${reason}.` : ''} Settle any pending invoice to restore access.</p>`,
        bodyFr: `<p>Bonjour ${name}, votre service <strong>${service}</strong> (${domain}) a été suspendu. ${reason ? `Motif : ${reason}.` : ''} Réglez la facture en attente pour rétablir l'accès.</p>`,
      };
    case 'service_reactivated':
      return {
        eyebrowEn: 'SERVICE REACTIVATED',
        eyebrowFr: 'SERVICE RÉACTIVÉ',
        subjectEn: `Service Reactivated — ${domain}`,
        subjectFr: `Service réactivé — ${domain}`,
        headingEn: `${domain} is active again`,
        headingFr: `${domain} est de nouveau actif`,
        bodyEn: `<p>Hello ${name}, your service <strong>${service}</strong> (${domain}) has been restored and is now active.</p>`,
        bodyFr: `<p>Bonjour ${name}, votre service <strong>${service}</strong> (${domain}) a été rétabli et est désormais actif.</p>`,
      };
    case 'ssl_notification':
      return {
        eyebrowEn: 'SSL CERTIFICATE',
        eyebrowFr: 'CERTIFICAT SSL',
        subjectEn: `SSL Certificate Update — ${domain}`,
        subjectFr: `Mise à jour SSL — ${domain}`,
        headingEn: `SSL Status for ${domain}`,
        headingFr: `Statut SSL pour ${domain}`,
        bodyEn: `<p>Hello ${name}, SSL certificate status for <strong>${domain}</strong>: ${reason || 'Active / Valid'}.</p>`,
        bodyFr: `<p>Bonjour ${name}, statut du certificat SSL pour <strong>${domain}</strong> : ${reason || 'Actif / Valide'}.</p>`,
      };
    case 'backup_restore_notification':
      return {
        eyebrowEn: 'BACKUP RESTORE',
        eyebrowFr: 'RESTAURATION DE SAUVEGARDE',
        subjectEn: `Backup Restore Update — ${domain}`,
        subjectFr: `Restauration de sauvegarde — ${domain}`,
        headingEn: `Backup Restore for ${domain}`,
        headingFr: `Restauration pour ${domain}`,
        bodyEn: `<p>Hello ${name}, backup restore status for <strong>${domain}</strong>: ${reason || 'Completed'}.</p>`,
        bodyFr: `<p>Bonjour ${name}, statut de restauration de sauvegarde pour <strong>${domain}</strong> : ${reason || 'Terminée'}.</p>`,
      };
    case 'support_ticket_created':
      return {
        eyebrowEn: 'SUPPORT TICKET',
        eyebrowFr: 'TICKET DE SUPPORT',
        subjectEn: `Ticket Created [#${ticketNumber}] ${subjectText}`,
        subjectFr: `Ticket créé [#${ticketNumber}] ${subjectText}`,
        headingEn: `Ticket #${ticketNumber} Opened`,
        headingFr: `Ticket #${ticketNumber} ouvert`,
        bodyEn: `<p>Hello ${name}, our support team received your ticket <strong>#${ticketNumber}</strong> (${subjectText}) and will respond shortly.</p>`,
        bodyFr: `<p>Bonjour ${name}, notre équipe support a bien reçu votre ticket <strong>#${ticketNumber}</strong> (${subjectText}) et vous répondra rapidement.</p>`,
      };
    case 'support_ticket_reply':
      return {
        eyebrowEn: 'SUPPORT REPLY',
        eyebrowFr: 'RÉPONSE DU SUPPORT',
        subjectEn: `New Reply on Ticket [#${ticketNumber}]`,
        subjectFr: `Nouvelle réponse sur le ticket [#${ticketNumber}]`,
        headingEn: `Update on Ticket #${ticketNumber}`,
        headingFr: `Mise à jour du ticket #${ticketNumber}`,
        bodyEn: `<p>Hello ${name}, a new reply has been posted on ticket <strong>#${ticketNumber}</strong> (${subjectText}). View it in your client portal.</p>`,
        bodyFr: `<p>Bonjour ${name}, une nouvelle réponse a été ajoutée au ticket <strong>#${ticketNumber}</strong> (${subjectText}). Consultez-la dans votre espace client.</p>`,
      };
    case 'refund_confirmation':
      return {
        eyebrowEn: 'REFUND CONFIRMED',
        eyebrowFr: 'REMBOURSEMENT CONFIRMÉ',
        subjectEn: `Refund Confirmed — ${orderId || invoiceNumber}`,
        subjectFr: `Remboursement confirmé — ${orderId || invoiceNumber}`,
        headingEn: 'Refund Processed',
        headingFr: 'Remboursement effectué',
        bodyEn: `<p>Hello ${name}, a refund of <strong>${amount} DA</strong> for <strong>${orderId || invoiceNumber}</strong> has been confirmed.</p>`,
        bodyFr: `<p>Bonjour ${name}, un remboursement de <strong>${amount} DA</strong> pour <strong>${orderId || invoiceNumber}</strong> a été confirmé.</p>`,
      };
  }
}

export function renderBilingualEmail(
  key: EmailTemplateKey,
  vars: Record<string, unknown>,
  locale: EmailLocale = 'bilingual',
): { subject: string; html: string } {
  const c = buildCopy(key, vars);

  if (locale === 'en') {
    return {
      subject: c.subjectEn,
      html: `
        <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;max-width:600px;">
          <p style="color:#ef4444;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">${c.eyebrowEn}</p>
          <h1 style="margin:0 0 14px;font-size:21px;color:#ffffff;">${c.headingEn}</h1>
          <div style="color:#d4d4d8;font-size:14px;line-height:1.6;">${c.bodyEn}</div>
          <hr style="border:none;border-top:1px solid #262626;margin:20px 0;" />
          <p style="color:#71717a;font-size:11px;margin:0;">Virtanis Hosting — https://virtanis.net</p>
        </div>
      `,
    };
  }

  if (locale === 'fr') {
    return {
      subject: c.subjectFr,
      html: `
        <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;max-width:600px;">
          <p style="color:#ef4444;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 8px;">${c.eyebrowFr}</p>
          <h1 style="margin:0 0 14px;font-size:21px;color:#ffffff;">${c.headingFr}</h1>
          <div style="color:#d4d4d8;font-size:14px;line-height:1.6;">${c.bodyFr}</div>
          <hr style="border:none;border-top:1px solid #262626;margin:20px 0;" />
          <p style="color:#71717a;font-size:11px;margin:0;">Virtanis Hosting — https://virtanis.net</p>
        </div>
      `,
    };
  }

  return {
    subject: `${c.subjectEn} / ${c.subjectFr}`,
    html: `
      <div style="background:#050505;color:#ffffff;padding:28px;font-family:Arial,sans-serif;border-radius:12px;max-width:600px;">
        <p style="color:#ef4444;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">${c.eyebrowEn} • EN</p>
        <h1 style="margin:0 0 10px;font-size:20px;color:#ffffff;">${c.headingEn}</h1>
        <div style="color:#d4d4d8;font-size:14px;line-height:1.6;">${c.bodyEn}</div>
        <hr style="border:none;border-top:1px solid #262626;margin:20px 0;" />
        <p style="color:#ef4444;font-size:11px;font-weight:700;letter-spacing:2px;text-transform:uppercase;margin:0 0 6px;">${c.eyebrowFr} • FR</p>
        <h2 style="margin:0 0 10px;font-size:18px;color:#ffffff;">${c.headingFr}</h2>
        <div style="color:#d4d4d8;font-size:14px;line-height:1.6;">${c.bodyFr}</div>
        <hr style="border:none;border-top:1px solid #262626;margin:20px 0;" />
        <p style="color:#71717a;font-size:11px;margin:0;">Virtanis Hosting — https://virtanis.net • DZD Billing &amp; Algerian Cloud Infrastructure</p>
      </div>
    `,
  };
}
