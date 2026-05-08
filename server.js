const http = require('http');
const fs = require('fs');
const path = require('path');
const { WebSocketServer } = require('ws');
const pty = require('node-pty');

const PORT = 7681;
const PASSWORD = 'swit2025';

const HTML = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');

// Auth check
function checkAuth(body) {
  try {
    const { password } = JSON.parse(body);
    return password === PASSWORD;
  } catch { return false; }
}

// HTTP server
const server = http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/auth') {
    let data = '';
    req.on('data', c => data += c);
    req.on('end', () => {
      res.writeHead(checkAuth(data) ? 200 : 401, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ ok: checkAuth(data) }));
    });
    return;
  }
  res.writeHead(200, { 'Content-Type': 'text/html' });
  res.end(HTML);
});

// WebSocket
const wss = new WebSocketServer({ server });
wss.on('connection', (ws, req) => {
  const ip = req.socket.remoteAddress;
  console.log(`[+] Client from ${ip}`);

  const env = { ...process.env };
  env.NVIDIA_API_KEY = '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';

  const shell = pty.spawn(
    '/bin/bash',
    ['-l', '-c', 'exec pi --provider nvidia --model "nvidia/nemotron-3-super-120b-a12b"'],
    {
      name: 'xterm-256color',
      cols: 120,
      rows: 30,
      cwd: process.env.HOME || '/root',
      env: env
    }
  );

  shell.onData(data => {
    if (ws.readyState === ws.OPEN) ws.send(data);
  });

  shell.onExit(() => {
    if (ws.readyState === ws.OPEN) ws.close();
  });

  ws.on('message', msg => shell.write(msg.toString()));
  ws.on('close', () => { shell.kill(); console.log('[-] Client disconnected'); });
  ws.on('error', () => shell.kill());
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`\n🚀 Pi Web Terminal (NVIDIA GPU)`);
  console.log(`   Local:   http://localhost:${PORT}/`);
  console.log(`   Password: ${PASSWORD}`);
  console.log(`   Provider: nvidia/nemotron-3-super-120b-a12b\n`);
});

process.on('SIGTERM', () => { server.close(); process.exit(0); });
