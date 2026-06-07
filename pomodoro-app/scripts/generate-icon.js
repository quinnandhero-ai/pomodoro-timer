// Generate a simple tomato-like icon PNG
const fs = require('fs');
const zlib = require('zlib');
const path = require('path');

const W = 512, H = 512;

function crc32(buf) {
  let c = 0xFFFFFFFF;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let j = 0; j < 8; j++) {
      c = (c >>> 1) ^ (c & 1 ? 0xEDB88320 : 0);
    }
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}

function makeChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeB = Buffer.from(type);
  const combined = Buffer.concat([typeB, data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(combined), 0);
  return Buffer.concat([len, typeB, data, crc]);
}

// Build pixel data
const raw = Buffer.alloc(H * (1 + W * 4));
for (let y = 0; y < H; y++) {
  raw[y * (1 + W * 4)] = 0; // filter byte: none
  for (let x = 0; x < W; x++) {
    const idx = y * (1 + W * 4) + 1 + x * 4;
    const cx = W / 2, cy = H / 2;
    const dist = Math.sqrt((x - cx) ** 2 + (y - cy) ** 2);
    const r = W * 0.38;

    if (dist < r) {
      // Tomato red fill
      raw[idx] = 255;     // R
      raw[idx + 1] = 76;  // G
      raw[idx + 2] = 61;  // B
      raw[idx + 3] = 255; // A
    } else if (dist < r + 8) {
      // Darker red border
      raw[idx] = 200;
      raw[idx + 1] = 40;
      raw[idx + 2] = 30;
      raw[idx + 3] = 255;
    } else {
      // Transparent
      raw[idx + 3] = 0;
    }

    // Green stem at top
    if (dist < r + 8 && y < H * 0.3 && Math.abs(x - cx) < W * 0.06) {
      raw[idx] = 76;
      raw[idx + 1] = 175;
      raw[idx + 2] = 80;
      raw[idx + 3] = 255;
    }
  }
}

const compressed = zlib.deflateSync(raw);

// Build PNG
const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
const IHDR = Buffer.alloc(13);
IHDR.writeUInt32BE(W, 0);
IHDR.writeUInt32BE(H, 4);
IHDR[8] = 8;  // bit depth
IHDR[9] = 6;  // color type: RGBA
IHDR[10] = 0; // compression
IHDR[11] = 0; // filter
IHDR[12] = 0; // interlace

const png = Buffer.concat([
  signature,
  makeChunk('IHDR', IHDR),
  makeChunk('IDAT', compressed),
  makeChunk('IEND', Buffer.alloc(0)),
]);

const outPath = path.join(__dirname, '..', 'assets', 'icon.png');
fs.writeFileSync(outPath, png);
console.log(`✅ Icon generated: ${outPath} (${png.length} bytes)`);
