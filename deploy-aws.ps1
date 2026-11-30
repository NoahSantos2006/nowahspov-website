#requires -Version 5.1
<#
.SYNOPSIS
Build and publish the portfolio to its existing AWS S3/CloudFront stack.
.EXAMPLE
.\deploy.ps1
.EXAMPLE
.\deploy.ps1 -StackName nowahspov -Region us-west-2 -Profile personal
.EXAMPLE
.\deploy.ps1 -CheckOnly
#>
[CmdletBinding()]
param(
    [string]$StackName = 'nowahspov',
    [string]$Region = 'us-west-2',
    [string]$Profile = 'nowahspov-deployer',
    [string]$TurnstileSiteKey,
    [switch]$CheckOnly
)

$ErrorActionPreference = 'Stop'
$sitePath = $PSScriptRoot
$settingsPath = Join-Path $PSScriptRoot 'deploy.local.json'

function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) {
        throw "$Program failed (exit code $LASTEXITCODE). Deployment stopped."
    }
}

function Require-Command {
    param([string]$Name, [string]$Instructions)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "$Name was not found. $Instructions"
    }
}

Push-Location $sitePath
try {
    Require-Command 'node' 'Install Node.js LTS, then reopen PowerShell.'
    Require-Command 'npm.cmd' 'Install Node.js LTS, then reopen PowerShell.'
    Write-Host 'Checking and building the website...'
    Invoke-Checked 'npm.cmd' @('run', 'check')
    Invoke-Checked 'npm.cmd' @('run', 'build')
    if ($CheckOnly) {
        Write-Host 'Checks passed. Build is in dist. Nothing was uploaded.'
        return
    }

    # New CLI installs may not be on the inherited PATH in this session.
    if (-not (Get-Command aws -ErrorAction SilentlyContinue)) {
        $awsDirectory = Join-Path $env:ProgramFiles 'Amazon/AWSCLIV2'
        if (Test-Path (Join-Path $awsDirectory 'aws.exe')) { $env:PATH = $awsDirectory + [IO.Path]::PathSeparator + $env:PATH }
    }
    Require-Command 'aws' 'Install AWS CLI v2 and sign in to your AWS account first.'
    if (Test-Path -LiteralPath $settingsPath) {
        $saved = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
        foreach ($name in @('StackName', 'Region', 'Profile', 'TurnstileSiteKey')) {
            if (-not $PSBoundParameters.ContainsKey($name) -and $saved.$name) {
                Set-Variable -Name $name -Value $saved.$name
            }
        }
    }
    if (-not $StackName) { $StackName = Read-Host 'Existing AWS stack name' }
    if (-not $Region) { $Region = Read-Host 'AWS region containing that stack (for example us-west-2)' }
    if ([string]::IsNullOrWhiteSpace($StackName) -or [string]::IsNullOrWhiteSpace($Region)) {
        throw 'Stack name and region are required. See README.md for first-time AWS setup.'
    }
    $awsOptions = @('--region', $Region, '--no-cli-pager')
    if ($Profile) { $awsOptions += @('--profile', $Profile) }

    $identity = (Invoke-Checked 'aws' (@('sts', 'get-caller-identity', '--output', 'json') + $awsOptions)) -join "`n" | ConvertFrom-Json
    Write-Host "Deploying with AWS account $($identity.Account), stack $StackName, region $Region."
    $stackJson = (Invoke-Checked 'aws' (@('cloudformation', 'describe-stacks', '--stack-name', $StackName, '--output', 'json') + $awsOptions)) -join "`n"
    $stack = ($stackJson | ConvertFrom-Json).Stacks[0]
    if ($stack.StackStatus -notin @('CREATE_COMPLETE', 'UPDATE_COMPLETE', 'UPDATE_ROLLBACK_COMPLETE', 'IMPORT_COMPLETE', 'IMPORT_ROLLBACK_COMPLETE')) {
        throw "Stack is not ready for publishing: $($stack.StackStatus)."
    }
    $outputs = @{}
    foreach ($entry in $stack.Outputs) { $outputs[$entry.OutputKey] = $entry.OutputValue }
    foreach ($name in @('SiteBucket', 'DistributionId', 'WebsiteUrl', 'BookingApiUrl')) {
        if (-not $outputs[$name]) { throw "Stack is missing the $name output. Deploy infra/template.yaml first." }
    }
    if (-not $TurnstileSiteKey) {
        $sourceConfig = Get-Content config.json -Raw | ConvertFrom-Json
        $TurnstileSiteKey = $sourceConfig.turnstileSiteKey
    }
    if (-not $TurnstileSiteKey) { $TurnstileSiteKey = Read-Host 'Cloudflare Turnstile PUBLIC site key (not the secret key)' }
    if ([string]::IsNullOrWhiteSpace($TurnstileSiteKey)) { throw 'A Turnstile public site key is required for booking.' }

    # Generate only the published config; keep the local development config intact.
    $encoding = New-Object System.Text.UTF8Encoding($false)
    $publicConfig = @{ bookingApiUrl = $outputs.BookingApiUrl; turnstileSiteKey = $TurnstileSiteKey } | ConvertTo-Json
    [System.IO.File]::WriteAllText((Join-Path $sitePath 'dist/config.json'), $publicConfig + "`n", $encoding)

    Write-Host 'Uploading website files...'
    $destination = "s3://$($outputs.SiteBucket)/"
    # Upload the entry page last. Do not delete other files in the bucket.
    Invoke-Checked 'aws' (@('s3', 'cp', 'dist/', $destination, '--recursive', '--exclude', 'index.html', '--cache-control', 'public,max-age=0,must-revalidate') + $awsOptions)
    Invoke-Checked 'aws' (@('s3', 'cp', 'dist/index.html', "${destination}index.html", '--cache-control', 'public,max-age=0,must-revalidate') + $awsOptions)
    $invalidation = (Invoke-Checked 'aws' (@('cloudfront', 'create-invalidation', '--distribution-id', $outputs.DistributionId, '--paths', '/*', '--output', 'json') + $awsOptions)) -join "`n" | ConvertFrom-Json

    $settings = @{ StackName = $StackName; Region = $Region; Profile = $Profile; TurnstileSiteKey = $TurnstileSiteKey } | ConvertTo-Json
    [System.IO.File]::WriteAllText($settingsPath, $settings + "`n", $encoding)
    Write-Host "Website uploaded: $($outputs.WebsiteUrl)"
    Write-Host "CloudFront cache refresh submitted: $($invalidation.Invalidation.Id). Updates may take a few minutes to appear."
    Write-Host 'Deployment settings saved locally for the next run.'
}
finally {
    Pop-Location
}
