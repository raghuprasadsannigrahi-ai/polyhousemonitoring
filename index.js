const path = require('path');
const fs = require('fs');
const fetch = require('node-fetch');
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const mqtt = require('mqtt');
const { initDb, searchPlants } = require('./db');
const { appendSensorRecord, ensureRotation, storageStatus } = require('./storage');

const MQTT_URL = process.env.MQTT_URL || 'mqtt://localhost:1883';
const MQTT_TOPIC = process.env.MQTT_TOPIC || 'polyhouse/sensors';

// status topic base (ESP -> server publishes device execution status here)
const MQTT_STATUS_BASE = process.env.MQTT_STATUS_BASE || 'polyhouse/status/';
// optional HTTP control forwarding to ESP device (mutable at runtime)
let espControlIp = process.env.ESP_CONTROL_IP || 'http://10.57.198.138';

const app = express();
app.use(cors());
app.use(bodyParser.json());

const server = http.createServer(app);
const io = new Server(server);

const publicDir = path.join(__dirname, 'public');
app.use(express.static(publicDir));

// Plant search
app.get('/plants', async (req, res) => {
  const q = req.query.q || req.query.query || '';
  try {
    const rows = await searchPlants(q);
    res.json(rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'DB error' });
  }
});

// Control endpoint - publish MQTT control commands or forward to ESP HTTP endpoint
app.post('/control', async (req, res) => {
  const { device, state } = req.body;
  console.log('POST /control', { device, state });
  if (!device || !state) return res.status(400).json({ error: 'device and state required' });

  // If an ESP IP is configured, forward the control HTTP request directly to the ESP
  const espIp = espControlIp || process.env.ESP_CONTROL_IP || null;
  if (espIp && device !== 'mode') {
    // allow full URL or bare host/IP
    const target = espIp.startsWith('http') ? espIp : `http://${espIp}`;
    const url = `${target.replace(/\/$/, '')}/control`;
    try {
      const r = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ device, state }),
        timeout: 5000
      });
      const text = await r.text();
      let body = text;
      try { body = JSON.parse(text); } catch (e) {}
      if (r.ok) return res.json({ ok: true, forwarded: true, remote: body });
      console.warn(`ESP responded with error ${r.status}:`, body);
    } catch (err) {
      console.error('forward to ESP failed', err.message);
      // Fallback to MQTT if ESP is unreachable
    }
  }

  // otherwise publish via MQTT
  if (!mqttClient || !mqttClient.connected) {
    console.error('MQTT not connected - cannot publish control');
    return res.status(503).json({ error: 'mqtt_not_connected' });
  }
  const topic = `polyhouse/control/${device}`;
  const payload = JSON.stringify({ state });
  try {
    mqttClient.publish(topic, payload);
    return res.json({ ok: true });
  } catch (err) {
    console.error('publish error', err);
    return res.status(500).json({ error: 'publish_failed' });
  }
});

// Socket.io connection
io.on('connection', (socket) => {
  console.log('client connected');
  socket.on('disconnect', () => console.log('client disconnected'));
});

// Initialize DB
initDb(path.join(__dirname, 'data', 'plants.db'))
  .then(() => console.log('Plant DB initialized'))
  .catch(console.error);

// Storage status endpoint
app.get('/storage-status', (req, res) => {
  try {
    const st = storageStatus();
    res.json(st);
  } catch (err) {
    console.error('storage status error', err);
    res.status(500).json({ error: 'storage error' });
  }
});

// Get current ESP control IP
app.get('/esp-config', (req, res) => {
  res.json({ espControlIp });
});

// Set ESP control IP at runtime
app.post('/esp-config', (req, res) => {
  const { esp_ip } = req.body || {};
  if (!esp_ip) return res.status(400).json({ error: 'esp_ip required' });
  // normalize
  espControlIp = esp_ip;
  console.log('ESP control IP updated ->', espControlIp);
  return res.json({ ok: true, espControlIp });
});

// MQTT client
const mqttClient = mqtt.connect(MQTT_URL);
mqttClient.on('connect', () => {
  console.log('Connected to MQTT broker', MQTT_URL);
  mqttClient.subscribe(MQTT_TOPIC, (err) => {
    if (err) console.error('subscribe error', err);
  });
});

mqttClient.on('message', async (topic, message) => {
  try {
    // sensor telemetry
    if (topic === MQTT_TOPIC) {
      const payload = JSON.parse(message.toString());
      const ts = Date.now();
      const record = { ts, ...payload };
      io.emit('sensor', record);
      await appendSensorRecord(record);
      ensureRotation();
      return;
    }

    // device status updates: topic = polyhouse/status/<device>
    if (topic.startsWith('polyhouse/status/')) {
      const parts = topic.split('/');
      const device = parts[2] || 'unknown';
      let payload = {};
      try { payload = JSON.parse(message.toString()); } catch(e){ payload = { state: message.toString() }; }
      const state = payload.state || payload.status || null;
      console.log('device status', device, state);
      io.emit('device_status', { device, state, raw: payload });
      return;
    }
  } catch (err) {
    console.error('invalid mqtt payload', err);
  }
});

const PORT = process.env.PORT || 3000;
// Allow overriding host to bind to 0.0.0.0 for public exposure
const HOST = process.env.HOST || '0.0.0.0';
server.listen(PORT, HOST, () => {
  const hostForLog = (HOST === '0.0.0.0') ? '0.0.0.0 (all interfaces)' : HOST;
  console.log(`Server listening on ${hostForLog}:${PORT}`);
});
