# Cloudflare Tunnel Setup (Windows)

## 1) Install cloudflared
```powershell
winget install --id Cloudflare.cloudflared -e
```

## 2) Authenticate Cloudflare
```powershell
cloudflared tunnel login
```

## 3) Create a named tunnel
```powershell
cloudflared tunnel create zoe-talk-bridge
```

This writes credentials under:
`%USERPROFILE%\.cloudflared\<TUNNEL_ID>.json`

## 4) Create DNS route
```powershell
cloudflared tunnel route dns zoe-talk-bridge zoe-talk.yourdomain.com
```

## 5) Configure tunnel
Copy `infra/cloudflare/config.example.yml` to `%USERPROFILE%\.cloudflared\config.yml` and update:
- `<YOUR_USER>`
- `<TUNNEL_ID>`
- `hostname`
- local port (default `8790`)

## 6) Start bridge + tunnel
Terminal A:
```powershell
npm run bridge
```

Terminal B:
```powershell
cloudflared tunnel run zoe-talk-bridge
```

## Quick start script
You can also run:
```powershell
powershell -ExecutionPolicy Bypass -File .\infra\cloudflare\start-tunnel.ps1 -Hostname zoe-talk.yourdomain.com -LocalPort 8790
```

## Security reminder
Set `BRIDGE_API_TOKEN` and use the same token in app Settings > API Token before exposing bridge publicly.
