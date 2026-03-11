const WebSocket = require('ws');
const fetch = require('node-fetch');

// Pump.fun program ID on Solana
const PUMP_FUN_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';

// Helius websocket for real-time Solana events (free tier available)
// Falls back to polling pump.fun API if no RPC WS available
const HELIUS_API_KEY = process.env.HELIUS_API_KEY || '';
const SOLANA_RPC_WS = process.env.SOLANA_RPC_WS || 'wss://api.mainnet-beta.solana.com';

class PumpFunListener {
  constructor(tokenTracker) {
    this.tokenTracker = tokenTracker;
    this.ws = null;
    this.reconnectDelay = 1000;
    this.maxReconnectDelay = 30000;
    this.running = false;
    this.subscriptionId = null;
    this.solPrice = 150;
    this.mockMode = false;
    this.mockInterval = null;

    // Fetch SOL price periodically
    this.priceInterval = setInterval(() => this.fetchSolPrice(), 60000);
    this.fetchSolPrice();
  }

  async fetchSolPrice() {
    try {
      const res = await fetch(
        'https://api.coingecko.com/api/v3/simple/price?ids=solana&vs_currencies=usd',
        { timeout: 5000 }
      );
      if (res.ok) {
        const data = await res.json();
        this.solPrice = data?.solana?.usd || this.solPrice;
        console.log(`SOL price: $${this.solPrice}`);
      }
    } catch (e) {
      console.warn('Failed to fetch SOL price, using cached:', this.solPrice);
    }
  }

  start() {
    this.running = true;

    // Try pump.fun websocket first
    this.connectPumpFunWs();
  }

  connectPumpFunWs() {
    if (!this.running) return;

    console.log('Connecting to pump.fun WebSocket...');

    try {
      // Pump.fun has a public websocket for trade events
      this.ws = new WebSocket('wss://frontend-api.pump.fun/socket.io/?EIO=4&transport=websocket');

      this.ws.on('open', () => {
        console.log('Connected to pump.fun WebSocket');
        this.reconnectDelay = 1000;

        // Socket.io handshake
        this.ws.send('40');
      });

      this.ws.on('message', (data) => {
        const msg = data.toString();
        this.handlePumpFunMessage(msg);
      });

      this.ws.on('close', () => {
        console.log('pump.fun WS disconnected, falling back to mock mode');
        this.scheduleReconnect();
      });

      this.ws.on('error', (err) => {
        console.error('pump.fun WS error:', err.message);
        this.enableMockMode();
      });

    } catch (err) {
      console.error('Failed to connect to pump.fun WS:', err.message);
      this.enableMockMode();
    }
  }

  handlePumpFunMessage(msg) {
    try {
      // Socket.io ping/pong
      if (msg === '2') {
        this.ws.send('3');
        return;
      }

      // Socket.io connect ack
      if (msg.startsWith('0')) {
        // Subscribe to trade events
        this.ws.send('42["subscribeNewToken"]');
        console.log('Subscribed to new token events');
        return;
      }

      // Parse socket.io message format: 42["event", data]
      if (msg.startsWith('42')) {
        const jsonStr = msg.slice(2);
        const [event, data] = JSON.parse(jsonStr);

        if (event === 'newToken' || event === 'tradeCreated') {
          this.processTradeData(data);
        }
      }
    } catch (e) {
      // Silently ignore parse errors
    }
  }

  processTradeData(data) {
    if (!data || !data.mint) return;

    const event = {
      mint: data.mint,
      name: data.name,
      symbol: data.symbol,
      description: data.description,
      imageUri: data.image_uri || data.imageUri,
      marketCapSol: parseFloat(data.market_cap || data.marketCapSol || 0),
      solAmount: parseFloat(data.sol_amount || data.solAmount || 0),
      tokenAmount: parseFloat(data.token_amount || data.tokenAmount || 0),
      isBuy: data.is_buy !== undefined ? data.is_buy : data.isBuy !== undefined ? data.isBuy : true,
      virtualSolReserves: parseFloat(data.virtual_sol_reserves || data.virtualSolReserves || 0),
      virtualTokenReserves: parseFloat(data.virtual_token_reserves || data.virtualTokenReserves || 0),
      timestamp: data.timestamp || Date.now(),
      solPrice: this.solPrice,
      creator: data.creator,
      bondingCurveKey: data.bonding_curve || data.bondingCurveKey
    };

    this.tokenTracker.processTradeEvent(event);
  }

  enableMockMode() {
    if (this.mockMode) return;
    this.mockMode = true;
    console.log('Enabling mock mode with simulated pump.fun data...');
    this.startMockData();
  }

  startMockData() {
    // Generate realistic mock tokens for demo/development
    const mockTokens = this.generateMockTokens();

    // Seed initial tokens
    mockTokens.forEach(token => {
      this.tokenTracker.processTradeEvent(token);
    });

    // Simulate live trades
    this.mockInterval = setInterval(() => {
      this.simulateTrade(mockTokens);
    }, 800);
  }

  generateMockTokens() {
    const themes = [
      { names: ['DOGE', 'DOGGO', 'DOGEKING', 'DOGECEO', 'SHIBADOG', 'DOGWIF', 'DOGEMOON'], cluster: 'doge' },
      { names: ['PEPE', 'PEPECOIN', 'PEPEARMY', 'FROGGY', 'PEPEKING', 'GIGAPEPE'], cluster: 'pepe' },
      { names: ['AI', 'AICOIN', 'AIGPT', 'CHATAI', 'DEGENAI', 'AIAGENT', 'AIKING'], cluster: 'ai' },
      { names: ['TRUMP', 'MAGA', 'TRUMPUMP', 'AMERICOIN', 'FREEDOM'], cluster: 'politics' },
      { names: ['CAT', 'CATCOIN', 'KITTY', 'MEOWCOIN', 'NYANCAT', 'CATKING'], cluster: 'cat' },
      { names: ['MOON', 'TOTHE MOON', 'MOONSHOT', 'MOONKING', 'MOONRISE'], cluster: 'space' },
      { names: ['BONK', 'BONKKING', 'MEGABONK', 'BONKINU'], cluster: 'bonk' },
      { names: ['SOL', 'SOLKING', 'SOLANA2', 'SOLANIUM'], cluster: 'sol' },
      { names: ['WIF', 'WIFHAT', 'DOGWIFHAT', 'CATWIF'], cluster: 'wif' },
      { names: ['ELON', 'ELONMUSK', 'ELONDOG', 'ELONCOIN'], cluster: 'elon' }
    ];

    const tokens = [];
    const now = Date.now();

    themes.forEach(theme => {
      theme.names.forEach((symbol, i) => {
        const marketCapSol = 100 + Math.random() * 5000;
        const virtualSolReserves = 30 + Math.random() * 200;
        const virtualTokenReserves = 1000000000 * Math.random();
        const createdAt = now - Math.random() * 24 * 60 * 60 * 1000;

        tokens.push({
          mint: this.generateMockMint(),
          name: symbol + ' Token',
          symbol,
          description: `The official ${symbol} token on Pump.fun. ${theme.cluster} themed meme coin.`,
          imageUri: '',
          marketCapSol,
          solAmount: 0.1 + Math.random() * 10,
          tokenAmount: 1000 + Math.random() * 1000000,
          isBuy: Math.random() > 0.3,
          virtualSolReserves,
          virtualTokenReserves,
          timestamp: now,
          solPrice: this.solPrice,
          createdAt,
          cluster: theme.cluster,
          _baseMarketCap: marketCapSol,
          _momentum: (Math.random() - 0.4) * 0.1
        });
      });
    });

    return tokens;
  }

  simulateTrade(tokens) {
    if (tokens.length === 0) return;

    // Pick random token to update
    const token = tokens[Math.floor(Math.random() * tokens.length)];

    // Drift market cap with momentum
    token._momentum += (Math.random() - 0.5) * 0.02;
    token._momentum = Math.max(-0.15, Math.min(0.15, token._momentum));
    token.marketCapSol = Math.max(50, token.marketCapSol * (1 + token._momentum));

    // Occasional big pump
    if (Math.random() < 0.05) {
      token.marketCapSol *= 1.5 + Math.random() * 2;
      token._momentum = 0.1;
    }

    // Occasional dump
    if (Math.random() < 0.03) {
      token.marketCapSol *= 0.3 + Math.random() * 0.4;
      token._momentum = -0.1;
    }

    token.isBuy = token._momentum > 0;
    token.solAmount = 0.05 + Math.random() * 5;
    token.virtualSolReserves = token.marketCapSol * 0.1;
    token.timestamp = Date.now();

    this.tokenTracker.processTradeEvent({ ...token, solPrice: this.solPrice });
  }

  generateMockMint() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz123456789';
    let result = '';
    for (let i = 0; i < 44; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return result;
  }

  scheduleReconnect() {
    if (!this.running) return;
    if (this.ws) {
      this.ws.removeAllListeners();
      this.ws = null;
    }

    // After 3 failed reconnects, switch to mock mode
    if (this.reconnectDelay >= 4000) {
      this.enableMockMode();
      return;
    }

    console.log(`Reconnecting in ${this.reconnectDelay}ms...`);
    setTimeout(() => {
      this.reconnectDelay = Math.min(this.reconnectDelay * 2, this.maxReconnectDelay);
      this.connectPumpFunWs();
    }, this.reconnectDelay);
  }

  stop() {
    this.running = false;
    clearInterval(this.priceInterval);
    clearInterval(this.mockInterval);
    if (this.ws) {
      this.ws.close();
    }
  }
}

module.exports = PumpFunListener;
