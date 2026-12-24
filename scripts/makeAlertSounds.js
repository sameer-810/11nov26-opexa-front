// Writes the two alert sounds of the app (original, made from sine tones here; no third-party recording).
//   node scripts/makeAlertSounds.js
// notification-short.wav: a soft two-note chime, 2 seconds.
// reminder-alert.wav: a three-note chime said four times, 8 seconds, the last one resolved. It ends; it does not loop.
const fs = require('fs');
const path = require('path');

const RATE = 22050;
const OUT = path.join(__dirname, '..', 'public', 'sounds');

// One bell-like note: a tone with two quiet overtones, a quick soft start and a slow fade.
function note(buf, startSec, hz, fadeSec, gain = 1) {
  const from = Math.floor(startSec * RATE);
  for (let i = from; i < buf.length; i += 1) {
    const t = (i - from) / RATE;
    const env = Math.min(1, t / 0.008) * Math.exp(-t / fadeSec);
    if (t > 0.05 && env < 0.0005) break;
    const w = 2 * Math.PI * hz * t;
    buf[i] += gain * env * (Math.sin(w) + 0.3 * Math.sin(2 * w) + 0.1 * Math.sin(3 * w));
  }
}

function write(name, seconds, draw, peak) {
  const buf = new Float64Array(Math.round(seconds * RATE));
  draw(buf);
  const max = buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0) || 1;
  const fade = Math.floor(0.05 * RATE); // no click at the very end
  const data = Buffer.alloc(buf.length * 2);
  buf.forEach((v, i) => data.writeInt16LE(Math.round((v / max) * peak * 32767 * Math.min(1, (buf.length - i) / fade)), i * 2));
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(RATE, 24); head.writeUInt32LE(RATE * 2, 28); head.writeUInt16LE(2, 32); head.writeUInt16LE(16, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, name), Buffer.concat([head, data]));
  console.log(`${name}: ${(buf.length / RATE).toFixed(2)} s, ${head.length + data.length} bytes`);
}

const E5 = 659.25, G5 = 783.99, A5 = 880, C6 = 1046.5, E6 = 1318.51, G6 = 1567.98;

write('notification-short.wav', 2, (b) => {
  note(b, 0, E5, 0.4);
  note(b, 0.2, A5, 0.5);
}, 0.45);

write('reminder-alert.wav', 8, (b) => {
  [0, 2, 4].forEach((at) => {
    note(b, at, G5, 0.45);
    note(b, at + 0.24, C6, 0.45);
    note(b, at + 0.48, E6, 0.6);
  });
  // The closing phrase settles on a chord, so the alert sounds finished and not cut off.
  note(b, 6, G5, 0.45);
  note(b, 6.24, C6, 0.45);
  note(b, 6.48, E6, 0.7);
  note(b, 6.9, C6, 0.6, 0.6);
  note(b, 6.9, G6, 0.6, 0.5);
}, 0.6);
