import fs from 'fs';
import path from 'path';
import zlib from 'zlib';

function crc32(buf) {
  let table = [];
  for (let i = 0; i < 256; i++) {
    let c = i;
    for (let k = 0; k < 8; k++) {
      c = (c & 1) ? (0xEDB88320 ^ (c >>> 1)) : (c >>> 1);
    }
    table[i] = c;
  }
  let crc = 0 ^ (-1);
  for (let i = 0; i < buf.length; i++) {
    crc = (crc >>> 8) ^ table[(crc ^ buf[i]) & 0xFF];
  }
  return (crc ^ (-1)) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  const toCrc = Buffer.concat([typeBuf, data]);
  crcBuf.writeUInt32BE(crc32(toCrc), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function generatePng(size) {
  const width = size;
  const height = size;
  const raw = Buffer.alloc(height * (1 + width * 4));

  let pos = 0;
  const cx = width / 2;
  const cy = height / 2;
  const rOuter = width * 0.46;

  for (let y = 0; y < height; y++) {
    raw[pos++] = 0; // Filter: none
    for (let x = 0; x < width; x++) {
      const dx = x - cx;
      const dy = y - cy;
      const dist = Math.sqrt(dx * dx + dy * dy);

      // Background rounded square / circle
      if (dist <= rOuter) {
        // Emerald to dark slate gradient
        const t = y / height;
        let r = Math.round(6 + (2 - 6) * t);
        let g = Math.round(78 + (22 - 78) * t);
        let b = Math.round(59 + (40 - 59) * t);

        // Gold border
        if (dist >= rOuter - (size * 0.04)) {
          r = 245; g = 190; b = 40; // Gold
        }

        // Inner Card shape (white rounded rectangle in center)
        const cardW = width * 0.48;
        const cardH = height * 0.62;
        if (Math.abs(dx) <= cardW / 2 && Math.abs(dy) <= cardH / 2) {
          // White felt card
          r = 250; g = 250; b = 252;
          // Card gold rim
          if (Math.abs(dx) >= cardW / 2 - (size * 0.015) || Math.abs(dy) >= cardH / 2 - (size * 0.015)) {
            r = 212; g = 160; b = 23;
          }
          // Center Spade symbol rough outline
          const sy = (y - (cy - height * 0.04)) / (height * 0.22);
          const sx = dx / (width * 0.18);
          // Spade formula: heart inverted
          if (sy >= -0.7 && sy <= 0.8) {
            const topSpade = (sx * sx + (sy - 0.2) * (sy - 0.2) <= 0.35) || (Math.abs(sx) <= 0.15 && sy >= 0.2 && sy <= 0.7);
            if (topSpade) {
              r = 15; g = 23; b = 42; // Deep navy spade
            }
          }
        }

        raw[pos++] = r;
        raw[pos++] = g;
        raw[pos++] = b;
        raw[pos++] = 255; // Alpha
      } else {
        // Transparent outside
        raw[pos++] = 0;
        raw[pos++] = 0;
        raw[pos++] = 0;
        raw[pos++] = 0;
      }
    }
  }

  const sig = Buffer.from([0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData[8] = 8; // 8 bit
  ihdrData[9] = 6; // RGBA
  ihdrData[10] = 0; // Compression
  ihdrData[11] = 0; // Filter
  ihdrData[12] = 0; // Interlace
  const ihdr = makeChunk('IHDR', ihdrData);

  const compressed = zlib.deflateSync(raw);
  const idat = makeChunk('IDAT', compressed);
  const iend = makeChunk('IEND', Buffer.alloc(0));

  return Buffer.concat([sig, ihdr, idat, iend]);
}

const pubDir = path.resolve('public');
if (!fs.existsSync(pubDir)) fs.mkdirSync(pubDir, { recursive: true });

fs.writeFileSync(path.join(pubDir, 'icon-192.png'), generatePng(192));
fs.writeFileSync(path.join(pubDir, 'icon-512.png'), generatePng(512));
console.log('Icons generated successfully!');
