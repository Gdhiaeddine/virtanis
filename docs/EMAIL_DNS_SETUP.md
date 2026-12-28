# Transactional Email DNS Configuration (Brevo)

Virtanis Hosting sends transactional emails via **Brevo** (`BREVO_API_KEY`, `BREVO_FROM_EMAIL`).
Before enabling production sending on `virtanis.net`, configure and verify the following DNS records:

| Record | Host / Name | Type | Value |
| --- | --- | --- | --- |
| **SPF** | `@` (`virtanis.net`) | `TXT` | `v=spf1 include:spf.brevo.com ~all` |
| **DKIM** | `mail._domainkey.virtanis.net` | `TXT` | `v=DKIM1; k=rsa; p=<BREVO_DOMAIN_PUBLIC_KEY>` |
| **DMARC** | `_dmarc.virtanis.net` | `TXT` | `v=DMARC1; p=quarantine; rua=mailto:dmarc@virtanis.net; adkim=r; aspf=r` |

You can verify live DNS propagation from the Admin Portal under **Automation -> Notification Templates -> Verify Email DNS (SPF / DKIM / DMARC)**.
