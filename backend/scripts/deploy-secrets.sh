#!/usr/bin/env bash
# =============================================================================
# Virtanis Backend - Secure Production Secret Injection
# =============================================================================
# This script injects production secrets from a secrets manager into the
# application environment at deploy time. It NEVER writes secrets to disk.
# =============================================================================
# Usage: ./scripts/deploy-secrets.sh [vault-provider]
# Vault providers: vault | aws-secretsmanager | azure-keyvault | gcp-secretmanager | env-file
# =============================================================================

set -euo pipefail

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

VAULT_PROVIDER="${1:-vault}"
ENV_FILE=".env.production"
BACKEND_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

log_info() { echo -e "${GREEN}[INFO]${NC} $*"; }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }

# =============================================================================
# Secret injection functions
# =============================================================================

inject_from_hashicorp_vault() {
    log_info "Injecting secrets from HashiCorp Vault..."
    local vault_addr="${VAULT_ADDR:-https://vault.virtanis.net}"
    local vault_token="${VAULT_TOKEN:-}"

    if [[ -z "$vault_token" ]]; then
        log_error "VAULT_TOKEN not set"
        return 1
    fi

    # Define secret paths and their env var names
    declare -A secrets=(
        ["secret/data/virtanis/prod/database"]="DATABASE_URL"
        ["secret/data/virtanis/prod/redis"]="REDIS_PASSWORD"
        ["secret/data/virtanis/prod/app"]="APP_SECRET SESSION_SECRET"
        ["secret/data/virtanis/prod/chargily"]="CHARGILY_API_KEY CHARGILY_WEBHOOK_SECRET"
        ["secret/data/virtanis/prod/panel"]="PANEL_API_KEY PANEL_SERVER_IP"
        ["secret/data/virtanis/prod/proxmox"]="PROXMOX_TOKEN_SECRET"
        ["secret/data/virtanis/prod/cloudflare"]="CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID"
        ["secret/data/virtanis/prod/email"]="RESEND_API_KEY"
        ["secret/data/virtanis/prod/cron"]="CRON_SECRET"
        ["secret/data/virtanis/prod/observe"]="OBSERVE_APP_KEY OBSERVE_APP_SECRET"
    )

    for path in "${!secrets[@]}"; do
        local vars="${secrets[$path]}"
        log_info "Fetching secrets from $path..."

        # Read secret from Vault
        local secret_data
        secret_data=$(curl -s -H "X-Vault-Token: $vault_token" \
            "$vault_addr/v1/$path" | jq -r '.data.data')

        if [[ "$secret_data" == "null" || -z "$secret_data" ]]; then
            log_warn "No data at $path"
            continue
        fi

        # Export each variable
        for var in $vars; do
            local value
            value=$(echo "$secret_data" | jq -r ".$var // empty")
            if [[ -n "$value" && "$value" != "null" ]]; then
                export "$var=$value"
                log_info "Injected $var"
            fi
        done
    done
}

inject_from_aws_secretsmanager() {
    log_info "Injecting secrets from AWS Secrets Manager..."
    local region="${AWS_REGION:-us-east-1}"

    declare -A secrets=(
        ["virtanis/prod/database"]="DATABASE_URL"
        ["virtanis/prod/redis"]="REDIS_PASSWORD"
        ["virtanis/prod/app"]="APP_SECRET SESSION_SECRET"
        ["virtanis/prod/chargily"]="CHARGILY_API_KEY CHARGILY_WEBHOOK_SECRET"
        ["virtanis/prod/panel"]="PANEL_API_KEY PANEL_SERVER_IP"
        ["virtanis/prod/proxmox"]="PROXMOX_TOKEN_SECRET"
        ["virtanis/prod/cloudflare"]="CLOUDFLARE_API_TOKEN CLOUDFLARE_ACCOUNT_ID"
        ["virtanis/prod/email"]="RESEND_API_KEY"
        ["virtanis/prod/cron"]="CRON_SECRET"
        ["virtanis/prod/observe"]="OBSERVE_APP_KEY OBSERVE_APP_SECRET"
    )

    for secret_name in "${!secrets[@]}"; do
        local vars="${secrets[$secret_name]}"
        log_info "Fetching $secret_name..."

        local secret_value
        secret_value=$(aws secretsmanager get-secret-value \
            --secret-id "$secret_name" \
            --region "$region" \
            --query SecretString --output text 2>/dev/null) || {
            log_warn "Failed to fetch $secret_name"
            continue
        }

        for var in $vars; do
            local value
            value=$(echo "$secret_value" | jq -r ".$var // empty")
            if [[ -n "$value" && "$value" != "null" ]]; then
                export "$var=$value"
                log_info "Injected $var"
            fi
        done
    done
}

inject_from_azure_keyvault() {
    log_info "Injecting secrets from Azure Key Vault..."
    local vault_name="${AZURE_KEYVAULT_NAME:-virtanis-prod}"

    declare -A secrets=(
        ["database-url"]="DATABASE_URL"
        ["redis-password"]="REDIS_PASSWORD"
        ["app-secret"]="APP_SECRET"
        ["session-secret"]="SESSION_SECRET"
        ["chargily-api-key"]="CHARGILY_API_KEY"
        ["chargily-webhook-secret"]="CHARGILY_WEBHOOK_SECRET"
        ["panel-api-key"]="PANEL_API_KEY"
        ["panel-server-ip"]="PANEL_SERVER_IP"
        ["proxmox-token-secret"]="PROXMOX_TOKEN_SECRET"
        ["cloudflare-api-token"]="CLOUDFLARE_API_TOKEN"
        ["cloudflare-account-id"]="CLOUDFLARE_ACCOUNT_ID"
        ["resend-api-key"]="RESEND_API_KEY"
        ["cron-secret"]="CRON_SECRET"
        ["observe-app-key"]="OBSERVE_APP_KEY"
        ["observe-app-secret"]="OBSERVE_APP_SECRET"
    )

    for secret_name in "${!secrets[@]}"; do
        local var="${secrets[$secret_name]}"
        log_info "Fetching $secret_name..."

        local value
        value=$(az keyvault secret show \
            --vault-name "$vault_name" \
            --name "$secret_name" \
            --query value -o tsv 2>/dev/null) || {
            log_warn "Failed to fetch $secret_name"
            continue
        }

        export "$var=$value"
        log_info "Injected $var"
    done
}

inject_from_gcp_secretmanager() {
    log_info "Injecting secrets from GCP Secret Manager..."
    local project_id="${GCP_PROJECT_ID:-virtanis-prod}"

    declare -A secrets=(
        ["database-url"]="DATABASE_URL"
        ["redis-password"]="REDIS_PASSWORD"
        ["app-secret"]="APP_SECRET"
        ["session-secret"]="SESSION_SECRET"
        ["chargily-api-key"]="CHARGILY_API_KEY"
        ["chargily-webhook-secret"]="CHARGILY_WEBHOOK_SECRET"
        ["panel-api-key"]="PANEL_API_KEY"
        ["panel-server-ip"]="PANEL_SERVER_IP"
        ["proxmox-token-secret"]="PROXMOX_TOKEN_SECRET"
        ["cloudflare-api-token"]="CLOUDFLARE_API_TOKEN"
        ["cloudflare-account-id"]="CLOUDFLARE_ACCOUNT_ID"
        ["resend-api-key"]="RESEND_API_KEY"
        ["cron-secret"]="CRON_SECRET"
        ["observe-app-key"]="OBSERVE_APP_KEY"
        ["observe-app-secret"]="OBSERVE_APP_SECRET"
    )

    for secret_name in "${!secrets[@]}"; do
        local var="${secrets[$secret_name]}"
        log_info "Fetching $secret_name..."

        local value
        value=$(gcloud secrets versions access latest \
            --secret="$secret_name" \
            --project="$project_id" 2>/dev/null) || {
            log_warn "Failed to fetch $secret_name"
            continue
        }

        export "$var=$value"
        log_info "Injected $var"
    done
}

inject_from_env_file() {
    log_info "Injecting secrets from local .env file (DEVELOPMENT ONLY)..."
    local env_file="${1:-.env.local}"

    if [[ ! -f "$env_file" ]]; then
        log_error "Env file not found: $env_file"
        return 1
    fi

    log_warn "Using local env file - NOT FOR PRODUCTION USE"
    set -a
    source "$env_file"
    set +a
    log_info "Loaded secrets from $env_file"
}

# =============================================================================
# Main
# =============================================================================

main() {
    log_info "Starting secret injection for Virtanis Backend (provider: $VAULT_PROVIDER)"

    # Verify we're in the right directory
    cd "$BACKEND_DIR"

    # Check if .env.production exists as template
    if [[ ! -f "$ENV_FILE" ]]; then
        log_error "Template $ENV_FILE not found"
        exit 1
    fi

    # Inject secrets based on provider
    case "$VAULT_PROVIDER" in
        vault)
            inject_from_hashicorp_vault
            ;;
        aws-secretsmanager|aws)
            inject_from_aws_secretsmanager
            ;;
        azure-keyvault|azure)
            inject_from_azure_keyvault
            ;;
        gcp-secretmanager|gcp)
            inject_from_gcp_secretmanager
            ;;
        env-file|local)
            inject_from_env_file "${2:-}"
            ;;
        *)
            log_error "Unknown vault provider: $VAULT_PROVIDER"
            log_info "Supported: vault, aws-secretsmanager, azure-keyvault, gcp-secretmanager, env-file"
            exit 1
            ;;
    esac

    # Verify critical secrets are set
    local required_vars=(
        "DATABASE_URL"
        "APP_SECRET"
        "SESSION_SECRET"
        "CHARGILY_API_KEY"
        "CHARGILY_WEBHOOK_SECRET"
        "CHARGILY_MODE"
    )

    local missing=0
    for var in "${required_vars[@]}"; do
        if [[ -z "${!var:-}" ]]; then
            log_error "Required secret not set: $var"
            missing=1
        fi
    done

    if [[ $missing -eq 1 ]]; then
        log_error "Some required secrets are missing"
        exit 1
    fi

    # Ensure CHARGILY_MODE is live in production
    if [[ "${CHARGILY_MODE:-}" != "live" ]]; then
        log_error "CHARGILY_MODE must be 'live' in production"
        exit 1
    fi

    log_info "All required secrets injected successfully"

    # Start the application with injected secrets
    log_info "Starting application..."
    exec node dist/main.js
}

# Run main if script is executed directly
if [[ "${BASH_SOURCE[0]}" == "${0}" ]]; then
    main "$@"
fi