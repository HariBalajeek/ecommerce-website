import { deflateSync } from "node:zlib";

type RGB = [number, number, number];
const palettes: [RGB, RGB, RGB][] = [
  [
    [232, 217, 205],
    [117, 70, 63],
    [237, 169, 126],
  ],
  [
    [206, 222, 237],
    [35, 61, 83],
    [58, 112, 158],
  ],
  [
    [231, 231, 201],
    [55, 89, 54],
    [228, 149, 50],
  ],
  [
    [223, 214, 235],
    [81, 59, 107],
    [143, 99, 167],
  ],
  [
    [205, 227, 221],
    [37, 87, 77],
    [89, 160, 137],
  ],
];

function crc32(bytes: Buffer) {
  let crc = -1;
  for (const value of bytes) {
    crc ^= value;
    for (let bit = 0; bit < 8; bit++)
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
  }
  return (crc ^ -1) >>> 0;
}
function chunk(type: string, value: Buffer) {
  const data = Buffer.concat([Buffer.from(type), value]);
  const prefix = Buffer.alloc(4),
    checksum = Buffer.alloc(4);
  prefix.writeUInt32BE(value.length);
  checksum.writeUInt32BE(crc32(data));
  return Buffer.concat([prefix, data, checksum]);
}

// Generate local illustrative product artwork without a remote asset dependency.
export function demoArt(family: string, index: number, wide = false) {
  const width = wide ? 900 : 360;
  const height = wide ? 650 : 360;
  const pixels = Buffer.alloc(height * (width * 3 + 1));
  const [background, dark, accent] =
    palettes[index % palettes.length] ?? palettes[0]!;
  for (let y = 0; y < height; y++)
    for (let x = 0; x < width; x++) {
      const u = x / width,
        v = y / height;
      const dx = u - 0.5,
        dy = v - 0.49;
      const glow = 1 - Math.min(1, Math.hypot(dx, dy));
      let color: RGB = background.map((component) =>
        Math.min(255, component + 15 * glow),
      ) as RGB;
      if ((dx / 0.3) ** 2 + ((v - 0.77) / 0.035) ** 2 < 1)
        color = color.map((ch) => ch * 0.94) as RGB;
      if (family === "electronics") {
        const unit = u > 0.2 && u < 0.8 && v > 0.3 && v < 0.68;
        if (unit) color = v > 0.61 ? dark : accent;
        if (unit && u > 0.25 && u < 0.75 && v > 0.35 && v < 0.6) color = dark;
        if (unit && u > 0.34 && u < 0.66 && v > 0.41 && v < 0.54)
          color = background;
        if (u > 0.46 && u < 0.54 && v >= 0.68 && v < 0.75) color = dark;
      } else if (family === "grocery") {
        const jar = Math.abs(dx) < 0.17 && v > 0.31 && v < 0.75;
        const lid = Math.abs(dx) < 0.18 && v > 0.26 && v < 0.33;
        if (jar) color = v > 0.45 && v < 0.61 ? background : accent;
        if (lid || (jar && v > 0.72)) color = dark;
        if (Math.abs(dx) < 0.075 && v > 0.49 && v < 0.56) color = dark;
      } else if (family === "home") {
        const rim = (dx / 0.24) ** 2 + ((v - 0.38) / 0.072) ** 2 < 1;
        const bowl =
          Math.abs(dx) < 0.25 - (v - 0.38) * 0.55 && v > 0.38 && v < 0.72;
        if (bowl) color = v > 0.62 ? dark : accent;
        if (rim) color = dark;
        if ((dx / 0.2) ** 2 + ((v - 0.38) / 0.042) ** 2 < 1) color = background;
      } else {
        const trunk = Math.abs(dx) < 0.18 && v > 0.25 && v < 0.75;
        const sleeve =
          Math.abs(dx) >= 0.16 &&
          Math.abs(dx) < 0.3 &&
          v > 0.29 &&
          v < 0.44 + (0.3 - Math.abs(dx)) * 0.7;
        if (trunk || sleeve) color = v > 0.67 ? dark : accent;
        if ((dx / 0.08) ** 2 + ((v - 0.255) / 0.05) ** 2 < 1)
          color = background;
        if (Math.abs(dx) < 0.1 && v > 0.43 && v < 0.49) color = dark;
      }
      const offset = y * (width * 3 + 1) + 1 + x * 3;
      for (let index = 0; index < 3; index++)
        pixels[offset + index] = color[index] ?? 0;
    }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(width);
  header.writeUInt32BE(height, 4);
  header[8] = 8;
  header[9] = 2;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", header),
    chunk("IDAT", deflateSync(pixels)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
