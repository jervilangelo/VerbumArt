import { deflateSync } from "node:zlib";

/**
 * Deterministic synthetic test images, encoded as PNG in code so no binary fixtures are committed.
 * Real artwork is never needed to test layout, contrast and determinism.
 */

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const b of bytes) c = CRC_TABLE[(c ^ b) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array): Buffer {
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([length, body, crc]);
}

export function encodePng(
  width: number,
  height: number,
  pixel: (x: number, y: number) => [number, number, number],
): Buffer {
  const raw = Buffer.alloc((width * 3 + 1) * height);
  let o = 0;
  for (let y = 0; y < height; y += 1) {
    raw[o++] = 0;
    for (let x = 0; x < width; x += 1) {
      const [r, g, b] = pixel(x, y);
      raw[o++] = r;
      raw[o++] = g;
      raw[o++] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // truecolour
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", new Uint8Array()),
  ]);
}

export function pngSize(png: Uint8Array): { width: number; height: number } {
  const view = Buffer.from(png);
  if (!view.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])))
    throw new Error("not a PNG");
  return { width: view.readUInt32BE(16), height: view.readUInt32BE(20) };
}

const lerp = (a: number, b: number, t: number) => Math.round(a + (b - a) * t);

function gradient(size: number, from: [number, number, number], to: [number, number, number]) {
  return encodePng(size, size, (x, y) => {
    const t = (x + y) / (2 * size);
    return [lerp(from[0], to[0], t), lerp(from[1], to[1], t), lerp(from[2], to[2], t)];
  });
}

/** Deterministic xorshift noise with mid-tone mean and high variance: a hard case for contrast. */
function busy(size: number) {
  let s = 0x2545f491;
  const next = () => {
    s ^= s << 13;
    s ^= s >>> 17;
    s ^= s << 5;
    return (s >>> 0) / 0xffffffff;
  };
  return encodePng(size, size, (x, y) => {
    const band = (Math.floor(x / 24) + Math.floor(y / 24)) % 2 === 0 ? 1 : 0;
    const v = band ? 200 + next() * 55 : 20 + next() * 60;
    return [Math.round(v), Math.round(v * 0.95), Math.round(v * 0.85)];
  });
}

export const IMAGES = {
  dark: () => gradient(1400, [16, 20, 24], [42, 52, 64]),
  light: () => gradient(1400, [240, 235, 224], [216, 207, 192]),
  busy: () => busy(1200),
  small: () => gradient(600, [30, 40, 50], [60, 70, 80]),
  wide: () => encodePng(2400, 1000, (x) => [lerp(20, 60, x / 2400), 30, 40]),
};
