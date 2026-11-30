#requires -Version 5.1
<#
.SYNOPSIS
Publish the frontend to Cloudflare Pages and video files to the existing AWS CDN.
.EXAMPLE
.\deploy.ps1 -CheckOnly
.EXAMPLE
.\deploy.ps1
#>
[CmdletBinding()]
param(
    [string]$Profile,
    [string]$Region,
    [switch]$CheckOnly,
    [switch]$SkipVideoUpload
)
$ErrorActionPreference = 'Stop'
function Invoke-Checked {
    param([string]$Program, [string[]]$Arguments)
    & $Program @Arguments
    if ($LASTEXITCODE -ne 0) { throw "$Program failed (exit code $LASTEXITCODE). Deployment stopped." }
}
function Require-Command {
    param([string]$Name, [string]$Instructions)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) { throw "$Name was not found. $Instructions" }
}
Push-Location $PSScriptRoot
$previousCloudflareAccount = $env:CLOUDFLARE_ACCOUNT_ID
try {
    Require-Command 'node' 'Install Node.js LTS and reopen PowerShell.'
    Require-Command 'npm.cmd' 'Install Node.js LTS and reopen PowerShell.'
    $config = Get-Content cloudflare.json -Raw | ConvertFrom-Json
    Write-Host 'Checking and building the Cloudflare website...'
    Invoke-Checked 'npm.cmd' @('run', 'check')
    Invoke-Checked 'npm.cmd' @('run', 'build:cloudflare')
    if ($CheckOnly) {
        Write-Host 'Checks passed. Build is in dist-cloudflare. Nothing was uploaded.'
        return
    }
    Require-Command 'wrangler.cmd' 'Install the Cloudflare Wrangler CLI, then sign in with wrangler login.'
    $env:CLOUDFLARE_ACCOUNT_ID = $config.accountId
    Invoke-Checked 'wrangler.cmd' @('whoami')
    if (-not $SkipVideoUpload) {
        $awsCommand = Get-Command aws -ErrorAction SilentlyContinue
        if ($awsCommand) { $awsExecutable = $awsCommand.Source }
        else {
            $awsExecutable = @(
                (Join-Path $env:LOCALAPPDATA 'Programs/Amazon/AWSCLIV2/aws.exe'),
                (Join-Path $env:ProgramFiles 'Amazon/AWSCLIV2/aws.exe')
            ) | Where-Object { Test-Path -LiteralPath $_ } | Select-Object -First 1
        }
        if (-not $awsExecutable) { throw 'AWS CLI is needed to publish your video files. Install it, or use -SkipVideoUpload only if the videos are already uploaded.' }
        if (-not $Profile) { $Profile = $config.awsProfile }
        if (-not $Region) { $Region = $config.awsRegion }
        $awsOptions = @('--region', $Region, '--no-cli-pager')
        if ($Profile) { $awsOptions += @('--profile', $Profile) }
        Invoke-Checked $awsExecutable (@('sts', 'get-caller-identity') + $awsOptions)
        Write-Host 'Publishing videos to the existing AWS media CDN...'
        Invoke-Checked $awsExecutable (@('s3', 'sync', 'dist/assets/videos/', "s3://$($config.mediaBucket)/assets/videos/", '--exclude', '.gitkeep', '--cache-control', 'public,max-age=0,must-revalidate') + $awsOptions)
        Invoke-Checked $awsExecutable (@('cloudfront', 'create-invalidation', '--distribution-id', $config.mediaDistributionId, '--paths', '/assets/videos/*') + $awsOptions)
    }
    Write-Host "Publishing frontend to $($config.productionUrl)..."
    Invoke-Checked 'wrangler.cmd' @('pages', 'deploy', 'dist-cloudflare', '--project-name', $config.projectName, '--branch', 'main', '--commit-dirty=true')
    Write-Host "Published: $($config.productionUrl)"
}
finally {
    $env:CLOUDFLARE_ACCOUNT_ID = $previousCloudflareAccount
    Pop-Location
}
