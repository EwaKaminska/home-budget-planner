// Makes the primitive palettes (layer 1 of the colors in src/style.css) from one base color per palette.
// Run: node scripts/make-palette.mjs plum=#8e4a6b neutral=#75686c:0.012:0.006 red=#cb0252:0.21 (then red-600 set to exactly #cb0252, 6 Dec 2026)
//   name=#hex[:peakChroma[:minChroma]]; peak chroma defaults to 0.12 (0.012 suits a gray).
// It prints the CSS for the "Layer 1: primitives" block; paste it in, then check the contrast table on /design-system.
// Current palettes were made with:
//   plum=#8e4a6b:0.11 neutral=#75686c:0.012:0.006 red=#cb0252:0.21 (then red-600 set to exactly #cb0252, 6 Dec 2026) blue=#2277b5:0.13 amber=#c27803:0.15 magenta=#a83a78:0.16
//   green=#2e8540:0.15 (added 6 Dec 2026 for the "done" role)
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950]
// Target OKLCH lightness per step (same ladder for every hue, so steps are comparable across palettes).
const L = [0.975, 0.945, 0.885, 0.80, 0.71, 0.615, 0.53, 0.455, 0.37, 0.27, 0.205]

// sRGB <-> OKLab
const toLin = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
const toGam = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055)
function hexToRgb(h) { h = h.replace('#', ''); return [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255) }
function rgbToHex(rgb) { return '#' + rgb.map(c => Math.round(Math.min(1, Math.max(0, c)) * 255).toString(16).padStart(2, '0')).join('') }
function rgbToOklch(rgb) {
  const [r, g, b] = rgb.map(toLin)
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b)
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b)
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b)
  const Lk = 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s
  const a = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s
  const bb = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s
  return [Lk, Math.hypot(a, bb), (Math.atan2(bb, a) * 180 / Math.PI + 360) % 360]
}
function oklchToRgb([Lk, C, H]) {
  const a = C * Math.cos(H * Math.PI / 180), b = C * Math.sin(H * Math.PI / 180)
  const l = (Lk + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (Lk - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (Lk - 0.0894841775 * a - 1.291485548 * b) ** 3
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ].map(toGam)
}
const inGamut = rgb => rgb.every(c => c >= -1e-4 && c <= 1 + 1e-4)
function fit(Lk, C, H) { // reduce chroma until the color fits in sRGB
  while (C > 0 && !inGamut(oklchToRgb([Lk, C, H]))) C -= 0.002
  return rgbToHex(oklchToRgb([Lk, Math.max(0, C), H]))
}
function scale(baseHex, peakC, minC = 0.01) {
  const [, , H] = rgbToOklch(hexToRgb(baseHex))
  // Chroma peaks in the middle steps and fades towards the light and dark ends.
  return Object.fromEntries(STEPS.map((s, i) => {
    const t = Math.abs(L[i] - 0.56) / 0.42
    const C = Math.max(minC, peakC * (1 - t * t * 0.85))
    return [s, fit(L[i], C, H)]
  }))
}

// WCAG 2.x contrast
const lum = hex => { const [r, g, b] = hexToRgb(hex).map(toLin); return 0.2126 * r + 0.7152 * g + 0.0722 * b }
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05) }
const mix = (fg, bg, alpha) => rgbToHex(hexToRgb(fg).map((c, i) => c * alpha + hexToRgb(bg)[i] * (1 - alpha)))

const args = process.argv.slice(2)
if (!args.length) { console.error('Give palettes, e.g. plum=#8e4a6b neutral=#75686c:0.012:0.006'); process.exit(1) }
const out = ['  --white: #ffffff;', '  --black: #000000;']
for (const a of args) {
  const [name, spec] = a.split('=')
  const [hex, peak = '0.12', min = '0.01'] = spec.split(':')
  out.push(`  /* ${name} */`)
  for (const [s, h] of Object.entries(scale(hex, +peak, +min))) out.push(`  --${name}-${s}: ${h};`)
}
console.log(out.join('\n'))
