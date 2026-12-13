# Virtanis - Production Secrets Management

## Overview

This document describes how production secrets are managed securely for the Virtanis platform. **No secrets are ever committed to source control.** All secrets are injected at runtime from a secrets manager.

## Architecture

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│   CI/CD         │────▶│  Secrets Manager │────▶│  Runtime Env    │
│  Pipeline       │     │  (Vault/AWS/Azure│     │  (Process)      │
└─────────────────┘     │   /GCP)          │     └─────────────────┘
                        └──────────────────┘
```

Secrets are **never written to disk** or logged. They exist only in the process environment memory.

## Supported Secrets Managers

| Provider | Authentication | Use Case |
|----------|----------------|----------|
| **HashiCorp Vault** | OIDC / Token | Self-hosted, maximum control |
| **AWS Secrets Manager** | IAM Role / OIDC | AWS-native deployments |
| **Azure Key Vault** | Managed Identity / SP | Azure-native deployments |
| **GCP Secret Manager** | Workload Identity | GCP-native deployments |

## Secret Categories

### Critical (Required for App Start)

| Secret | Description | Rotation |
|--------|-------------|----------|
| `DATABASE_URL` | PostgreSQL connection string | Quarterly |
| `APP_SECRET` | Session cookie signing (32+ chars) | Quarterly |
| `SESSION_SECRET` | Session backup signing (32+ chars) | Quarterly |
| `CHARGILY_API_KEY` | Payment gateway API key | On compromise |
| `CHARGILY_WEBHOOK_SECRET` | Webhook signature verification | On compromise |
| `CHARGILY_MODE` | Must be `live` in production | N/A |
| `CRON_SECRET` | Internal cron auth (16+ chars) | Quarterly |

### Provider Credentials (Required in Production)

| Secret | Provider | Purpose |
|--------|----------|---------|
| `PANEL_API_KEY` | HestiaCP/CyberPanel | Hosting provisioning |
| `PANEL_SERVER_IP` | Hosting panel | Server IP for DNS |
| `PROXMOX_TOKEN_SECRET` | Proxmox VE | VPS provisioning |
| `CLOUDFLARE_API_TOKEN` | Cloudflare | DNS management |
| `CLOUDFLARE_ACCOUNT_ID` | Cloudflare | Account identification |
| `RESEND_API_KEY` | Resend | Transactional email |
| `OBSERVE_APP_KEY/SECRET` | NestJS Observe | Observability |

## Deployment Flow

### 1. CI/CD Pipeline (GitHub Actions)

```yaml
# .github/workflows/deploy-production.yml
jobs:
  deploy:
    steps:
      - uses: hashicorp/vault-action@v2    # Vault OIDC auth
      - run: ./scripts/deploy-secrets.sh vault
```

### 2. Secret Injection Script

The `scripts/deploy-secrets.sh` (or `.ps1`) runs at deploy time:

1. Authenticates to secrets manager (OIDC/IRSA/Managed Identity)
2. Fetches secrets by path/name
3. Exports to **process environment only** (never disk)
3. Validates all required secrets present
4. Executes `node dist/main.js` with secrets in memory

### 3. Application Startup

NestJS `ConfigModule` validates all required vars via Zod schema before app initialization.

## Secret Rotation

| Secret | Frequency | Process |
|--------|-----------|---------|
| App/Session secrets | Quarterly | Generate new, update vault, deploy |
| Database password | Quarterly | Rotate in DB, update vault, deploy |
| API keys (Chargily, Cloudflare, etc.) | On compromise / annually | Provider rotation + vault update |
| TLS certificates | 90 days (Let's Encrypt) | Automated via cert-manager |

### Rotation Checklist

- [ ] Generate new secret
- [ ] Update in secrets manager
- [ ] Deploy application (rolling update)
- [ ] Verify health checks pass
- [ ] Revoke old secret
- [ ] Update documentation

## Local Development

```bash
# Use .env.development (auto-loaded by validation schema defaults)
# No vault needed - all secrets have safe defaults

# For testing with real providers locally:
cp .env.development .env.local
# Fill in real credentials
./scripts/deploy-secrets.sh env-file .env.local
```

**Never use production secrets locally.**

## Security Best Practices

1. **No secrets in code** - Enforced by `.gitignore` and pre-commit hooks
2. **No secrets in logs** - Scripts use process env, never `console.log(secret)`
3. **Least privilege** - CI/CD roles have read-only access to specific secret paths
4. **Audit logging** - All secret access logged in vault/cloud provider
5. **Network isolation** - Secrets manager only accessible from VPC/private network
6. **TLS everywhere** - PostgreSQL `sslmode=require`, Redis TLS, Vault TLS

## Emergency Procedures

### Compromised Secret

1. Immediately revoke in provider (Chargily, Cloudflare, etc.)
2. Generate new secret
3. Update in secrets manager
4. Deploy hotfix (rolling update)
3. Verify health checks
4. Rotate related secrets (session secrets, etc.)

### Vault Unavailable

- Application will fail to start (by design)
- Use break-glass procedure: manually inject from secure backup
- Document incident and rotate all affected secrets

## Verification Commands

```bash
# Verify secrets are set (without revealing values)
./scripts/deploy-secrets.sh vault --verify-only

# Check running process has secrets (Linux)
cat /proc/$(pgrep -f "node dist/main.js")/environ | tr '\0' '\n' | grep -E "DATABASE|SECRET|KEY" | cut -d= -f1

# Health check
curl -f https://api.virtanis.net/api/health/ping
```

## References

- [HashiCorp Vault OIDC Auth](https://developer.hashicorp.com/vault/docs/auth/oidc)
- [AWS Secrets Manager IAM](https://docs.aws.amazon.com/secretsmanager/latest/userguide/auth-and-access.html)
- [Azure Key Vault RBAC](https://learn.microsoft.com/en-us/azure/key-vault/general/rbac-guide)
- [GCP Secret Manager IAM](https://cloud.google.com/secret-manager/docs/access-control)
- [NestJS ConfigModule Validation](https://docs.nestjs.com/techniques/configuration#schema-validation)