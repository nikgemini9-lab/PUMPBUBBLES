# PumpBubbles 🫧

A real-time Pump.fun token visualizer — like cryptobubbles.io but for newly pumping Solana tokens.

![PumpBubbles Screenshot](docs/screenshot.png)

## Features

- **Real-time data** from Pump.fun via WebSocket
- **GPU-accelerated rendering** with PixiJS (WebGL)
- **Physics simulation** — bubbles float, collide, and repel each other
- **Cluster grouping** — similar tokens cluster together (DOGE tokens, PEPE tokens, AI tokens, etc.)
- **Interactive bubbles** — hover for details, click to open on Dexscreener
- **Adjustable filters** — market cap threshold slider, max token age filter
- **Size modes** — size bubbles by Market Cap, 5m Volume, or Price Change
- **Activity feed** — see live pumps, dumps, and new tokens
- **Auto-fallback** — falls back to demo mode if backend is unavailable

## Architecture

```
┌─────────────────────────────────────────┐
│          Frontend (PixiJS + Vite)        │
│  BubbleRenderer + PhysicsEngine + UI     │
│         WebSocket Client                 │
└──────────────────┬──────────────────────┘
                   │ WebSocket
┌──────────────────▼──────────────────────┐
│         Backend (Node.js + Express)      │
│  WebSocket Server → TokenTracker         │
│  PumpFunListener (pump.fun WS)           │
└─────────────────────────────────────────┘
                   │
         wss://frontend-api.pump.fun
```

## Quick Start

### Development

```bash
# Install all dependencies
npm run install:all

# Start backend (port 3001)
npm run dev:backend

# Start frontend (port 3000)
npm run dev:frontend

# Or run both simultaneously
npm install -D concurrently
npm run dev
```

Open http://localhost:3000

### Docker

```bash
# Copy env config
cp .env.example .env
# Edit .env with your settings (optional)

# Start everything
docker-compose up -d
```

Open http://localhost:3000

## Configuration

### Environment Variables (`.env`)

| Variable | Default | Description |
|----------|---------|-------------|
| `PORT` | `3001` | Backend server port |
| `HELIUS_API_KEY` | _(empty)_ | Helius API key for better Solana RPC |
| `SOLANA_RPC_WS` | `wss://api.mainnet-beta.solana.com` | Solana RPC WebSocket URL |

### UI Controls

| Control | Description |
|---------|-------------|
| **Min MCap slider** | Filter tokens below this market cap ($10K–$1M) |
| **Size by** | What determines bubble size: Market Cap / Volume / Price Change |
| **Max Age slider** | Hide tokens older than this (5m, 30m, 1h, 4h, Any) |

## Data Source

The backend connects to the **pump.fun public WebSocket API** (`wss://frontend-api.pump.fun`) to receive real-time trade events. It tracks:

- Market cap (in SOL and USD)
- 5-minute rolling volume
- 5-minute price change
- Buy/sell counts
- Token age

If the pump.fun WebSocket is unavailable, the backend automatically switches to **mock/demo mode** with realistic simulated data. The frontend also has a built-in demo mode if the backend is unreachable.

## Cluster Detection

Tokens are automatically clustered by keyword matching:

| Cluster | Keywords |
|---------|----------|
| 🐕 Doge | doge, shiba, shib, inu |
| 🐸 Pepe | pepe, frog, kek |
| 🤖 AI | ai, gpt, neural, agent |
| 🏛️ Politics | trump, maga, america, freedom |
| 🐱 Cat | cat, kitty, meow, nyan |
| 💥 Bonk | bonk |
| 🌙 Space | moon, mars, rocket, galaxy |
| ⚡ Elon | elon, musk, tesla, spacex |
| 🎩 Wif | wif, hat |
| 💪 Chad | chad, sigma, alpha |

## Performance

- Handles 100–300 bubbles at 60fps
- WebGL rendering via PixiJS
- O(n²) collision detection (suitable for n ≤ 300)
- Rolling 5-minute trade history cache on backend
- Stale tokens auto-evicted after 10 minutes of inactivity

## Tech Stack

**Frontend:**
- [PixiJS v7](https://pixijs.com/) — WebGL renderer
- Custom physics engine (force simulation)
- Vite — build tool

**Backend:**
- Node.js + Express
- `ws` — WebSocket server
- `node-fetch` — SOL price from CoinGecko
