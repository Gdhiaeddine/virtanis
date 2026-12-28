# Phase 15 — Algerian Legal, Commercial & Operational Readiness

> **IMPORTANT LEGAL NOTICE:**  
> This document is an operational readiness framework prepared for **Virtanis** prior to public launch in Algeria. **All legal, tax, regulatory, and commercial items below MUST be reviewed and validated by qualified Algerian legal and accounting counsel (avocat / expert-comptable) before public launch or commercial activation.**

---

## 1. Business Registration Requirements (Algeria)

Before accepting commercial payments or issuing official invoices in Algeria, the operating entity must hold valid, active registrations:

| Requirement | Authority | Purpose / Verification | Status / Placeholder |
|---|---|---|---|
| **Registre du Commerce (RC)** | CNRC (Centre National du Registre du Commerce) | Legal authorization to operate (e.g., EURL, SARL, SPA, or eligible Auto-entrepreneur card where applicable) with appropriate NAE activity codes covering web hosting, cloud/IT services, and software/domain services | `[RC_NUMBER]` — Verify exact CNRC activity codes |
| **NIF (Numéro d'Identification Fiscale)** | DGI (Direction Générale des Impôts) | Tax identification number required on all invoices and payment gateway onboarding | `[NIF_NUMBER]` |
| **NIS (Numéro d'Identification Statistique)** | ONS (Office National des Statistiques) | Statistical identifier required on official Algerian commercial invoices | `[NIS_NUMBER]` |
| **ART (Article d'Imposition)** | DGI / Recette des Impôts | Local tax office article number required on invoices | `[ART_NUMBER]` |
| **Bank Account (RIB / CCP)** | Algerian Commercial Bank / Algérie Poste | Dedicated business bank account for Chargily settlements and bank transfers | `[BANK_RIB]` |

---

## 2. Tax & Accounting Obligations

- **Currency:** All domestic commercial transactions and invoices must be denominated in **Algerian Dinars (DZD)** in compliance with Algerian foreign exchange and commercial regulations.
- **TVA (Value-Added Tax):** Verify applicability of the standard **19% TVA** rate (or applicable regime such as IFU vs. Réel) with the company's accountant, and configure invoice tax rules in Admin → System Settings.
- **Direct Taxes (IBS / IRG / IFU):** Maintain monthly/annual tax declarations (G50 / G12) per the entity's tax regime under the current Algerian Finance Law (*Loi de Finances*).
- **Mandatory Invoice Mentions:** Every generated invoice in Virtanis must include:
  - Legal entity name, legal form, and registered address
  - RC, NIF, NIS, and ART numbers
  - Sequential, non-gapped invoice number and issue date
  - Customer name/company, address, and (for B2B) customer NIF/RC
  - Itemized service description, period, unit price (HT), TVA (if applicable), and total (TTC) in DZD
- **Accounting Retention:** Retain all invoices, payment receipts, bank statements, and credit notes for the statutory **10-year** period under Algerian Commercial Code (*Code de Commerce*).

---

## 3. Payment Provider Requirements

### 3.1 Chargily Pay / SATIM (CIB & Edahabia)
- **Merchant Verification:** Submit RC, NIF, NIS, ART, legal representative ID, and business RIB to Chargily / SATIM for live API activation.
- **Mandatory Public Pages:** Payment gateways require publicly accessible links on the storefront/checkout before approval:
  - Terms and Conditions (`/legal#terms`)
  - Cancellation & Refund Policy (`/legal#refund`)
  - Privacy Policy (`/legal#privacy`)
  - Clear Company Contact Information (email, phone, physical location in Algeria)
- **Technical Controls:**
  - Verify webhook HMAC signatures on every payment callback (`/api/payments/chargily/webhook`).
  - Handle duplicate webhooks idempotently and reconcile pending payments via the scheduled reconciliation job.
  - Refunds and failed transactions must be logged in the audit trail.

### 3.2 Manual Payments (BaridiMob / CCP / Bank Transfer)
- Require customers to submit transaction reference and payment proof.
- Admin staff must verify actual bank/CCP credit before approving the order in **Admin → Orders & Billing**.
- Rejections must record a reason and trigger the bilingual payment-rejection notification.

---

## 4. Domain Reseller & `.dz` Registry Obligations

### 4.1 International gTLDs / ccTLDs (Upstream Reseller)
- **ICANN Flow-Down Terms:** Customers registering gTLDs (`.com`, `.net`, `.org`, etc.) must accept upstream registrar terms, ICANN Registrant Rights and Responsibilities, and UDRP/URS dispute policies.
- **Contact Accuracy & Verification:** Registrant email and contact data must be accurate; unverified WHOIS contact emails may result in registry suspension within 15 days.
- **Renewal, Grace & Redemption:** Clearly disclose expiration dates, renewal grace periods, redemption fees, and transfer lock / EPP Auth Code procedures.

### 4.2 `.dz` Registry Requirements (NIC.DZ / CERIST)
- **Registry Authority:** `.dz` domains are governed by **NIC.DZ (CERIST)** under Algerian domain naming rules.
- **Eligibility & Documentation:**
  - `.dz` registrations typically require proof of Algerian legal presence (e.g., valid RC for `.com.dz` / `.dz`, association approval for `.org.dz`, or trademark/INAPI certificate) and a valid local administrative contact.
  - Virtanis must **not** promise instant automated `.dz` provisioning unless directly integrated with an accredited NIC.DZ registrar workflow; manual verification and document collection may be required.
- **DNS Pre-Delegation:** Nameservers for `.dz` domains must be properly configured and authoritative for the zone before NIC.DZ delegates the domain.
- **Transfers & Modifications:** `.dz` ownership transfers, nameserver changes, and renewals follow NIC.DZ administrative procedures and timelines.

---

## 5. Pre-Publication Legal & Operational Checklist

- [ ] Qualified Algerian legal counsel has reviewed all 11 policies in `docs/LEGAL_POLICIES.md` and `/legal` (EN & FR).
- [ ] Qualified Algerian accountant/tax advisor has confirmed TVA/IFU/IBS settings and DZD invoice format.
- [ ] Real company legal name, address, RC, NIF, NIS, and ART numbers are populated in environment/settings and public legal mentions.
- [ ] Chargily Pay live merchant account is approved and webhook secret is stored in production secrets manager.
- [ ] Domain reseller agreement and NIC.DZ `.dz` handling workflow are verified.
- [ ] Abuse contact email (`abuse@...`) and support contact channels are monitored.
- [ ] Privacy & data retention rules (Law No. 18-07 / ANPDP notifications if required) are confirmed with counsel.
