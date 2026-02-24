param(
  [Parameter(Mandatory = $true)]
  [string]$Hostname,

  [Parameter(Mandatory = $false)]
  [int]$LocalPort = 8790
)

$ErrorActionPreference = 'Stop'

Write-Host "Starting Cloudflare quick tunnel for $Hostname -> http://localhost:$LocalPort"
cloudflared tunnel --url "http://localhost:$LocalPort" --hostname $Hostname
