"use client";

import Link from "next/link";
import { AlertTriangle, Mail, MapPin, Phone, Scale, ShieldCheck } from "lucide-react";
import siteData from "../data/site.json";
import type { Locale } from "../data/translations";

interface PolicySection {
  id: string;
  titleEn: string;
  titleFr: string;
  bodyEn: string[];
  bodyFr: string[];
}

const POLICY_SECTIONS: PolicySection[] = [
  {
    id: "terms",
    titleEn: "1. Terms and Conditions (CGU / CGV)",
    titleFr: "1. Conditions Générales d'Utilisation et de Vente (CGU / CGV)",
    bodyEn: [
      "These Terms govern access to the Virtanis website, client portal, web hosting, KVM VPS, DNS, SSL, email, and domain services.",
      "Customers must be at least 18 years old or a legally registered entity capable of contracting under Algerian law. All domestic prices are billed in Algerian Dinars (DZD).",
      "Services are provisioned only after confirmed payment (Chargily CIB/Edahabia or verified BaridiMob/Bank Transfer). Disputes are governed by the laws of the People's Democratic Republic of Algeria.",
    ],
    bodyFr: [
      "Les présentes conditions régissent l'accès au site Virtanis, au portail client et aux services d'hébergement web, VPS KVM, DNS, SSL, messagerie et noms de domaine.",
      "Le client doit être âgé d'au moins 18 ans ou représenter une entité légalement enregistrée selon le droit algérien. Tous les tarifs nationaux sont facturés en Dinars Algériens (DZD).",
      "Les services sont activés après confirmation du paiement (Chargily CIB/Edahabia ou virement/BaridiMob vérifié). Tout litige est régi par le droit algérien.",
    ],
  },
  {
    id: "privacy",
    titleEn: "2. Privacy Policy",
    titleFr: "2. Politique de Confidentialité",
    bodyEn: [
      "Prepared with reference to Algerian Law No. 18-07 on the protection of personal data. We collect only data required for account management, billing/invoicing, domain registration (WHOIS/NIC.DZ), support, and security logging.",
      "Personal data is never sold and is shared only with essential payment, infrastructure, or domain registry partners, or competent Algerian authorities when legally required.",
      "You may request access, correction, or deletion of your personal data, subject to mandatory 10-year Algerian commercial and tax retention obligations.",
    ],
    bodyFr: [
      "Établie en référence à la Loi algérienne n° 18-07 relative à la protection des données à caractère personnel. Nous collectons uniquement les données nécessaires à la gestion du compte, la facturation, l'enregistrement de domaines (WHOIS/NIC.DZ), le support et la sécurité.",
      "Vos données ne sont jamais vendues et ne sont partagées qu'avec les partenaires techniques/paiement/registres indispensables ou les autorités algériennes compétentes sur réquisition légale.",
      "Vous disposez d'un droit d'accès, de rectification et de suppression, sous réserve de l'obligation légale de conservation comptable de 10 ans.",
    ],
  },
  {
    id: "aup",
    titleEn: "3. Acceptable-Use Policy (AUP)",
    titleFr: "3. Politique d'Utilisation Acceptable (AUP)",
    bodyEn: [
      "Customers may not use Virtanis services for illegal content under Algerian law, phishing, malware distribution, DDoS attacks, port scanning, unsolicited bulk email (spam), open mail relays, or cryptocurrency mining on shared resources.",
      "Violations may result in immediate traffic filtering, account suspension, or termination to protect infrastructure integrity.",
    ],
    bodyFr: [
      "Il est strictement interdit d'utiliser les services Virtanis pour des contenus illicites au regard du droit algérien, l'hameçonnage, la diffusion de logiciels malveillants, les attaques DDoS, le scan de ports, l'envoi de spam ou le minage de cryptomonnaies sur ressources mutualisées.",
      "Tout manquement peut entraîner un filtrage immédiat, une suspension ou une résiliation pour préserver la sécurité de l'infrastructure.",
    ],
  },
  {
    id: "hosting-agreement",
    titleEn: "4. Hosting Service Agreement",
    titleFr: "4. Contrat de Service d'Hébergement",
    bodyEn: [
      "Web hosting and VPS plans are delivered with the CPU, RAM, disk, bandwidth, database, and email quotas defined on the selected package.",
      "Customers remain responsible for maintaining strong credentials, securing their own applications/CMS installations, and keeping independent local copies of critical data.",
    ],
    bodyFr: [
      "Les offres d'hébergement web et VPS sont fournies selon les quotas CPU, RAM, disque, bande passante, bases de données et messagerie du forfait choisi.",
      "Le client demeure responsable de la sécurité de ses identifiants, de la mise à jour de ses applications/CMS et de la conservation de sauvegardes locales indépendantes.",
    ],
  },
  {
    id: "domains",
    titleEn: "5. Domain Registration & Renewal Policy",
    titleFr: "5. Politique d'Enregistrement et de Renouvellement de Domaines",
    bodyEn: [
      "Virtanis operates as a domain reseller for international TLDs and facilitates .dz registrations subject to NIC.DZ (CERIST) eligibility, local entity documentation (e.g., RC), and DNS pre-delegation checks.",
      "Automated renewal reminders are sent at 30, 15, 7, 3 days, and on expiration. Domain expiration is managed separately from hosting; late renewals may incur registry redemption fees. Domain registrations and renewals are non-refundable once submitted to the registry.",
    ],
    bodyFr: [
      "Virtanis agit en tant que revendeur de domaines internationaux et accompagne l'enregistrement .dz conformément aux règles d'éligibilité NIC.DZ (CERIST), pièces justificatives (ex. RC) et vérifications DNS.",
      "Des rappels automatiques sont envoyés à 30, 15, 7, 3 jours et à l'échéance. L'expiration des domaines est gérée séparément de l'hébergement ; un renouvellement tardif peut entraîner des frais de rédemption. Les enregistrements et renouvellements sont non remboursables une fois soumis au registre.",
    ],
  },
  {
    id: "refund",
    titleEn: "6. Cancellation & Refund Policy",
    titleFr: "6. Politique d'Annulation et de Remboursement",
    bodyEn: [
      "Customers can submit cancellation requests from the Client Portal prior to the next renewal date to stop recurring billing.",
      "Domain registrations/renewals, issued SSL certificates, setup fees, and accounts suspended for AUP abuse are non-refundable. Approved refunds are returned via the original payment method (Chargily CIB/Edahabia or bank/CCP transfer) or account credit.",
    ],
    bodyFr: [
      "Le client peut demander l'annulation depuis le Portail Client avant la prochaine date d'échéance pour stopper le renouvellement récurrent.",
      "Les domaines, certificats SSL émis, frais d'installation et comptes suspendus pour abus sont non remboursables. Les remboursements approuvés sont effectués via le moyen de paiement d'origine (Chargily CIB/Edahabia ou virement/CCP) ou en avoir.",
    ],
  },
  {
    id: "suspension",
    titleEn: "7. Service Suspension Policy",
    titleFr: "7. Politique de Suspension de Service",
    bodyEn: [
      "Expired services enter a configured grace period with advance reminders before suspension; accounts are not terminated immediately upon expiration.",
      "Services suspended for non-payment are reactivated automatically or promptly once the overdue invoice is confirmed paid. Immediate suspension may occur for active security abuse or lawful authority orders.",
    ],
    bodyFr: [
      "Les services expirés entrent dans une période de grâce configurée avec rappels préalables avant suspension ; les comptes ne sont jamais supprimés immédiatement à l'expiration.",
      "Les services suspendus pour impayé sont réactivés dès confirmation du règlement de la facture. Une suspension immédiate peut intervenir en cas d'attaque active ou d'injonction légale.",
    ],
  },
  {
    id: "abuse",
    titleEn: "8. Abuse & Spam Handling Policy",
    titleFr: "8. Politique de Gestion des Abus et du Spam",
    bodyEn: [
      `Suspected abuse, phishing, copyright infringement, or spam originating from Virtanis infrastructure should be reported to ${siteData.contact.email} with full technical evidence (headers, URLs, timestamps).`,
      "Confirmed abuse cases trigger prompt investigation, customer notification where appropriate, and isolation of offending workloads.",
    ],
    bodyFr: [
      `Tout abus présumé (hameçonnage, spam, atteinte aux droits ou attaque) provenant de l'infrastructure Virtanis doit être signalé à ${siteData.contact.email} avec les preuves techniques (en-têtes, URL, horodatage).`,
      "Les signalements confirmés font l'objet d'une investigation rapide et de mesures d'isolation des services concernés.",
    ],
  },
  {
    id: "data-retention",
    titleEn: "9. Data Protection & Retention Policy",
    titleFr: "9. Politique de Protection et de Conservation des Données",
    bodyEn: [
      "Invoices and payment records are retained for 10 years as required by Algerian commercial law. Application database backups and customer hosting backups are managed independently.",
      "Security and audit logs redact plaintext passwords, payment secrets, API keys, and session tokens.",
    ],
    bodyFr: [
      "Les factures et pièces comptables sont conservées pendant 10 ans conformément au Code de commerce algérien. Les sauvegardes de la plateforme et celles de l'hébergement client sont gérées séparément.",
      "Les journaux de sécurité et d'audit excluent systématiquement les mots de passe, secrets de paiement, clés API et jetons de session.",
    ],
  },
  {
    id: "support",
    titleEn: "10. Support Policy",
    titleFr: "10. Politique de Support Technique",
    bodyEn: [
      `Technical and billing support is available through the Client Portal ticket system, email (${siteData.contact.email}), and phone (${siteData.contact.phone}).`,
      "Support covers platform uptime, provisioning, DNS/SSL guidance, and billing; custom application development or third-party code debugging is outside standard scope.",
    ],
    bodyFr: [
      `Le support technique et commercial est accessible via les tickets du Portail Client, par e-mail (${siteData.contact.email}) et par téléphone (${siteData.contact.phone}).`,
      "Le support couvre la disponibilité de la plateforme, le provisionnement, l'assistance DNS/SSL et la facturation ; le développement applicatif sur mesure reste hors périmètre standard.",
    ],
  },
  {
    id: "sla",
    titleEn: "11. Service Availability & Limitation Statements",
    titleFr: "11. Déclaration de Disponibilité et Limitations de Service",
    bodyEn: [
      "Virtanis targets 99.9% monthly infrastructure availability, excluding announced maintenance windows and force majeure events.",
      "VPS operational controls (console, OS reinstall, snapshots) are displayed only when supported by the connected infrastructure provider. Aggregate liability is limited to fees paid for the affected billing period to the extent permitted by Algerian law.",
    ],
    bodyFr: [
      "Virtanis vise une disponibilité mensuelle de 99,9 % de son infrastructure, hors maintenances planifiées et cas de force majeure.",
      "Les contrôles VPS avancés (console, réinstallation OS, instantanés) ne sont affichés que s'ils sont supportés par le fournisseur connecté. La responsabilité totale est limitée aux montants payés pour la période concernée dans les limites du droit algérien.",
    ],
  },
];

export default function LegalContent({ locale = "en" }: { locale?: Locale }) {
  const isFr = locale === "fr";

  return (
    <main className="min-h-screen bg-[#060913] text-slate-100">
      <div className="mx-auto max-w-5xl px-6 py-16">
        <div className="mb-8 flex flex-wrap items-center justify-between gap-4 border-b border-white/10 pb-6">
          <div>
            <p className="mb-2 inline-flex items-center gap-2 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-3 py-1 text-xs font-medium text-emerald-300">
              <Scale className="h-3.5 w-3.5" />
              {isFr ? "Conformité & Politiques Légales" : "Legal & Commercial Policies"}
            </p>
            <h1 className="text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {isFr
                ? "Mentions Légales & Politiques de Service Virtanis"
                : "Virtanis Legal & Commercial Policies"}
            </h1>
          </div>

          <div className="flex items-center gap-3 text-sm">
            <Link
              href={isFr ? "/legal" : "/fr/legal"}
              className="rounded-lg border border-white/15 bg-white/5 px-3 py-1.5 text-slate-200 transition hover:bg-white/10"
            >
              {isFr ? "English Version" : "Version Française"}
            </Link>
            <Link
              href={isFr ? "/fr" : "/"}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-slate-300 transition hover:bg-white/5"
            >
              {isFr ? "Accueil" : "Home"}
            </Link>
          </div>
        </div>

        <div className="mb-8 rounded-xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-400" />
            <p>
              {isFr
                ? "Avis de pré-lancement : Tous les documents légaux et politiques commerciales doivent être validés par un conseil juridique algérien qualifié avec les numéros définitifs (RC, NIF, NIS, ART) avant publication commerciale."
                : "Pre-launch notice: All legal documents and commercial policies must be reviewed against applicable Algerian requirements and populated with verified registration numbers (RC, NIF, NIS, ART) before public launch."}
            </p>
          </div>
        </div>

        <section className="mb-10 rounded-xl border border-white/10 bg-white/[0.03] p-6">
          <h2 className="mb-4 flex items-center gap-2 text-lg font-semibold text-white">
            <ShieldCheck className="h-5 w-5 text-emerald-400" />
            {isFr ? "Coordonnées de l'Entreprise" : "Company Contact Information"}
          </h2>
          <div className="grid gap-4 text-sm text-slate-300 sm:grid-cols-3">
            <div className="flex items-center gap-2.5">
              <MapPin className="h-4 w-4 text-emerald-400" />
              <span>{siteData.contact.location}</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Mail className="h-4 w-4 text-emerald-400" />
              <a href={`mailto:${siteData.contact.email}`} className="hover:text-white">
                {siteData.contact.email}
              </a>
            </div>
            <div className="flex items-center gap-2.5">
              <Phone className="h-4 w-4 text-emerald-400" />
              <a
                href={`tel:${siteData.contact.phone.replace(/\s+/g, "")}`}
                className="hover:text-white"
              >
                {siteData.contact.phone}
              </a>
            </div>
          </div>
          <p className="mt-4 text-xs text-slate-400">
            {isFr
              ? "Identifiants légaux (à compléter après validation finale) : RC [RC_NUMBER] • NIF [NIF_NUMBER] • NIS [NIS_NUMBER] • ART [ART_NUMBER]"
              : "Legal registration placeholders (to be finalized prior to launch): RC [RC_NUMBER] • NIF [NIF_NUMBER] • NIS [NIS_NUMBER] • ART [ART_NUMBER]"}
          </p>
        </section>

        <nav className="mb-10 flex flex-wrap gap-2">
          {POLICY_SECTIONS.map((sec) => (
            <a
              key={sec.id}
              href={`#${sec.id}`}
              className="rounded-lg border border-white/10 bg-white/[0.03] px-3 py-1.5 text-xs text-slate-300 transition hover:border-emerald-500/40 hover:text-white"
            >
              {isFr ? sec.titleFr : sec.titleEn}
            </a>
          ))}
        </nav>

        <div className="space-y-6">
          {POLICY_SECTIONS.map((sec) => (
            <section
              key={sec.id}
              id={sec.id}
              className="scroll-mt-8 rounded-xl border border-white/10 bg-white/[0.02] p-6"
            >
              <h2 className="mb-3 text-xl font-semibold text-white">
                {isFr ? sec.titleFr : sec.titleEn}
              </h2>
              <div className="space-y-2.5 text-sm leading-relaxed text-slate-300">
                {(isFr ? sec.bodyFr : sec.bodyEn).map((para, idx) => (
                  <p key={idx}>{para}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </div>
    </main>
  );
}
