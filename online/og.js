import { deflateSync } from 'node:zlib'

const W = 1200, H = 630

// Compact 5x7 uppercase + digit + punctuation bitmap glyphs for deterministic
// zero-dependency PNG generation.
const FONT = {
  ' ': ['00000','00000','00000','00000','00000','00000','00000'],
  'A': ['01110','10001','10001','11111','10001','10001','10001'],
  'B': ['11110','10001','10001','11110','10001','10001','11110'],
  'C': ['01111','10000','10000','10000','10000','10000','01111'],
  'D': ['11110','10001','10001','10001','10001','10001','11110'],
  'E': ['11111','10000','10000','11110','10000','10000','11111'],
  'F': ['11111','10000','10000','11110','10000','10000','10000'],
  'G': ['01111','10000','10000','10111','10001','10001','01110'],
  'H': ['10001','10001','10001','11111','10001','10001','10001'],
  'I': ['11111','00100','00100','00100','00100','00100','11111'],
  'J': ['00111','00010','00010','00010','10010','10010','01100'],
  'K': ['10001','10010','10100','11000','10100','10010','10001'],
  'L': ['10000','10000','10000','10000','10000','10000','11111'],
  'M': ['10001','11011','10101','10101','10001','10001','10001'],
  'N': ['10001','11001','10101','10011','10001','10001','10001'],
  'O': ['01110','10001','10001','10001','10001','10001','01110'],
  'P': ['11110','10001','10001','11110','10000','10000','10000'],
  'Q': ['01110','10001','10001','10001','10101','10010','01101'],
  'R': ['11110','10001','10001','11110','10100','10010','10001'],
  'S': ['01111','10000','10000','01110','00001','00001','11110'],
  'T': ['11111','00100','00100','00100','00100','00100','00100'],
  'U': ['10001','10001','10001','10001','10001','10001','01110'],
  'V': ['10001','10001','10001','10001','10001','01010','00100'],
  'W': ['10001','10001','10001','10101','10101','11011','10001'],
  'X': ['10001','10001','01010','00100','01010','10001','10001'],
  'Y': ['10001','10001','01010','00100','00100','00100','00100'],
  'Z': ['11111','00001','00010','00100','01000','10000','11111'],
  '0': ['01110','10011','10101','10101','11001','10001','01110'],
  '1': ['00100','01100','00100','00100','00100','00100','01110'],
  '2': ['01110','10001','00001','00110','01000','10000','11111'],
  '3': ['11110','00001','00001','01110','00001','00001','11110'],
  '4': ['00010','00110','01010','10010','11111','00010','00010'],
  '5': ['11111','10000','11110','00001','00001','10001','01110'],
  '6': ['01110','10000','11110','10001','10001','10001','01110'],
  '7': ['11111','00001','00010','00100','01000','01000','01000'],
  '8': ['01110','10001','10001','01110','10001','10001','01110'],
  '9': ['01110','10001','10001','01111','00001','00001','01110'],
  '+': ['00000','00100','00100','11111','00100','00100','00000'],
  '-': ['00000','00000','00000','11111','00000','00000','00000'],
  '.': ['00000','00000','00000','00000','00000','01100','01100'],
  ',': ['00000','00000','00000','00000','00110','00100','01000'],
  ':': ['00000','01100','01100','00000','01100','01100','00000'],
  '/': ['00001','00010','00010','00100','01000','01000','10000'],
  '|': ['00100','00100','00100','00100','00100','00100','00100'],
  '%': ['11001','11010','00010','00100','01000','01011','10011'],
  '&': ['01100','10010','10100','01000','10101','10010','01101']
}

const CRC_TABLE = new Uint32Array(256)
for (let i = 0; i < 256; i++) {
  let c = i
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1)
  CRC_TABLE[i] = c >>> 0
}

function crc32(buf) {
  let c = 0xffffffff
  for (let i = 0; i < buf.length; i++) c = CRC_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function chunk(type, data) {
  const out = Buffer.alloc(12 + data.length)
  out.writeUInt32BE(data.length, 0)
  out.write(type, 4, 4, 'ascii')
  data.copy(out, 8)
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length)
  return out
}

function encodePng(rgba, width, height) {
  const raw = Buffer.alloc((width * 4 + 1) * height)
  for (let y = 0; y < height; y++) {
    raw[y * (width * 4 + 1)] = 0
    rgba.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4)
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(width, 0)
  ihdr.writeUInt32BE(height, 4)
  ihdr[8] = 8
  ihdr[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0))
  ])
}

export function buildOgPng() {
  const buf = Buffer.alloc(W * H * 4)
  const blend = (x, y, r, g, b, a = 1) => {
    const ix = Math.floor(x), iy = Math.floor(y)
    if (ix < 0 || ix >= W || iy < 0 || iy >= H || a <= 0) return
    const o = (iy * W + ix) * 4
    if (a >= 1) {
      buf[o] = r; buf[o + 1] = g; buf[o + 2] = b; buf[o + 3] = 255
      return
    }
    const inv = 1 - a
    buf[o] = Math.round(r * a + buf[o] * inv)
    buf[o + 1] = Math.round(g * a + buf[o + 1] * inv)
    buf[o + 2] = Math.round(b * a + buf[o + 2] * inv)
    buf[o + 3] = 255
  }

  // Deep navy linear gradient with top-right blue radial glow matching scorecard.js
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const t = Math.min(1, (x * 0.55 + y * 0.85) / (W * 0.55 + H * 0.85))
      let r = 23 + (13 - 23) * t
      let g = 44 + (25 - 44) * t
      let b = 78 + (46 - 78) * t
      const dx = x - 930, dy = y - 165
      const d = Math.hypot(dx, dy)
      if (d < 440) {
        const k = (1 - d / 440) ** 2 * 0.28
        r += (113 - r) * k
        g += (142 - g) * k
        b += (255 - b) * k
      }
      const o = (y * W + x) * 4
      buf[o] = Math.round(r)
      buf[o + 1] = Math.round(g)
      buf[o + 2] = Math.round(b)
      buf[o + 3] = 255
    }
  }

  const fillRect = (x, y, w, h, col, a = 1) => {
    const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(W, Math.ceil(x + w))
    const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(H, Math.ceil(y + h))
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) blend(px, py, col[0], col[1], col[2], a)
    }
  }

  const fillRoundRect = (x, y, w, h, rad, col, a = 1) => {
    const x0 = Math.max(0, Math.floor(x)), x1 = Math.min(W, Math.ceil(x + w))
    const y0 = Math.max(0, Math.floor(y)), y1 = Math.min(H, Math.ceil(y + h))
    for (let py = y0; py < y1; py++) {
      for (let px = x0; px < x1; px++) {
        const rx = px < x + rad ? x + rad - px : px > x + w - rad ? px - (x + w - rad) : 0
        const ry = py < y + rad ? y + rad - py : py > y + h - rad ? py - (y + h - rad) : 0
        if (rx * rx + ry * ry <= rad * rad) blend(px, py, col[0], col[1], col[2], a)
      }
    }
  }

  const drawText = (str, x, y, scale, col, spacing = 1) => {
    const up = str.toUpperCase()
    let cx = x
    for (const ch of up) {
      const glyph = FONT[ch] || FONT[' ']
      for (let row = 0; row < 7; row++) {
        for (let c = 0; c < 5; c++) {
          if (glyph[row][c] === '1') {
            fillRect(cx + c * scale, y + row * scale, scale, scale, col, 1)
          }
        }
      }
      cx += (5 + spacing) * scale
    }
  }

  // Exact TradingRail dual-rail mark in top-left (polygon point-in-poly fill)
  const fillPoly = (pts, ox, oy, sc, col) => {
    const scaled = pts.map(([px, py]) => [ox + px * sc, oy + py * sc])
    const xs = scaled.map(p => p[0]), ys = scaled.map(p => p[1])
    const minX = Math.floor(Math.min(...xs)), maxX = Math.ceil(Math.max(...xs))
    const minY = Math.floor(Math.min(...ys)), maxY = Math.ceil(Math.max(...ys))
    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        let inside = false
        for (let i = 0, j = scaled.length - 1; i < scaled.length; j = i++) {
          const [xi, yi] = scaled[i], [xj, yj] = scaled[j]
          if (((yi > y) !== (yj > y)) && (x < (xj - xi) * (y - yi) / (yj - yi) + xi)) inside = !inside
        }
        if (inside) blend(x, y, col[0], col[1], col[2], 1)
      }
    }
  }

  const pale = [238, 245, 255]
  const blue = [113, 142, 255]
  const ice = [169, 196, 255]
  const gold = [255, 208, 131]
  const muted = [189, 206, 231]
  const lineCol = [69, 93, 132]

  // Top-left brand mark + header bar
  fillPoly([[1,18],[16,3],[24,11],[34,1],[39,1],[39,6],[24,21],[16,13],[1,28]], 64, 54, 1.5, pale)
  fillPoly([[1,34],[16,19],[24,27],[39,12],[39,22],[24,37],[16,29],[6,39],[1,39]], 64, 54, 1.5, blue)
  drawText('TRADINGRAIL', 140, 68, 5, pale, 1)

  // Right header pill: OPEN SOURCE MIT
  fillRoundRect(866, 56, 270, 50, 25, [37, 63, 114], 1)
  drawText('OPEN SOURCE MIT', 890, 73, 2.5, ice, 1)

  // Divider line
  fillRect(64, 134, 1072, 2, lineCol, 0.85)

  // Main headline + subtitle (left column)
  drawText('SEE WHAT SPREAD', 64, 174, 7, pale, 1)
  drawText('& SLIPPAGE COST', 64, 240, 7, gold, 1)
  drawText('LOCAL SIGNAL REPLAY, MT5 SPREADS, CLI & MCP', 64, 314, 2.5, muted, 1)

  // Right-side cost-gap curve card (visual proof: Gross vs After Costs)
  fillRoundRect(752, 168, 384, 276, 18, [16, 33, 62], 0.92)
  fillRect(776, 212, 336, 1, lineCol, 0.5)
  drawText('GROSS VS AFTER COSTS', 776, 188, 2, muted, 1)

  // Plot area inside right card: 18 bars showing gross (ice) vs net (blue) + amber cost gap
  const bars = 18
  const plotX = 778, plotY = 396, plotW = 330, plotH = 148
  for (let i = 0; i < bars; i++) {
    const p = (i + 1) / bars
    const wave = Math.sin(i * 0.55) * 0.08
    const grossFrac = Math.min(0.95, 0.16 + p * 0.78 + wave)
    const netFrac = Math.max(0.08, grossFrac - (0.04 + p * 0.21))
    const bx = plotX + i * (plotW / bars)
    const bw = Math.floor(plotW / bars) - 5
    const gy = plotY - Math.round(grossFrac * plotH)
    const ny = plotY - Math.round(netFrac * plotH)
    // Amber gap between gross and net
    fillRect(bx, gy, bw, Math.max(2, ny - gy), gold, 0.9)
    // Blue net bar
    fillRect(bx, ny, bw, plotY - ny, blue, 0.95)
    // Ice top edge for gross
    fillRect(bx, gy, bw, 3, pale, 1)
  }
  fillRect(776, 398, 336, 2, lineCol, 0.8)
  drawText('GROSS +57.35R', 778, 414, 2, pale, 1)
  drawText('NET +44.75R', 974, 414, 2, gold, 1)

  // 3 metric tiles along bottom card strip
  fillRoundRect(64, 380, 660, 152, 18, [255, 255, 255], 0.06)
  drawText('BEFORE COSTS', 90, 404, 2, muted, 1)
  drawText('+57.35R', 90, 438, 4, pale, 1)
  fillRect(286, 400, 2, 82, lineCol, 0.75)
  drawText('COSTS DRAG', 308, 404, 2, muted, 1)
  drawText('-12.60R', 308, 438, 4, gold, 1)
  fillRect(504, 400, 2, 82, lineCol, 0.75)
  drawText('AFTER COSTS', 526, 404, 2, muted, 1)
  drawText('+44.75R', 526, 438, 4, ice, 1)
  drawText('FILES STAY ON YOUR DEVICE  |  ZERO BROKER LOGIN', 90, 500, 2, muted, 1)

  // Bottom footer bar
  fillRect(64, 560, 1072, 1, lineCol, 0.65)
  drawText('LOCAL WORKBENCH  |  CLI & MCP  |  OPEN SPREAD INDEX', 64, 584, 2, muted, 1)
  drawText('TRADINGRAIL.COM', 911, 582, 2.5, gold, 1)

  return encodePng(buf, W, H)
}
