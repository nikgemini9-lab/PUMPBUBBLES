import * as PIXI from 'pixi.js';

// Color utilities
function hexToRgb(hex) {
  return {
    r: ((hex >> 16) & 0xff) / 255,
    g: ((hex >> 8) & 0xff) / 255,
    b: (hex & 0xff) / 255
  };
}

function lerpColor(a, b, t) {
  return {
    r: a.r + (b.r - a.r) * t,
    g: a.g + (b.g - a.g) * t,
    b: a.b + (b.b - a.b) * t
  };
}

function rgbToHex(c) {
  const r = Math.round(Math.max(0, Math.min(255, c.r * 255)));
  const g = Math.round(Math.max(0, Math.min(255, c.g * 255)));
  const b = Math.round(Math.max(0, Math.min(255, c.b * 255)));
  return (r << 16) | (g << 8) | b;
}

// Manage a single bubble's PIXI graphics
class BubbleSprite {
  constructor(app, bubble) {
    this.app = app;
    this.mint = bubble.mint;

    // Container for the bubble
    this.container = new PIXI.Container();
    this.container.interactive = true;
    this.container.buttonMode = true;

    // Background glow circle
    this.glow = new PIXI.Graphics();
    this.container.addChild(this.glow);

    // Main bubble circle
    this.circle = new PIXI.Graphics();
    this.container.addChild(this.circle);

    // Highlight (inner shine)
    this.highlight = new PIXI.Graphics();
    this.container.addChild(this.highlight);

    // Text label
    this.label = new PIXI.Text('', {
      fontFamily: 'Segoe UI, system-ui, sans-serif',
      fontSize: 14,
      fontWeight: 'bold',
      fill: 0xffffff,
      align: 'center',
      dropShadow: false,
    });
    this.label.anchor.set(0.5, 0.5);
    this.container.addChild(this.label);

    this.lastRadius = 0;
    this.lastColor = 0;
    this.popTimer = 0;
    this.spawnScale = 0; // for spawn animation
    this.born = Date.now();

    app.stage.addChild(this.container);
    this.update(bubble, true);
  }

  update(bubble, forceRedraw = false) {
    const radius = bubble.radius;
    const color = this.getColor(bubble);
    const radiusChanged = Math.abs(radius - this.lastRadius) > 0.5;
    const colorChanged = color !== this.lastColor;

    if (radiusChanged || colorChanged || forceRedraw) {
      this.drawBubble(radius, color, bubble);
      this.lastRadius = radius;
      this.lastColor = color;
    }

    // Spawn animation
    const age = (Date.now() - this.born) / 300; // 300ms spawn
    const spawnScale = Math.min(1, age);

    // Pump / dump scale pulse
    let scaleBoost = 1;
    if (bubble.isPumping && bubble.pumpTimer > 0) {
      scaleBoost = 1 + Math.sin(bubble.pumpTimer * Math.PI) * 0.15;
    } else if (bubble.isDumping && bubble.dumpTimer > 0) {
      scaleBoost = 1 - Math.sin(bubble.dumpTimer * Math.PI) * 0.1;
    }

    const finalScale = spawnScale * scaleBoost;
    this.container.scale.set(finalScale);
    this.container.position.set(bubble.x, bubble.y);

    // Update label
    const symbol = bubble.symbol || bubble.name || '?';
    const displaySymbol = symbol.length > 8 ? symbol.slice(0, 7) + '…' : symbol;
    this.label.text = displaySymbol;
    this.label.style.fontSize = Math.max(8, Math.min(16, radius * 0.4));
    this.label.style.fill = bubble.isDumping ? 0xff6666 : 0xffffff;
  }

  getColor(bubble) {
    const baseColor = bubble.clusterColor || 0x6366f1;

    // Tint based on price change
    const change = bubble.priceChange5m || 0;
    if (change > 20) return rgbToHex(lerpColor(hexToRgb(baseColor), { r: 0, g: 1, b: 0.4 }, 0.4));
    if (change > 5) return rgbToHex(lerpColor(hexToRgb(baseColor), { r: 0.2, g: 0.9, b: 0.2 }, 0.2));
    if (change < -20) return rgbToHex(lerpColor(hexToRgb(baseColor), { r: 1, g: 0, b: 0 }, 0.4));
    if (change < -5) return rgbToHex(lerpColor(hexToRgb(baseColor), { r: 0.9, g: 0.2, b: 0.2 }, 0.2));
    return baseColor;
  }

  drawBubble(radius, color, bubble) {
    const r = hexToRgb(color);

    // Glow
    this.glow.clear();
    const glowRadius = radius * 1.4;
    const glowAlpha = bubble.isPumping ? 0.5 : 0.2;
    for (let i = 3; i >= 0; i--) {
      const gr = glowRadius - i * 6;
      const alpha = glowAlpha * (1 - i / 4);
      this.glow.beginFill(color, alpha);
      this.glow.drawCircle(0, 0, gr);
      this.glow.endFill();
    }

    // Main bubble body with gradient-like layered fills
    this.circle.clear();
    // Outer dark ring
    this.circle.beginFill(rgbToHex({ r: r.r * 0.4, g: r.g * 0.4, b: r.b * 0.4 }), 0.95);
    this.circle.drawCircle(0, 0, radius);
    this.circle.endFill();
    // Inner fill
    this.circle.beginFill(rgbToHex({ r: r.r * 0.7, g: r.g * 0.7, b: r.b * 0.7 }), 0.9);
    this.circle.drawCircle(0, 0, radius * 0.9);
    this.circle.endFill();
    // Bright center
    this.circle.beginFill(color, 0.85);
    this.circle.drawCircle(0, 0, radius * 0.75);
    this.circle.endFill();

    // Top-left highlight (specular)
    this.highlight.clear();
    this.highlight.beginFill(0xffffff, 0.35);
    this.highlight.drawEllipse(-radius * 0.25, -radius * 0.3, radius * 0.35, radius * 0.2);
    this.highlight.endFill();

    // Smaller bright spot
    this.highlight.beginFill(0xffffff, 0.55);
    this.highlight.drawCircle(-radius * 0.28, -radius * 0.32, radius * 0.1);
    this.highlight.endFill();
  }

  startPop() {
    this.popTimer = 1;
  }

  destroy() {
    this.container.parent?.removeChild(this.container);
    this.container.destroy({ children: true });
  }
}

export class BubbleRenderer {
  constructor(containerId, width, height) {
    this.width = width;
    this.height = height;
    this.sprites = new Map(); // mint -> BubbleSprite
    this.hoveredMint = null;
    this.tooltip = document.getElementById('tooltip');

    // Initialize PixiJS app
    this.app = new PIXI.Application({
      width,
      height,
      backgroundColor: 0x050510,
      antialias: true,
      resolution: window.devicePixelRatio || 1,
      autoDensity: true,
      powerPreference: 'high-performance'
    });

    const container = document.getElementById(containerId);
    container.appendChild(this.app.view);

    // Stage interaction
    this.app.stage.interactive = true;
    this.app.stage.hitArea = new PIXI.Rectangle(0, 0, width, height);

    // Background starfield
    this.createBackground();

    this.onBubbleClick = null;
    this.onBubbleHover = null;
  }

  createBackground() {
    const bg = new PIXI.Graphics();
    // Deep space gradient-like background
    bg.beginFill(0x050510);
    bg.drawRect(0, 0, this.width, this.height);
    bg.endFill();

    // Stars
    for (let i = 0; i < 200; i++) {
      const x = Math.random() * this.width;
      const y = Math.random() * this.height;
      const size = Math.random() * 1.5;
      const alpha = 0.1 + Math.random() * 0.4;
      bg.beginFill(0x8888ff, alpha);
      bg.drawCircle(x, y, size);
      bg.endFill();
    }

    this.app.stage.addChildAt(bg, 0);
    this.bgGraphics = bg;
  }

  update(bubbles, dt) {
    const seen = new Set();

    for (const [mint, bubble] of bubbles) {
      seen.add(mint);

      if (!this.sprites.has(mint)) {
        const sprite = new BubbleSprite(this.app, bubble);

        // Set up interactions
        sprite.container.on('pointerover', () => this.onHover(mint, bubble));
        sprite.container.on('pointerout', () => this.onHoverOut());
        sprite.container.on('pointertap', () => this.onClick(mint, bubble));

        this.sprites.set(mint, sprite);
      } else {
        const sprite = this.sprites.get(mint);
        sprite.update(bubble);

        // Update interaction data for tooltip
        if (this.hoveredMint === mint) {
          this.updateTooltipData(bubble);
        }
      }
    }

    // Remove sprites no longer in bubbles
    for (const [mint, sprite] of this.sprites) {
      if (!seen.has(mint)) {
        this.animateRemove(sprite);
        this.sprites.delete(mint);
      }
    }
  }

  animateRemove(sprite) {
    // Quick shrink animation before destroying
    const container = sprite.container;
    let scale = container.scale.x;
    const shrink = () => {
      scale *= 0.85;
      container.scale.set(scale);
      if (scale > 0.05) {
        requestAnimationFrame(shrink);
      } else {
        sprite.destroy();
      }
    };
    shrink();
  }

  onHover(mint, bubble) {
    this.hoveredMint = mint;
    this.updateTooltipData(bubble);
    this.tooltip.classList.add('visible');
    document.body.style.cursor = 'pointer';
  }

  updateTooltipData(bubble) {
    document.getElementById('tt-symbol').textContent = bubble.symbol || '?';
    document.getElementById('tt-name').textContent = bubble.name || bubble.symbol;
    document.getElementById('tt-mcap').textContent = formatUsd(bubble.marketCapUsd);
    document.getElementById('tt-volume').textContent = formatUsd(bubble.volume5m);

    const change = bubble.priceChange5m || 0;
    const changeEl = document.getElementById('tt-change');
    changeEl.textContent = (change >= 0 ? '+' : '') + change.toFixed(2) + '%';
    changeEl.className = 'tooltip-val ' + (change >= 0 ? 'green' : 'red');

    document.getElementById('tt-age').textContent = formatAge(bubble.ageSeconds || 0);
    document.getElementById('tt-trades').textContent = `${bubble.buys5m || 0}B / ${bubble.sells5m || 0}S`;

    // Position tooltip
    this.tooltip.style.display = 'block';
  }

  onHoverOut() {
    this.hoveredMint = null;
    this.tooltip.classList.remove('visible');
    document.body.style.cursor = 'default';
  }

  onClick(mint, bubble) {
    const url = `https://dexscreener.com/solana/${mint}`;
    window.open(url, '_blank', 'noopener');
  }

  resize(width, height) {
    this.width = width;
    this.height = height;
    this.app.renderer.resize(width, height);
    this.app.stage.hitArea = new PIXI.Rectangle(0, 0, width, height);

    // Redraw background
    if (this.bgGraphics) {
      this.bgGraphics.parent?.removeChild(this.bgGraphics);
      this.bgGraphics.destroy();
    }
    this.createBackground();
  }
}

// Track tooltip position on mousemove
document.addEventListener('mousemove', (e) => {
  const tooltip = document.getElementById('tooltip');
  if (!tooltip) return;
  const pad = 12;
  const tw = tooltip.offsetWidth;
  const th = tooltip.offsetHeight;
  let tx = e.clientX + pad;
  let ty = e.clientY + pad;
  if (tx + tw > window.innerWidth) tx = e.clientX - tw - pad;
  if (ty + th > window.innerHeight) ty = e.clientY - th - pad;
  tooltip.style.left = tx + 'px';
  tooltip.style.top = ty + 'px';
});

function formatUsd(value) {
  if (!value || isNaN(value)) return '$0';
  if (value >= 1e6) return '$' + (value / 1e6).toFixed(2) + 'M';
  if (value >= 1e3) return '$' + (value / 1e3).toFixed(2) + 'K';
  return '$' + value.toFixed(2);
}

function formatAge(seconds) {
  if (seconds < 60) return Math.floor(seconds) + 's';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h';
  return Math.floor(seconds / 86400) + 'd';
}
