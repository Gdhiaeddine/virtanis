# Application Monitoring Setup (Uptime Kuma / Better Stack)

Virtanis Hosting exposes Kubernetes-style and external-uptime probes under `/api/health`:

- `GET /api/health/live` — Process liveness
- `GET /api/health/ready` — Readiness (`database`, `redis`, `worker` heartbeat + BullMQ queues, `providers`)
- `GET /api/health` — Full dependency check (`database`, `redis`, `worker`, `providers`, `email`, `webhook`)
- `GET /api/status` — Public status feed consumed by the status page

## Monitored Targets

Import [`docs/uptime-kuma-monitors.json`](./uptime-kuma-monitors.json) into **Uptime Kuma** (or configure equivalent HTTP + JSON-path assertions in **Better Stack**):

1. **Public Website:** `GET https://virtanis.net/`
2. **Client Portal:** `GET https://virtanis.net/dashboard`
3. **Admin Portal:** `GET https://virtanis.net/admin`
4. **API Health:** `GET https://api.virtanis.net/api/health` (`$.status == "ok"`)
5. **Database Connectivity:** `$.details.database.status == "up"`
6. **Redis Connectivity:** `$.details.redis.status == "up"`
7. **Background Worker Health:** `$.details.worker.workerProcessAlive == true` (populated by `worker.ts` writing `virtanis:worker:heartbeat` every 30s with 90s TTL)
8. **Payment Webhook Endpoint:** `$.details.webhook.status == "up"` (`/api/webhooks/chargily`)
9. **Email Provider Availability:** `$.details.email.status == "up"` (Brevo `/v3/account` probe)
10. **Provider API Connectivity:** `$.details.providers.status == "up"` + background `provider-health-check-sweep` every 5 minutes

## Environment Variables

- `UPTIME_KUMA_URL` — Optional Uptime Kuma base URL (updates `/api/status` telemetry source attribution)
