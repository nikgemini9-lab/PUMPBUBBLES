// Cluster detection using token symbol/description similarity
const CLUSTER_PATTERNS = [
  { id: 'doge', pattern: /doge|shiba|shib|inu$/i, color: 0xf59e0b },
  { id: 'pepe', pattern: /pepe|frog|froggy|kek/i, color: 0x22c55e },
  { id: 'ai', pattern: /^ai|gpt|llm|neural|robot|agent$/i, color: 0x3b82f6 },
  { id: 'politics', pattern: /trump|maga|biden|america|freedom|eagle|patriot/i, color: 0xef4444 },
  { id: 'cat', pattern: /cat|kitty|meow|nyan|kitten|feline/i, color: 0xec4899 },
  { id: 'bonk', pattern: /bonk/i, color: 0xf97316 },
  { id: 'space', pattern: /moon|mars|astro|nasa|rocket|space|galaxy/i, color: 0x8b5cf6 },
  { id: 'elon', pattern: /elon|musk|tesla|spacex/i, color: 0x06b6d4 },
  { id: 'wif', pattern: /wif|hat/i, color: 0x84cc16 },
  { id: 'chad', pattern: /chad|alpha|sigma|gigachad/i, color: 0xa855f7 },
  { id: 'sol', pattern: /^sol|solana/i, color: 0x9945ff },
];

const DEFAULT_CLUSTER = { id: 'other', color: 0x64748b };

function detectCluster(token) {
  // Already has a cluster set (from backend mock)
  if (token.cluster) {
    const found = CLUSTER_PATTERNS.find(c => c.id === token.cluster);
    return found || DEFAULT_CLUSTER;
  }

  const text = `${token.symbol} ${token.name} ${token.description}`.toLowerCase();
  for (const cluster of CLUSTER_PATTERNS) {
    if (cluster.pattern.test(text)) return cluster;
  }
  return DEFAULT_CLUSTER;
}

// Cluster center positions (evenly distributed around screen)
function getClusterCenterPosition(clusterId, width, height) {
  const clusters = ['doge', 'pepe', 'ai', 'politics', 'cat', 'bonk', 'space', 'elon', 'wif', 'chad', 'sol', 'other'];
  const idx = clusters.indexOf(clusterId);
  const count = clusters.length;
  const angle = (idx / count) * Math.PI * 2;
  const radius = Math.min(width, height) * 0.28;
  return {
    x: width / 2 + Math.cos(angle) * radius,
    y: height / 2 + Math.sin(angle) * radius
  };
}

export class TokenManager {
  constructor(state) {
    this.state = state;
    this.bubbles = new Map(); // mint -> bubble data (for physics + renderer)
    this.pendingPumps = new Set();
    this.pendingDumps = new Set();
  }

  getBubbleRadius(token) {
    const { sizeMode, width, height } = this.state;
    const area = width * height;
    const maxRadius = Math.min(width, height) * 0.1;
    const minRadius = 20;

    let value = 0;
    switch (sizeMode) {
      case 'volume':
        value = Math.sqrt(token.volume5m || 0);
        break;
      case 'change':
        value = Math.max(0, token.priceChange5m || 0);
        break;
      case 'marketcap':
      default:
        value = Math.sqrt(token.marketCapUsd || 0);
        break;
    }

    // Normalize: use sqrt scaling so huge tokens don't dominate
    const normalized = Math.sqrt(value) / 200;
    return Math.max(minRadius, Math.min(maxRadius, normalized * 80));
  }

  createBubble(token) {
    const cluster = detectCluster(token);
    const center = getClusterCenterPosition(
      cluster.id,
      this.state.width,
      this.state.height
    );

    // Start near cluster center with some jitter
    const jitter = 80;
    const x = center.x + (Math.random() - 0.5) * jitter;
    const y = center.y + (Math.random() - 0.5) * jitter;

    const radius = this.getBubbleRadius(token);

    return {
      ...token,
      x,
      y,
      vx: (Math.random() - 0.5) * 2,
      vy: (Math.random() - 0.5) * 2,
      radius,
      targetRadius: radius,
      cluster: cluster.id,
      clusterColor: cluster.color,
      clusterCenterX: center.x,
      clusterCenterY: center.y,
      isPumping: false,
      isDumping: false,
      pumpTimer: 0,
      dumpTimer: 0,
      spawnTime: Date.now()
    };
  }

  meetsFilters(token) {
    if (token.marketCapUsd < this.state.mcapThreshold) return false;
    if (this.state.maxAgeSeconds !== Infinity && token.ageSeconds > this.state.maxAgeSeconds) return false;
    return true;
  }

  loadSnapshot(tokens) {
    this.bubbles.clear();
    tokens.forEach(token => {
      if (this.meetsFilters(token)) {
        this.bubbles.set(token.mint, this.createBubble(token));
      }
    });
  }

  updateTokens(tokens) {
    const seen = new Set();
    tokens.forEach(token => {
      seen.add(token.mint);
      if (this.meetsFilters(token)) {
        const existing = this.bubbles.get(token.mint);
        if (existing) {
          // Update existing bubble data, keep physics state
          const newRadius = this.getBubbleRadius(token);
          const cluster = detectCluster(token);
          const center = getClusterCenterPosition(cluster.id, this.state.width, this.state.height);

          Object.assign(existing, token, {
            targetRadius: newRadius,
            cluster: cluster.id,
            clusterColor: cluster.color,
            clusterCenterX: center.x,
            clusterCenterY: center.y
          });
        } else {
          this.bubbles.set(token.mint, this.createBubble(token));
        }
      } else {
        this.bubbles.delete(token.mint);
      }
    });
  }

  addToken(token) {
    if (!this.meetsFilters(token)) return;
    if (!this.bubbles.has(token.mint)) {
      this.bubbles.set(token.mint, this.createBubble(token));
    }
  }

  removeToken(mint) {
    this.bubbles.delete(mint);
  }

  handlePump(token) {
    const bubble = this.bubbles.get(token.mint);
    if (bubble) {
      Object.assign(bubble, token);
      bubble.targetRadius = this.getBubbleRadius(token);
      bubble.isPumping = true;
      bubble.pumpTimer = 1.0;
    }
  }

  handleDump(token) {
    const bubble = this.bubbles.get(token.mint);
    if (bubble) {
      Object.assign(bubble, token);
      bubble.targetRadius = this.getBubbleRadius(token);
      bubble.isDumping = true;
      bubble.dumpTimer = 1.0;
    }
  }

  getBubbles() {
    return this.bubbles;
  }

  // Called by UI when filters change
  refilter() {
    for (const [mint, bubble] of this.bubbles) {
      if (!this.meetsFilters(bubble)) {
        this.bubbles.delete(mint);
      }
    }
  }

  // Called when size mode changes
  recalculateSizes() {
    for (const bubble of this.bubbles.values()) {
      bubble.targetRadius = this.getBubbleRadius(bubble);
    }
  }
}
