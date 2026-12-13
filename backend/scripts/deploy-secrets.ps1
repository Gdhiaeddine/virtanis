<# =============================================================================
# Virtanis Backend - Secure Production Secret Injection (PowerShell)
# =============================================================================
# This script injects production secrets from a secrets manager into the
# application environment at deploy time. It NEVER writes secrets to disk.
# =============================================================================
# Usage: ./scripts/deploy-secrets.ps1 -VaultProvider [vault|aws|azure|gcp|env-file]
# =============================================================================

param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('vault', 'aws', 'azure', 'gcp', 'env-file')]
    [string]$VaultProvider,

    [string]$EnvFile = '.env.production',
    [string]$EnvFilePath = ''
)

$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'

function Write-LogInfo { Write-Host "[INFO] $($args[0])" -ForegroundColor Green }
function Write-LogWarn { Write-Host "[WARN] $($args[0])" -ForegroundColor Yellow }
function Write-LogError { Write-Host "[ERROR] $($args[0])" -ForegroundColor Red }

$BackendDir = Split-Path -Parent $MyInvocation.MyCommand.Definition | Split-Path -Parent
$EnvFilePath = if ($EnvFilePath) { $EnvFilePath } else { Join-Path $BackendDir $EnvFile }

function Invoke-FromHashiCorpVault {
    Write-LogInfo "Injecting secrets from HashiCorp Vault..."
    $vaultAddr = $env:VAULT_ADDR ?? 'https://vault.virtanis.net'
    $vaultToken = $env:VAULT_TOKEN

    if (-not $vaultToken) { throw "VAULT_TOKEN not set" }

    $secrets = @{
        'secret/data/virtanis/prod/database' = @('DATABASE_URL')
        'secret/data/virtanis/prod/redis' = @('REDIS_PASSWORD')
        'secret/data/virtanis/prod/app' = @('APP_SECRET', 'SESSION_SECRET')
        'secret/data/virtanis/prod/chargily' = @('CHARGILY_API_KEY', 'CHARGILY_WEBHOOK_SECRET')
        'secret/data/virtanis/prod/panel' = @('PANEL_API_KEY', 'PANEL_SERVER_IP')
        'secret/data/virtanis/prod/proxmox' = @('PROXMOX_TOKEN_SECRET')
        'secret/data/virtanis/prod/cloudflare' = @('CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID')
        'secret/data/virtanis/prod/email' = @('RESEND_API_KEY')
        'secret/data/virtanis/prod/cron' = @('CRON_SECRET')
        'secret/data/virtanis/prod/observe' = @('OBSERVE_APP_KEY', 'OBSERVE_APP_SECRET')
    }

    foreach ($path in $secrets.Keys) {
        $vars = $secrets[$path]
        Write-LogInfo "Fetching secrets from $path..."

        $headers = @{ 'X-Vault-Token' = $vaultToken }
        $response = Invoke-RestMethod -Method Get -Uri "$vaultAddr/v1/$path" -Headers $headers
        $secretData = $response.data.data

        if (-not $secretData) {
            Write-LogWarn "No data at $path"
            continue
        }

        foreach ($var in $vars) {
            $value = $secretData.$var
            if ($null -ne $value -and $value -ne '') {
                [Environment]::SetEnvironmentVariable($var, $value, 'Process')
                Write-LogInfo "Injected $var"
            }
        }
    }
}

function Invoke-FromAwsSecretsManager {
    Write-LogInfo "Injecting secrets from AWS Secrets Manager..."
    $region = $env:AWS_REGION ?? 'us-east-1'

    $secrets = @{
        'virtanis/prod/database' = @('DATABASE_URL')
        'virtanis/prod/redis' = @('REDIS_PASSWORD')
        'virtanis/prod/app' = @('APP_SECRET', 'SESSION_SECRET')
        'virtanis/prod/chargily' = @('CHARGILY_API_KEY', 'CHARGILY_WEBHOOK_SECRET')
        'virtanis/prod/panel' = @('PANEL_API_KEY', 'PANEL_SERVER_IP')
        'virtanis/prod/proxmox' = @('PROXMOX_TOKEN_SECRET')
        'virtanis/prod/cloudflare' = @('CLOUDFLARE_API_TOKEN', 'CLOUDFLARE_ACCOUNT_ID')
        'virtanis/prod/email' = @('RESEND_API_KEY')
        'virtanis/prod/cron' = @('CRON_SECRET')
        'virtanis/prod/observe' = @('OBSERVE_APP_KEY', 'OBSERVE_APP_SECRET')
    }

    foreach ($secretName in $secrets.Keys) {
        $vars = $secrets[$secretName]
        Write-LogInfo "Fetching $secretName..."

        try {
            $secretValue = aws secretsmanager get-secret-value `
                --secret-id $secretName `
                --region $region `
                --query SecretString --output text
            $secretData = $secretValue | ConvertFrom-Json

            foreach ($var in $vars) {
                $value = $secretData.$var
                if ($null -ne $value -and $value -ne '') {
                    [Environment]::SetEnvironmentVariable($var, $value, 'Process')
                    Write-LogInfo "Injected $var"
                }
            }
        } catch {
            Write-LogWarn "Failed to fetch $secretName: $($_.Exception.Message)"
        }
    }
}

function Invoke-FromAzureKeyVault {
    Write-LogInfo "Injecting secrets from Azure Key Vault..."
    $vaultName = $env:AZURE_KEYVAULT_NAME ?? 'virtanis-prod'

    $secrets = @{
        'database-url' = 'DATABASE_URL'
        'redis-password' = 'REDIS_PASSWORD'
        'app-secret' = 'APP_SECRET'
        'session-secret' = 'SESSION_SECRET'
        'chargily-api-key' = 'CHARGILY_API_KEY'
        'chargily-webhook-secret' = 'CHARGILY_WEBHOOK_SECRET'
        'panel-api-key' = 'PANEL_API_KEY'
        'panel-server-ip' = 'PANEL_SERVER_IP'
        'proxmox-token-secret' = 'PROXMOX_TOKEN_SECRET'
        'cloudflare-api-token' = 'CLOUDFLARE_API_TOKEN'
        'cloudflare-account-id' = 'CLOUDFLARE_ACCOUNT_ID'
        'resend-api-key' = 'RESEND_API_KEY'
        'cron-secret' = 'CRON_SECRET'
        'observe-app-key' = 'OBSERVE_APP_KEY'
        'observe-app-secret' = 'OBSERVE_APP_SECRET'
    }

    foreach ($secretName in $secrets.Keys) {
        $var = $secrets[$secretName]
        Write-LogInfo "Fetching $secretName..."

        try {
            $value = az keyvault secret show `
                --vault-name $vaultName `
                --name $secretName `
                --query value -o tsv
            if ($value) {
                [Environment]::SetEnvironmentVariable($var, $value, 'Process')
                Write-LogInfo "Injected $var"
            }
        } catch {
            Write-LogWarn "Failed to fetch $secretName: $($_.Exception.Message)"
        }
    }
}

function Invoke-FromGcpSecretManager {
    Write-LogInfo "Injecting secrets from GCP Secret Manager..."
    $projectId = $env:GCP_PROJECT_ID ?? 'virtanis-prod'

    $secrets = @{
        'database-url' = 'DATABASE_URL'
        'redis-password' = 'REDIS_PASSWORD'
        'app-secret' = 'APP_SECRET'
        'session-secret' = 'SESSION_SECRET'
        'chargily-api-key' = 'CHARGILY_API_KEY'
        'chargily-webhook-secret' = 'CHARGILY_WEBHOOK_SECRET'
        'panel-api-key' = 'PANEL_API_KEY'
        'panel-server-ip' = 'PANEL_SERVER_IP'
        'proxmox-token-secret' = 'PROXMOX_TOKEN_SECRET'
        'cloudflare-api-token' = 'CLOUDFLARE_API_TOKEN'
        'cloudflare-account-id' = 'CLOUDFLARE_ACCOUNT_ID'
        'resend-api-key' = 'RESEND_API_KEY'
        'cron-secret' = 'CRON_SECRET'
        'observe-app-key' = 'OBSERVE_APP_KEY'
        'observe-app-secret' = 'OBSERVE_APP_SECRET'
    }

    foreach ($secretName in $secrets.Keys) {
        $var = $secrets[$secretName]
        Write-LogInfo "Fetching $secretName..."

        try {
            $value = gcloud secrets versions access latest `
                --secret=$secretName `
                --project=$projectId
            if ($value) {
                [Environment]::SetEnvironmentVariable($var, $value, 'Process')
                Write-LogInfo "Injected $var"
            }
        } catch {
            Write-LogWarn "Failed to fetch $secretName: $($_.Exception.Message)"
        }
    }
}

function Invoke-FromEnvFile {
    param([string]$Path = '.env.local')

    Write-LogWarn "Using local env file - DEVELOPMENT ONLY"
    if (-not (Test-Path $Path)) {
        throw "Env file not found: $Path"
    }

    $lines = Get-Content $Path
    foreach ($line in $lines) {
        if ($line -match '^\s*([^#=]+)=(.*)$') {
            $key = $matches[1].Trim()
            $value = $matches[2].Trim().Trim('"', "'")
            [Environment]::SetEnvironmentVariable($key, $value, 'Process')
        }
    }
    Write-LogInfo "Loaded secrets from $Path (DEVELOPMENT ONLY)"
}

# Main
try {
    Write-LogInfo "Starting secret injection for Virtanis Backend (provider: $VaultProvider)"
    Set-Location $BackendDir

    if (-not (Test-Path $EnvFilePath)) {
        throw "Template $EnvFilePath not found"
    }

    switch ($VaultProvider) {
        'vault' { Invoke-FromHashiCorpVault }
        'aws' { Invoke-FromAwsSecretsManager }
        'azure' { Invoke-FromAzureKeyVault }
        'gcp' { Invoke-FromGcpSecretManager }
        'env-file' { Invoke-FromEnvFile -Path $EnvFilePath }
        default { throw "Unknown vault provider: $VaultProvider" }
    }

    # Verify critical secrets
    $requiredVars = @(
        'DATABASE_URL', 'APP_SECRET', 'SESSION_SECRET',
        'CHARGILY_API_KEY', 'CHARGILY_WEBHOOK_SECRET', 'CHARGILY_MODE'
    )

    $missing = 0
    foreach ($var in $requiredVars) {
        if (-not [Environment]::GetEnvironmentVariable($var, 'Process')) {
            Write-LogError "Required secret not set: $var"
            $missing = 1
        }
    }

    if ($missing -eq 1) {
        throw "Some required secrets are missing"
    }

    if ($env:CHARGILY_MODE -ne 'live') {
        throw "CHARGILY_MODE must be 'live' in production"
    }

    Write-LogInfo "All required secrets injected successfully"
    Write-LogInfo "Starting application..."
    & node dist/main.js
} catch {
    Write-LogError $_.Exception.Message
    exit 1
}