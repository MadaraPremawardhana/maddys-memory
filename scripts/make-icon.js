// Generates assets/icon.png (512x512): a pixel-art paint palette with a brush.
// No dependencies — writes the PNG by hand.
'use strict';
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const N = 32, SCALE = 16;
const px = new Array(N * N).fill(null);
const set = (x, y, c) => { if (x >= 0 && y >= 0 && x < N && y < N) px[y * N + x] = c; };
const get = (x, y) => (x >= 0 && y >= 0 && x < N && y < N ? px[y * N + x] : null);
const disc = (cx, cy, r, c) => {
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    if ((x + 0.5 - cx) ** 2 + (y + 0.5 - cy) ** 2 <= r * r) set(x, y, c);
  }
};

// Palette body (wood), with a lighter rim highlight.
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  const e = ((x + 0.5 - 15.5) / 14.5) ** 2 + ((y + 0.5 - 17) / 11.5) ** 2;
  if (e <= 1) set(x, y, e > 0.78 && y < 17 ? [244, 214, 150] : [226, 178, 102]);
}
// Thumb hole.
disc(9.5, 22, 2.6, null);
// Paint blobs.
disc(8.5, 13, 2.3, [255, 0, 0]);
disc(14.5, 10.5, 2.3, [255, 255, 0]);
disc(21, 11.5, 2.3, [0, 192, 0]);
disc(24.5, 17, 2.3, [0, 0, 255]);
disc(16.5, 23.5, 2.3, [255, 0, 255]);
disc(22.5, 22.5, 2.0, [0, 128, 128]);
// Brush: handle, ferrule, bristles.
for (let i = 0; i < 9; i++) { set(30 - i, 1 + i, [128, 64, 0]); set(29 - i, 1 + i, [170, 96, 32]); set(30 - i, 2 + i, [128, 64, 0]); }
for (let i = 0; i < 3; i++) { set(21 - i, 10 + i, [192, 192, 192]); set(20 - i, 10 + i, [224, 224, 224]); set(21 - i, 11 + i, [160, 160, 160]); }
for (let i = 0; i < 3; i++) { set(18 - i, 13 + i, [0, 0, 128]); set(17 - i, 13 + i, [0, 0, 160]); set(18 - i, 14 + i, [0, 0, 128]); }
set(15, 16, [0, 0, 128]);

// One-pixel dark outline around everything.
const snapshot = px.slice();
for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
  if (snapshot[y * N + x]) continue;
  const near = [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dy]) => {
    const nx = x + dx, ny = y + dy;
    return nx >= 0 && ny >= 0 && nx < N && ny < N && snapshot[ny * N + nx];
  });
  if (near) set(x, y, [40, 24, 8]);
}

// Encode PNG.
const W = N * SCALE, H = N * SCALE;
const raw = Buffer.alloc((W * 4 + 1) * H);
for (let y = 0; y < H; y++) {
  raw[y * (W * 4 + 1)] = 0;
  for (let x = 0; x < W; x++) {
    const c = get(Math.floor(x / SCALE), Math.floor(y / SCALE));
    const o = y * (W * 4 + 1) + 1 + x * 4;
    if (c) { raw[o] = c[0]; raw[o + 1] = c[1]; raw[o + 2] = c[2]; raw[o + 3] = 255; }
  }
}
const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
const chunk = (type, data) => {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
};
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(W, 0); ihdr.writeUInt32BE(H, 4);
ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
const png = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  chunk('IHDR', ihdr),
  chunk('IDAT', zlib.deflateSync(raw, { level: 9 })),
  chunk('IEND', Buffer.alloc(0)),
]);
const out = path.join(__dirname, '..', 'assets', 'icon.png');
fs.writeFileSync(out, png);
console.log('wrote', out, png.length, 'bytes');
