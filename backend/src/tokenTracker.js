const EventEmitter = require('events');

const PUMP_FUN_PROGRAM = '6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P';

class TokenTracker extends EventEmitter {
  constructor() {
    super();
    // Map of mint -> token data
    this.tokens = new Map();
    // Rolling volume windows (last 5 min)
    this.tradeHistory = new Map(); // mint -> [{timestamp, volumeUsd, priceUsd}]
    this.marketCapThreshold = 10000; // default $10k
    this.maxTokens = 500;

    // Periodic cleanup
    this.cleanupInterval = setInterval(() => this.cleanup(), 30000);
    // Periodic broadcast
    this.broadcastInterval = setInterval(() => {
      this.emit('update', this.getSnapshot());
    }, 2000);
  }

  setThreshold(threshold) {
    this.marketCapThreshold = threshold;
    this.emit('update', this.getSnapshot());
  }

  processTradeEvent(event) {
    const {
      mint,
      name,
      symbol,
      description,
      imageUri,
      marketCapSol,
      solAmount,
      tokenAmount,
      isBuy,
      timestamp,
      virtualSolReserves,
      virtualTokenReserves,
      solPrice,
      creator,
      bondingCurveKey
    } = event;

    if (!mint || !symbol) return;

    const solPriceUsd = solPrice || 150; // fallback SOL price
    const marketCapUsd = (marketCapSol || 0) * solPriceUsd;
    const tradeValueUsd = (solAmount || 0) * solPriceUsd;

    const now = Date.now();

    // Update trade history
    if (!this.tradeHistory.has(mint)) {
      this.tradeHistory.set(mint, []);
    }
    const history = this.tradeHistory.get(mint);
    history.push({ timestamp: now, volumeUsd: tradeValueUsd, isBuy });

    // Keep only last 5 minutes
    const cutoff = now - 5 * 60 * 1000;
    const recent = history.filter(h => h.timestamp > cutoff);
    this.tradeHistory.set(mint, recent);

    // Calculate 5min volume
    const volume5m = recent.reduce((sum, h) => sum + h.volumeUsd, 0);
    const buys5m = recent.filter(h => h.isBuy).length;
    const sells5m = recent.filter(h => !h.isBuy).length;

    const existing = this.tokens.get(mint);
    const prevMarketCap = existing?.marketCapUsd || 0;
    const prevPrice = existing?.priceUsd || 0;

    // Calculate price from reserves
    let priceUsd = 0;
    if (virtualSolReserves && virtualTokenReserves && virtualTokenReserves > 0) {
      const priceInSol = virtualSolReserves / virtualTokenReserves;
      priceUsd = priceInSol * solPriceUsd;
    }

    const priceChange5m = prevPrice > 0 ? ((priceUsd - prevPrice) / prevPrice) * 100 : 0;
    const createdAt = existing?.createdAt || now;
    const ageSeconds = (now - createdAt) / 1000;

    const tokenData = {
      mint,
      name: name || symbol,
      symbol,
      description: description || '',
      imageUri: imageUri || '',
      marketCapUsd,
      marketCapSol: marketCapSol || 0,
      priceUsd,
      priceChange5m,
      volume5m,
      buys5m,
      sells5m,
      createdAt,
      ageSeconds,
      lastTradeAt: now,
      isBuy,
      bondingCurveKey,
      creator
    };

    const wasAboveThreshold = existing && existing.marketCapUsd >= this.marketCapThreshold;
    const isAboveThreshold = marketCapUsd >= this.marketCapThreshold;

    if (isAboveThreshold) {
      const wasPumping = existing && existing.marketCapUsd < marketCapUsd;
      const isDumping = existing && existing.marketCapUsd > marketCapUsd * 1.1;

      this.tokens.set(mint, tokenData);

      if (!wasAboveThreshold) {
        this.emit('tokenAdded', tokenData);
      }

      if (wasPumping && priceChange5m > 10) {
        this.emit('tokenPumped', tokenData);
      } else if (isDumping && priceChange5m < -10) {
        this.emit('tokenDumped', tokenData);
      }

      // Enforce max tokens - remove least active
      if (this.tokens.size > this.maxTokens) {
        this.evictOldest();
      }
    } else if (wasAboveThreshold) {
      this.tokens.delete(mint);
      this.emit('tokenRemoved', mint);
    }
  }

  evictOldest() {
    let oldest = null;
    let oldestTime = Infinity;
    for (const [mint, token] of this.tokens) {
      if (token.lastTradeAt < oldestTime) {
        oldestTime = token.lastTradeAt;
        oldest = mint;
      }
    }
    if (oldest) {
      this.tokens.delete(oldest);
      this.emit('tokenRemoved', oldest);
    }
  }

  cleanup() {
    const now = Date.now();
    const staleThreshold = 10 * 60 * 1000; // 10 minutes no trades

    for (const [mint, token] of this.tokens) {
      if (now - token.lastTradeAt > staleThreshold) {
        this.tokens.delete(mint);
        this.tradeHistory.delete(mint);
        this.emit('tokenRemoved', mint);
      }
    }
  }

  getSnapshot() {
    return Array.from(this.tokens.values())
      .filter(t => t.marketCapUsd >= this.marketCapThreshold)
      .sort((a, b) => b.marketCapUsd - a.marketCapUsd)
      .slice(0, 300);
  }

  getTokenCount() {
    return this.tokens.size;
  }

  destroy() {
    clearInterval(this.cleanupInterval);
    clearInterval(this.broadcastInterval);
  }
}

module.exports = TokenTracker;
