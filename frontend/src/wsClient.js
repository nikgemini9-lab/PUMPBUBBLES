export class WebSocketClient {
  constructor(url, handlers) {
    this.url = url;
    this.handlers = handlers;
    this.ws = null;
    this.reconnectDelay = 1000;
    this.maxReconnectDelay = 15000;
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 5;
  }

  connect() {
    try {
      this.ws = new WebSocket(this.url);

      this.ws.addEventListener('open', () => {
        console.log('WebSocket connected');
        this.reconnectDelay = 1000;
        this.reconnectAttempts = 0;
        this.handlers.onConnect?.();
      });

      this.ws.addEventListener('message', (event) => {
        try {
          const msg = JSON.parse(event.data);
          this.handleMessage(msg);
        } catch (e) {
          console.error('Failed to parse message:', e);
        }
      });

      this.ws.addEventListener('close', () => {
        console.log('WebSocket disconnected');
        this.handlers.onDisconnect?.();
        this.scheduleReconnect();
      });

      this.ws.addEventListener('error', (err) => {
        console.error('WebSocket error:', err);
        this.ws?.close();
      });

    } catch (err) {
      console.error('Failed to create WebSocket:', err);
      this.scheduleReconnect();
    }
  }

  handleMessage(msg) {
    switch (msg.type) {
      case 'snapshot':
        this.handlers.onSnapshot?.(msg.data);
        break;
      case 'tokens':
        this.handlers.onTokens?.(msg.data);
        break;
      case 'tokenAdded':
        this.handlers.onTokenAdded?.(msg.data);
        break;
      case 'tokenRemoved':
        this.handlers.onTokenRemoved?.(msg.data.mint);
        break;
      case 'tokenPumped':
        this.handlers.onTokenPumped?.(msg.data);
        break;
      case 'tokenDumped':
        this.handlers.onTokenDumped?.(msg.data);
        break;
    }
  }

  send(data) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(data));
    }
  }

  scheduleReconnect() {
    this.reconnectAttempts++;
    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      console.log('Max reconnect attempts reached, switching to demo mode');
      this.handlers.onMockMode?.();
      // Start demo mode with local simulation
      this.startDemoMode();
      return;
    }

    setTimeout(() => {
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
      this.connect();
    }, this.reconnectDelay);
  }

  startDemoMode() {
    // Generate demo data locally when backend is unavailable
    const DemoDataGenerator = {
      solPrice: 150,
      tokens: new Map(),
      themes: [
        { names: ['DOGE', 'DOGGO', 'DOGEKING', 'DOGECEO', 'SHIBADOG', 'DOGWIF', 'DOGEMOON', 'DOGEFATHER'], cluster: 'doge', color: '#f59e0b' },
        { names: ['PEPE', 'PEPECOIN', 'PEPEARMY', 'FROGGY', 'PEPEKING', 'GIGAPEPE', 'PEPEMOON', 'PEPECEO'], cluster: 'pepe', color: '#22c55e' },
        { names: ['AI', 'AICOIN', 'AIGPT', 'CHATAI', 'DEGENAI', 'AIAGENT', 'AIKING', 'AISOL'], cluster: 'ai', color: '#3b82f6' },
        { names: ['TRUMP', 'MAGA', 'TRUMPUMP', 'AMERICOIN', 'FREEDOM', 'EAGLE', 'PATRIOT'], cluster: 'politics', color: '#ef4444' },
        { names: ['CAT', 'CATCOIN', 'KITTY', 'MEOW', 'NYANCAT', 'CATKING', 'CATDOG', 'KITTENS'], cluster: 'cat', color: '#ec4899' },
        { names: ['BONK', 'BONKKING', 'MEGABONK', 'BONKINU', 'BONKDOGE', 'BONKSOL'], cluster: 'bonk', color: '#f97316' },
        { names: ['MOON', 'MOONSHOT', 'MOONKING', 'MOONRISE', 'FULLMOON', 'MOONDOGE'], cluster: 'space', color: '#8b5cf6' },
        { names: ['ELON', 'ELONMUSK', 'ELONDOGE', 'ELONKING', 'ELONSOL', 'ELONAI'], cluster: 'elon', color: '#06b6d4' },
        { names: ['WIF', 'DOGWIF', 'CATWIF', 'BONKWIF', 'WIFHAT', 'WIFKING'], cluster: 'wif', color: '#84cc16' },
        { names: ['CHAD', 'GIGACHAD', 'CHADCOIN', 'CHADSOL', 'MEGACHAD', 'ALPCHAD'], cluster: 'chad', color: '#a855f7' }
      ],

      generateMint() {
        const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz123456789';
        return Array.from({length: 44}, () => chars[Math.floor(Math.random() * chars.length)]).join('');
      },

      init() {
        this.themes.forEach(theme => {
          theme.names.forEach(symbol => {
            const mint = this.generateMint();
            const mcapSol = 80 + Math.random() * 3000;
            const createdAt = Date.now() - Math.random() * 12 * 3600 * 1000;
            this.tokens.set(mint, {
              mint,
              name: symbol + ' Token',
              symbol,
              description: `The official ${symbol} meme token.`,
              imageUri: '',
              marketCapSol: mcapSol,
              marketCapUsd: mcapSol * this.solPrice,
              priceUsd: (mcapSol * this.solPrice) / 1e9,
              priceChange5m: (Math.random() - 0.4) * 40,
              volume5m: Math.random() * 5000,
              buys5m: Math.floor(Math.random() * 50),
              sells5m: Math.floor(Math.random() * 30),
              createdAt,
              ageSeconds: (Date.now() - createdAt) / 1000,
              lastTradeAt: Date.now(),
              isBuy: Math.random() > 0.4,
              cluster: theme.cluster,
              _momentum: (Math.random() - 0.4) * 0.05
            });
          });
        });
        return Array.from(this.tokens.values());
      },

      tick() {
        const updates = [];
        for (const [mint, token] of this.tokens) {
          if (Math.random() < 0.15) {
            token._momentum += (Math.random() - 0.5) * 0.03;
            token._momentum = Math.max(-0.12, Math.min(0.12, token._momentum));

            if (Math.random() < 0.04) token._momentum = 0.08 + Math.random() * 0.12;
            if (Math.random() < 0.02) token._momentum = -0.08 - Math.random() * 0.1;

            const prevMcap = token.marketCapUsd;
            token.marketCapSol = Math.max(50, token.marketCapSol * (1 + token._momentum));
            token.marketCapUsd = token.marketCapSol * this.solPrice;
            token.priceChange5m = ((token.marketCapUsd - prevMcap) / prevMcap) * 100;
            token.volume5m = Math.max(0, token.volume5m + (Math.random() - 0.4) * 500);
            token.buys5m = Math.max(0, token.buys5m + Math.floor((Math.random() - 0.3) * 5));
            token.sells5m = Math.max(0, token.sells5m + Math.floor((Math.random() - 0.5) * 3));
            token.isBuy = token._momentum > 0;
            token.ageSeconds = (Date.now() - token.createdAt) / 1000;
            token.lastTradeAt = Date.now();
            updates.push({...token});
          }
        }
        return updates;
      }
    };

    const snapshot = DemoDataGenerator.init();
    this.handlers.onSnapshot?.(snapshot);

    setInterval(() => {
      const updates = DemoDataGenerator.tick();
      if (updates.length > 0) {
        this.handlers.onTokens?.(Array.from(DemoDataGenerator.tokens.values()));
      }
    }, 1000);
  }

  close() {
    this.ws?.close();
  }
}
