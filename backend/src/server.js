const express = require('express');
const { WebSocketServer, WebSocket } = require('ws');
const http = require('http');
const cors = require('cors');
const TokenTracker = require('./tokenTracker');
const PumpFunListener = require('./pumpFunListener');

const app = express();
app.use(cors());
app.use(express.json());

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

const tokenTracker = new TokenTracker();
const pumpFunListener = new PumpFunListener(tokenTracker);

// Broadcast to all connected clients
function broadcast(data) {
  const message = JSON.stringify(data);
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(message);
    }
  });
}

// Forward token updates to all clients
tokenTracker.on('update', (tokens) => {
  broadcast({ type: 'tokens', data: tokens });
});

tokenTracker.on('tokenAdded', (token) => {
  broadcast({ type: 'tokenAdded', data: token });
});

tokenTracker.on('tokenRemoved', (mint) => {
  broadcast({ type: 'tokenRemoved', data: { mint } });
});

tokenTracker.on('tokenPumped', (token) => {
  broadcast({ type: 'tokenPumped', data: token });
});

tokenTracker.on('tokenDumped', (token) => {
  broadcast({ type: 'tokenDumped', data: token });
});

wss.on('connection', (ws) => {
  console.log('Client connected');

  // Send current token snapshot to new client
  const snapshot = tokenTracker.getSnapshot();
  ws.send(JSON.stringify({ type: 'snapshot', data: snapshot }));

  ws.on('message', (message) => {
    try {
      const msg = JSON.parse(message);
      if (msg.type === 'setThreshold') {
        // Per-client thresholds handled client-side, but track globally
        tokenTracker.setThreshold(msg.threshold);
      }
    } catch (e) {
      console.error('Invalid message:', e.message);
    }
  });

  ws.on('close', () => {
    console.log('Client disconnected');
  });

  ws.on('error', (err) => {
    console.error('WebSocket error:', err.message);
  });
});

// Health check
app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    tokens: tokenTracker.getTokenCount(),
    uptime: process.uptime()
  });
});

app.get('/tokens', (req, res) => {
  res.json(tokenTracker.getSnapshot());
});

const PORT = process.env.PORT || 3001;
server.listen(PORT, () => {
  console.log(`PumpBubbles server running on port ${PORT}`);
  pumpFunListener.start();
});

process.on('SIGTERM', () => {
  pumpFunListener.stop();
  server.close();
});
