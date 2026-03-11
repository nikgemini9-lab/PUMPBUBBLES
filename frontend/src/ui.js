// UI controls and HUD management

const MCAP_LEVELS = [10000, 50000, 100000, 250000, 500000, 1000000];
const MCAP_LABELS = ['$10K', '$50K', '$100K', '$250K', '$500K', '$1M'];
const AGE_LEVELS = [300, 1800, 3600, 14400, Infinity];
const AGE_LABELS = ['5m', '30m', '1h', '4h', 'Any'];

const CLUSTER_COLORS = {
  doge: '#f59e0b',
  pepe: '#22c55e',
  ai: '#3b82f6',
  politics: '#ef4444',
  cat: '#ec4899',
  bonk: '#f97316',
  space: '#8b5cf6',
  elon: '#06b6d4',
  wif: '#84cc16',
  chad: '#a855f7',
  sol: '#9945ff',
  other: '#64748b'
};

export class UI {
  constructor(state, tokenManager, physics, renderer) {
    this.state = state;
    this.tokenManager = tokenManager;
    this.physics = physics;
    this.renderer = renderer;
    this.activityItems = [];
    this.maxActivityItems = 5;

    this.setupControls();
    this.buildLegend();
  }

  setupControls() {
    // Market cap slider
    const mcapSlider = document.getElementById('mcap-slider');
    const mcapValue = document.getElementById('mcap-value');
    mcapSlider.addEventListener('input', () => {
      const idx = parseInt(mcapSlider.value);
      const threshold = MCAP_LEVELS[idx];
      mcapValue.textContent = MCAP_LABELS[idx];
      this.state.mcapThreshold = threshold;
      this.tokenManager.refilter();
    });

    // Age slider
    const ageSlider = document.getElementById('age-slider');
    const ageValue = document.getElementById('age-value');
    ageSlider.addEventListener('input', () => {
      const idx = parseInt(ageSlider.value);
      const maxAge = AGE_LEVELS[idx];
      ageValue.textContent = AGE_LABELS[idx];
      this.state.maxAgeSeconds = maxAge;
      this.tokenManager.refilter();
    });

    // Size mode buttons
    const modeBtns = document.querySelectorAll('.mode-btn');
    modeBtns.forEach(btn => {
      btn.addEventListener('click', () => {
        modeBtns.forEach(b => b.classList.remove('active'));
        btn.classList.add('active');
        this.state.sizeMode = btn.dataset.mode;
        this.tokenManager.recalculateSizes();
      });
    });
  }

  buildLegend() {
    const container = document.getElementById('legend-items');
    Object.entries(CLUSTER_COLORS).forEach(([cluster, color]) => {
      const item = document.createElement('div');
      item.className = 'legend-item';
      item.innerHTML = `
        <div class="legend-dot" style="background:${color}"></div>
        <span>${cluster.charAt(0).toUpperCase() + cluster.slice(1)}</span>
      `;
      container.appendChild(item);
    });
  }

  setConnectionStatus(status) {
    const dot = document.getElementById('status-dot');
    const text = document.getElementById('status-text');

    dot.className = 'status-dot';
    switch (status) {
      case 'connected':
        dot.classList.add('connected');
        text.textContent = 'Live';
        break;
      case 'mock':
        dot.classList.add('mock');
        text.textContent = 'Demo Mode';
        break;
      default:
        text.textContent = 'Disconnected';
    }
  }

  updateStats(bubbles) {
    const tokens = Array.from(bubbles.values());
    const totalVolume = tokens.reduce((sum, t) => sum + (t.volume5m || 0), 0);
    const pumping = tokens.filter(t => (t.priceChange5m || 0) > 0).length;

    document.getElementById('stat-tokens').textContent = tokens.length;
    document.getElementById('stat-volume').textContent = formatUsd(totalVolume);
    document.getElementById('stat-pumping').textContent = pumping;
  }

  showActivity(token, type) {
    const feed = document.getElementById('activity-feed');
    const change = token.priceChange5m || 0;

    const item = document.createElement('div');
    item.className = `activity-item ${type}`;
    item.innerHTML = `
      <span>${type === 'new' ? '✦' : type === 'pump' ? '▲' : '▼'}</span>
      <span class="activity-symbol">${token.symbol}</span>
      <span class="activity-change ${change >= 0 ? 'up' : 'down'}">
        ${type === 'new' ? 'New' : (change >= 0 ? '+' : '') + change.toFixed(1) + '%'}
      </span>
      <span style="color:rgba(200,200,255,0.4);font-size:10px;margin-left:auto">
        ${formatUsd(token.marketCapUsd)}
      </span>
    `;

    feed.insertBefore(item, feed.firstChild);
    this.activityItems.push(item);

    // Keep max items
    while (this.activityItems.length > this.maxActivityItems) {
      const old = this.activityItems.shift();
      old.remove();
    }

    // Auto-remove after 5s
    setTimeout(() => {
      item.style.transition = 'opacity 0.5s';
      item.style.opacity = '0';
      setTimeout(() => {
        item.remove();
        const idx = this.activityItems.indexOf(item);
        if (idx > -1) this.activityItems.splice(idx, 1);
      }, 500);
    }, 5000);
  }
}

function formatUsd(value) {
  if (!value || isNaN(value)) return '$0';
  if (value >= 1e6) return '$' + (value / 1e6).toFixed(2) + 'M';
  if (value >= 1e3) return '$' + (value / 1e3).toFixed(2) + 'K';
  return '$' + value.toFixed(2);
}
