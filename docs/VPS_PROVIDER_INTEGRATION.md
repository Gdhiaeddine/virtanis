# VPS Provider Integration & Qualification Guide

## 1. Selected VPS Infrastructure Providers

Virtanis Hosting supports two VPS infrastructure providers through the `IVpsHypervisor` adapter contract:

1. **Hetzner Cloud (`hetzner`) — Primary External Cloud VPS Provider**
   - **API:** Hetzner Cloud REST API v1 (`https://api.hetzner.cloud/v1`)
   - **Auth:** Bearer API Token (`HETZNER_API_TOKEN` or `ProviderCredential.api_token`)
   - **Resale Permissions:** Permitted under Hetzner Cloud commercial terms; Virtanis bills customers in DZD as merchant of record.
2. **Proxmox VE (`proxmox`) — Dedicated / Local KVM Hypervisor**
   - **API:** Proxmox VE REST API v2 (`/api2/json/nodes/{node}/qemu`)
   - **Auth:** API Token (`PROXMOX_TOKEN_ID`, `PROXMOX_TOKEN_SECRET`)

When neither provider is configured, the system runs in `sandbox` mode (`isConfigured: false`) and **hides all operational VPS controls** in the client dashboard.

---

## 2. Operational & Technical Capabilities

| Capability | Hetzner Cloud | Proxmox VE | Sandbox (Unconfigured) |
| --- | --- | --- | --- |
| **Available Locations** | `fsn1` (Falkenstein), `nbg1` (Nuremberg), `hel1` (Helsinki), `ash` (Ashburn), `sin` (Singapore) | `dz-alg-pve01` (Algiers DC-1) | None |
| **Supported OS Images** | `ubuntu-24.04`, `ubuntu-22.04`, `debian-12`, `rocky-9` | `l26` (Ubuntu/Debian/Rocky cloud-init templates) | None |
| **IP Allocation** | Dynamic primary IPv4 + `/64` IPv6 assigned by Hetzner API on creation | Static IP pool / DHCP bridge on node | None |
| **Backup Options** | Provider automated backups (`backups: true`, +20% upstream cost, 7-day retention) | Node-level vzdump snapshots | Disabled |
| **Bandwidth Limits** | 20 TB/month included on EU nodes (1–2 TB on US/SG); overage billed per TB | Node port/monthly quota per plan | None |
| **Console Access** | WebSocket VNC/Serial via `POST /servers/{id}/actions/request_console` | VNC proxy ticket via `POST /nodes/{node}/qemu/{vmid}/vncproxy` | Disabled |
| **OS Reinstall** | `POST /servers/{id}/actions/rebuild` | Template re-clone / cloud-init rebuild | Disabled |
| **Monitoring** | `GET /servers/{id}/metrics` (CPU, Disk I/O, Network) | `GET /nodes/{node}/qemu/{vmid}/status/current` | Disabled |

---

## 3. Abuse & Suspension Policy

- **Abuse Handling:** Upstream abuse notices (spam, DDoS, port scanning, copyright) are escalated to `abuse@virtanis.net` and logged in `AuditLogEntry` / `ServiceEvent`.
- **Enforcement:** Confirmed abuse or unpaid invoices past `AdminSetting.gracePeriodDays` trigger automated VPS suspension (`shutdown` / `poweroff`) via `SuspensionProcessor` without immediate deletion, preserving customer data for recovery or forensic review.
