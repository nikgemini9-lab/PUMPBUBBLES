import { BubbleRenderer } from './renderer.js';
import { PhysicsEngine } from './physics.js';
import { WebSocketClient } from './wsClient.js';
import { TokenManager } from './tokenManager.js';
import { UI } from './ui.js';

// App state
const state = {
  tokens: new Map(),
  sizeMode: 'marketcap', // 'marketcap' | 'volume' | 'change'
  mcapThreshold: 10000,
  maxAgeSeconds: Infinity,
  width: window.innerWidth,
  height: window.innerHeight
};

// Initialize components
const renderer = new BubbleRenderer('canvas-container', state.width, state.height);
const physics = new PhysicsEngine(state.width, state.height);
const tokenManager = new TokenManager(state);
const ui = new UI(state, tokenManager, physics, renderer);

let loadingHidden = false;
function hideLoading() {
  if (loadingHidden) return;
  loadingHidden = true;
  const loading = document.getElementById('loading');
  if (loading) {
    loading.classList.add('hidden');
    setTimeout(() => loading.remove(), 600);
  }
}

// WebSocket connection
const wsClient = new WebSocketClient(
  `ws://${location.hostname}:3001`,
  {
    onSnapshot: (tokens) => {
      tokenManager.loadSnapshot(tokens);
      hideLoading();
    },
    onTokenAdded: (token) => {
      tokenManager.addToken(token);
      ui.showActivity(token, 'new');
    },
    onTokenRemoved: (mint) => {
      tokenManager.removeToken(mint);
    },
    onTokens: (tokens) => {
      tokenManager.updateTokens(tokens);
    },
    onTokenPumped: (token) => {
      tokenManager.handlePump(token);
      ui.showActivity(token, 'pump');
    },
    onTokenDumped: (token) => {
      tokenManager.handleDump(token);
      ui.showActivity(token, 'dump');
    },
    onConnect: () => {
      ui.setConnectionStatus('connected');
    },
    onDisconnect: () => {
      ui.setConnectionStatus('disconnected');
    },
    onMockMode: () => {
      ui.setConnectionStatus('mock');
      hideLoading();
    }
  }
);

// Main animation loop
let lastTime = 0;
let statsTimer = 0;

function animate(time) {
  const dt = Math.min((time - lastTime) / 1000, 0.05);
  lastTime = time;
  statsTimer += dt;

  const bubbles = tokenManager.getBubbles();

  // Physics step
  physics.tick(bubbles);

  // Render
  renderer.update(bubbles, dt);

  // Update HUD every ~500ms
  if (statsTimer > 0.5) {
    statsTimer = 0;
    ui.updateStats(bubbles);
  }

  requestAnimationFrame(animate);
}

// Handle resize
window.addEventListener('resize', () => {
  state.width = window.innerWidth;
  state.height = window.innerHeight;
  renderer.resize(state.width, state.height);
  physics.resize(state.width, state.height);
});

// Start
requestAnimationFrame(animate);
wsClient.connect();
