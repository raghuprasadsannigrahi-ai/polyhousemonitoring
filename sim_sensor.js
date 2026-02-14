// Simple MQTT sensor simulator for local testing
const mqtt = require('mqtt');

const MQTT_URL = process.env.MQTT_URL || 'mqtt://localhost:1883';
const TOPIC = process.env.MQTT_TOPIC || 'polyhouse/sensors';

const client = mqtt.connect(MQTT_URL);
client.on('connect', () => {
  console.log('Simulator connected to', MQTT_URL);
  setInterval(() => {
    const now = Date.now();
    const payload = {
      internal_temp: 22 + Math.sin(now/60000)*2 + Math.random()*0.5,
      external_temp: 20 + Math.cos(now/90000)*3 + Math.random()*0.7,
      internal_humidity: 65 + Math.sin(now/45000)*5 + Math.random()*2,
      external_humidity: 60 + Math.cos(now/50000)*4 + Math.random()*2,
      light: 200 + Math.max(0, Math.sin(now/20000))*800
    };
    client.publish(TOPIC, JSON.stringify(payload));
  }, 2000);
});
