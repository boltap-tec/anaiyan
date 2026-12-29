// Draws the festive picture shared on WhatsApp. Everything is drawn here, so nothing is downloaded or uploaded.
export type CardRow = { label: string; value: string; big?: boolean }
export type Card = { fund: string; heading: string; title?: string; date: string; hello?: string; message?: string; facts: CardRow[]; loanTitle?: string; loan: CardRow[]; closing: string }
type C = CanvasRenderingContext2D
const W = 1080, PAD = 100, FONT = "Digits, 'Mukta Malar', Mukta, system-ui, sans-serif"
const GOLD = '#ffb627', DEEP = '#5b1020', font = (size: number, weight = 400) => `${weight} ${size}px ${FONT}`

const grad = (c: C, x0: number, y0: number, x1: number, y1: number, ...stops: string[]) => { const g = c.createLinearGradient(x0, y0, x1, y1); stops.forEach((s, i) => g.addColorStop(i / (stops.length - 1), s)); return g }
const glow = (c: C, x: number, y: number, r: number, color: string) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, color); g.addColorStop(1, color.slice(0, 7) + '00'); c.fillStyle = g; c.fillRect(x - r, y - r, r * 2, r * 2) }
const dot = (c: C, x: number, y: number, r: number, color: string) => { c.fillStyle = color; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill() }
const box = (c: C, x: number, y: number, w: number, h: number, r: number) => { c.beginPath(); c.roundRect(x, y, w, h, r) }
function petal(c: C, x: number, y: number, len: number, wide: number, angle: number, color: string | CanvasGradient) {
  c.save(); c.translate(x, y); c.rotate(angle); c.fillStyle = color
  c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(wide, -len * .45, 0, -len); c.quadraticCurveTo(-wide, -len * .45, 0, 0); c.fill(); c.restore()
}
function flame(c: C, x: number, y: number, s: number) {
  glow(c, x, y - s * .5, s * 2.6, '#ffc54a99'); petal(c, x, y, s * 1.25, s * .62, 0, '#ff8a1f'); petal(c, x, y, s * .95, s * .42, 0, '#ffd34d'); petal(c, x, y, s * .55, s * .22, 0, '#fffbe8')
}
/** Standing brass lamp. */
function lamp(c: C, x: number, base: number, h: number) {
  const g = grad(c, x - h * .2, 0, x + h * .2, 0, '#a8640f', '#ffe08a', '#c47a14')
  const oval = (y: number, rx: number, ry: number) => { c.fillStyle = g; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, 7); c.fill() }
  oval(base - h * .03, h * .2, h * .045); oval(base - h * .08, h * .14, h * .04); c.fillStyle = g; c.fillRect(x - h * .025, base - h * .72, h * .05, h * .66)
  for (const k of [.2, .36, .52]) oval(base - h * k, h * .06, h * .03)
  c.beginPath(); c.moveTo(x - h * .24, base - h * .74); c.quadraticCurveTo(x, base - h * .52, x + h * .24, base - h * .74); c.fill(); oval(base - h * .74, h * .24, h * .03)
  c.fillRect(x - h * .018, base - h * .93, h * .036, h * .2); petal(c, x, base - h * .9, h * .13, h * .06, 0, g)
  for (const k of [-.2, -.1, .1, .2]) flame(c, x + h * k, base - h * .75, h * .1)
}
/** Small clay lamp. */
function diya(c: C, x: number, y: number, s: number) {
  flame(c, x, y - s * .1, s * .75); c.fillStyle = grad(c, 0, y - s * .2, 0, y + s * .45, '#e0733a', '#8f3515'); c.beginPath(); c.moveTo(x - s * .7, y - s * .15); c.quadraticCurveTo(x, y + s * .95, x + s * .7, y - s * .15); c.quadraticCurveTo(x, y + s * .15, x - s * .7, y - s * .15); c.fill()
}
/** Marigold strings and mango leaves across the top. */
function garland(c: C) {
  const n = 6, w = W / n
  for (let i = 0; i < n; i++) for (let k = 0; k <= 20; k++) { const u = k / 20, x = (i + u) * w, y = 26 + Math.sin(u * Math.PI) * 66; dot(c, x, y, 13, k % 2 ? '#ff8a1f' : '#ffc93c'); dot(c, x, y, 5, k % 2 ? '#d95f0e' : '#ff9f1c') }
  for (let i = 0; i <= n; i++) { const x = i * w
    for (const a of [-.42, 0, .42]) { petal(c, x, 30, 118, 24, Math.PI + a, grad(c, 0, 0, 0, -118, '#0f7a3d', '#46b04a')); c.save(); c.translate(x, 30); c.rotate(Math.PI + a); c.strokeStyle = '#c9f0a080'; c.lineWidth = 2; c.beginPath(); c.moveTo(0, -14); c.lineTo(0, -104); c.stroke(); c.restore() }
    for (const [r, color] of [[27, '#e8590c'], [20, '#ff922b'], [12, '#ffd43b'], [5, '#e8590c']] as const) dot(c, x, 28, r, color) }
}
function lotus(c: C, x: number, y: number, s: number) {
  for (const [a, len] of [[-1.25, .85], [1.25, .85], [-.85, 1], [.85, 1], [-.42, 1.1], [.42, 1.1], [0, 1.2]]) petal(c, x, y, s * len, s * .3, a, grad(c, 0, 0, 0, -s, '#ffc2cf', '#d6336c'))
  c.strokeStyle = '#d98a1c'; c.lineWidth = 3
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(x + k * s * 1.3, y - s * .3); c.lineTo(x + k * s * 4.6, y - s * .3); c.stroke(); for (const p of [1.9, 2.5, 3.1]) dot(c, x + k * s * p, y - s * .3, 6 - p, '#d98a1c'); dot(c, x + k * s * 4.6, y - s * .3, 6, '#d98a1c') }
}
/** Kolam knot for the corners of the panel. */
function kolam(c: C, x: number, y: number, s: number) {
  c.strokeStyle = '#d98a1c'; c.lineWidth = 3.5
  for (let i = 0; i < 4; i++) { c.save(); c.translate(x, y); c.rotate(i * Math.PI / 2 + Math.PI / 4); c.beginPath(); c.moveTo(0, 0); c.bezierCurveTo(s * .75, -s * .35, s * .5, -s * 1.1, 0, -s); c.bezierCurveTo(-s * .5, -s * 1.1, -s * .75, -s * .35, 0, 0); c.stroke(); c.restore(); dot(c, x + Math.cos(i * Math.PI / 2 + Math.PI / 4) * s * .58, y + Math.sin(i * Math.PI / 2 + Math.PI / 4) * s * .58, 4.5, '#c2255c') }
  dot(c, x, y, 5, '#c2255c')
}
/** Words that fit the width; a word longer than a line is split between whole Tamil letters. */
function wrap(c: C, text: string, width: number) {
  const out: string[] = [], cut = new Intl.Segmenter('ta', { granularity: 'grapheme' })
  for (const para of text.split(/\r?\n/)) {
    let line = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const next = line ? line + ' ' + word : word
      if (c.measureText(next).width <= width) { line = next; continue }
      if (line) out.push(line); line = ''
      for (const { segment } of cut.segment(word)) { if (line && c.measureText(line + segment).width > width) { out.push(line); line = '' } line += segment }
    }
    out.push(line)
  }
  return out
}
type Block = { h: number; draw: (y: number) => void }
const loadFonts = (k: object) => Promise.all([400, 500, 700].map(w => document.fonts.load(font(40, w), JSON.stringify(k))))
export async function drawCard(k: Card): Promise<HTMLCanvasElement> {
  await loadFonts(k)
  const cv = document.createElement('canvas'), c = cv.getContext('2d')!, inner = W - PAD * 2 - 20
  cv.width = W
  const text = (s: string, size: number, weight: number, color: string, gap = 0, lead = 1.42, width = inner): Block => {
    c.font = font(size, weight); const lines = wrap(c, s, width), h = size * lead
    return { h: lines.length * h + gap, draw: y => { c.font = font(size, weight); c.fillStyle = color; c.textAlign = 'center'; c.textBaseline = 'middle'; lines.forEach((l, i) => c.fillText(l, W / 2, y + h * (i + .5))) } }
  }
  const space = (h: number): Block => ({ h, draw: () => {} })
  /** Label left, value right; the label moves to its own line when both do not fit. */
  const row = (r: CardRow, x: number, w: number, label: string, value: string): Block => {
    const ls = r.big ? 38 : 34, vs = r.big ? 58 : 40
    c.font = font(vs, 700); const vw = c.measureText(r.value).width; c.font = font(ls, 700); const lines = wrap(c, r.label, w), two = lines.length > 1 || c.measureText(r.label).width + vw + 30 > w, h = two ? lines.length * ls * 1.4 + vs * 1.4 : vs * 1.5
    return { h, draw: y => { c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = label; c.font = font(ls, 700); lines.forEach((l, i) => c.fillText(l, x, two ? y + ls * 1.4 * (i + .5) : y + h / 2)); c.textAlign = 'right'; c.fillStyle = value; c.font = font(vs, 700); c.fillText(r.value, x + w, two ? y + h - vs * .7 : y + h / 2) } }
  }
  // Lamps stand on both sides of the greeting, so these lines are kept narrower.
  const greet = [space(84), text(k.heading, 60, 700, '#b3261e', 4, 1.35, 600)]
  if (k.hello) greet.push(text(k.hello, 46, 700, '#00587a', 0, 1.4, 600))
  const greetH = Math.max(250, greet.reduce((a, b) => a + b.h, 0))
  const blocks: Block[] = [text(k.fund, 72, 700, '#8a1c33', 6, 1.3), { h: greetH + 26, draw: y => {
    glow(c, W / 2, y + greetH / 2, 330, '#ffcf6b66'); lamp(c, 158, y + greetH, 240); lamp(c, W - 158, y + greetH, 240); lotus(c, W / 2, y + 66, 46)
    let at = y; for (const b of greet) { b.draw(at); at += b.h }
  } }]
  c.font = font(50, 700); const dw = Math.min(inner, c.measureText(k.date).width + 110)
  if (k.title) blocks.push(text(k.title, 44, 700, DEEP, 6))
  blocks.push({ h: 112, draw: y => { c.fillStyle = grad(c, W / 2 - dw / 2, 0, W / 2 + dw / 2, 0, '#8a1c33', '#c92a42', '#8a1c33'); box(c, W / 2 - dw / 2, y, dw, 88, 44); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 4; box(c, W / 2 - dw / 2 + 7, y + 7, dw - 14, 74, 37); c.stroke(); c.font = font(50, 700); c.fillStyle = '#fff3cf'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k.date, W / 2, y + 46, dw - 60) } })
  if (k.message) blocks.push(space(10), text(k.message, k.message.length > 500 ? 32 : k.message.length > 220 ? 36 : 42, 700, '#2b2118', 18, 1.5))
  for (const f of k.facts) blocks.push(row(f, PAD + 40, inner - 60, '#5c4a35', '#8a1c33'))
  if (k.loan.length) {
    const rows = k.loan.map(r => row(r, PAD + 50, inner - 80, r.big ? '#ffe9b0' : '#cfeceb', r.big ? GOLD : '#fff')), h = rows.reduce((a, r) => a + r.h, 0) + 118
    blocks.push(space(24), { h, draw: y => {
      c.fillStyle = grad(c, PAD, y, W - PAD, y + h, '#003f6b', '#00617f', '#007a68'); box(c, PAD + 10, y, inner, h, 30); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 3; box(c, PAD + 20, y + 10, inner - 20, h - 20, 22); c.stroke()
      c.font = font(40, 700); c.fillStyle = GOLD; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText(k.loanTitle ?? '', W / 2, y + 56)
      let at = y + 92; for (const r of rows) { r.draw(at); at += r.h }
    } })
  }
  blocks.push(space(20), text(k.closing, 42, 700, '#8a1c33'))
  const top = 164, H = Math.round(top + blocks.reduce((a, b) => a + b.h, 0) + 170)
  cv.height = H   // also clears the canvas and its settings
  c.fillStyle = grad(c, 0, 0, W, H, '#5b1020', '#a3243a', '#5b1020'); c.fillRect(0, 0, W, H)
  c.fillStyle = grad(c, 0, 0, 0, H, '#fffdf5', '#fff6e0', '#ffe9b8'); box(c, 26, 26, W - 52, H - 52, 40); c.fill()
  c.strokeStyle = GOLD; c.lineWidth = 7; c.stroke(); c.strokeStyle = '#d98a1c'; c.lineWidth = 2; box(c, 44, 44, W - 88, H - 88, 28); c.stroke()
  garland(c)
  for (const x of [108, W - 108]) kolam(c, x, H - 108, 38)
  let y = top; for (const b of blocks) { b.draw(y); y += b.h }
  for (let i = 0; i < 7; i++) diya(c, W / 2 + (i - 3) * 104, H - 92, i === 3 ? 54 : 42)
  return cv
}
export type SheetSide = { title: string; rows: { label: string; value: string; part?: number }[]; total: string }
/** One pair of columns with what is left under it. A slim part shows only its totals. */
export type SheetPart = { heading?: string; slim?: boolean; income: SheetSide; expense: SheetSide; netLabel: string; working: string; net: string }
export type Summary = { fund: string; title: string; totalLabel: string; parts: SheetPart[] }
/** The event's accounts as a two-sided sheet: money in on the left, money out on the right, what is left below. Loans follow as a part of their own. */
export async function drawSummary(k: Summary): Promise<HTMLCanvasElement> {
  await loadFonts(k)
  const cv = document.createElement('canvas'), c = cv.getContext('2d')!, edge = 36, gap = 24, wide = (W - edge * 2 - gap) / 2, pad = 26, inner = wide - pad * 2
  cv.width = W
  const put = (s: string, x: number, y: number, size: number, weight: number, color: string, align: CanvasTextAlign = 'left', max?: number) => { c.font = font(size, weight); c.fillStyle = color; c.textAlign = align; c.textBaseline = 'middle'; c.fillText(s, x, y, max) }
  const lay = (s: SheetSide) => s.rows.map(r => {
    c.font = font(38, 700); const vw = c.measureText(r.value).width
    c.font = font(33, 500); const lines = wrap(c, r.label, inner), two = lines.length > 1 || c.measureText(r.label).width + vw + 20 > inner
    return { ...r, lines, two, h: (two ? lines.length * 46 + 52 : 58) + (r.part == null ? 0 : 16) + 26 }
  })
  c.font = font(62, 700); const name = wrap(c, k.fund, W - 140); c.font = font(38, 500); const sub = wrap(c, k.title, W - 140)
  const sidesOf = (p: SheetPart) => [{ s: p.income, rows: lay(p.income), x: edge, dark: '#0b5c36', light: '#1c9a5b', ink: '#137245' }, { s: p.expense, rows: lay(p.expense), x: edge + wide + gap, dark: '#8f1d17', light: '#d0503f', ink: '#b3261e' }]
  let end = 170 + name.length * 82 + sub.length * 54 + 34
  const parts = k.parts.map((part, i) => {
    const sides = sidesOf(part), head = end + (i ? 30 : 0), top = head + (part.heading ? 76 : 0), body = part.slim ? 0 : Math.max(120, ...sides.map(p => p.rows.reduce((a, r) => a + r.h, 0))) + 24, high = 92 + body + 100, band = top + high + 28
    end = band + 210
    return { ...part, sides, head, top, body, high, band }
  }), H = end + 130
  cv.height = H   // also clears the canvas and its settings
  c.fillStyle = grad(c, 0, 0, 0, H, '#003f6b', '#00617f', '#007a68', '#00302f'); c.fillRect(0, 0, W, H)
  glow(c, W / 2, 230, 460, '#ffcf6b55'); garland(c)
  name.forEach((l, i) => put(l, W / 2, 211 + i * 82, 62, 700, GOLD, 'center')); sub.forEach((l, i) => put(l, W / 2, 170 + name.length * 82 + 27 + i * 54, 38, 500, '#fff', 'center'))
  for (const { heading, slim, sides, head, top, body, high, band, netLabel, working, net } of parts) {
    if (heading) put(heading, W / 2, head + 34, 46, 700, GOLD, 'center')
    for (const p of sides) {
      c.save(); box(c, p.x, top, wide, high, 28); c.clip()
      c.fillStyle = '#fffdf5'; c.fillRect(p.x, top, wide, high)
      c.fillStyle = grad(c, p.x, 0, p.x + wide, 0, p.dark, p.light); c.fillRect(p.x, top, wide, 92); put(p.s.title, p.x + wide / 2, top + 48, 42, 700, '#fff', 'center')
      let y = top + 104
      p.rows.forEach((r, i) => {
        const left = p.x + pad, right = left + inner
        if (i) { c.fillStyle = '#e6dcc0'; c.fillRect(left, y, inner, 2) }
        r.lines.forEach((l, n) => put(l, left, y + (r.two ? 36 + n * 46 : 42), 33, 500, '#2b2118'))
        put(r.value, right, y + (r.two ? 36 + r.lines.length * 46 : 42), 38, 700, r.part == null ? '#00587a' : p.ink, 'right')
        if (r.part != null) { const by = y + r.h - 20; c.fillStyle = '#ece4cd'; box(c, left, by, inner, 9, 5); c.fill(); c.fillStyle = grad(c, left, 0, right, 0, p.dark, p.light); box(c, left, by, Math.max(9, inner * r.part), 9, 5); c.fill() }
        y += r.h
      })
      if (!p.rows.length && !slim) put('–', p.x + wide / 2, top + 92 + body / 2, 40, 500, '#5c4a35', 'center')
      const ty = top + high - 100; c.fillStyle = '#fff1d0'; c.fillRect(p.x, ty, wide, 100); c.fillStyle = '#d98a1c'; c.fillRect(p.x, ty, wide, 4)
      put(k.totalLabel, p.x + pad, ty + 53, 34, 700, '#2b2118'); c.font = font(34, 700); put(p.s.total, p.x + pad + inner, ty + 53, 46, 700, p.ink, 'right', inner - c.measureText(k.totalLabel).width - 16)
      c.restore()
    }
    c.fillStyle = grad(c, edge, 0, W - edge, 0, '#5b1020', '#a3243a', '#5b1020'); box(c, edge, band, W - edge * 2, 200, 30); c.fill(); c.strokeStyle = GOLD; c.lineWidth = 4; box(c, edge + 10, band + 10, W - edge * 2 - 20, 180, 22); c.stroke()
    put(netLabel, edge + 44, band + 72, 46, 700, '#fff3cf', 'left', 470); put(working, edge + 44, band + 134, 32, 500, '#ffe0b8', 'left', 470); put(net, W - edge - 44, band + 102, 82, 700, GOLD, 'right', 440)
  }
  for (let i = 0; i < 9; i++) diya(c, W / 2 + (i - 4) * 112, H - 50, i === 4 ? 50 : 40)
  return cv
}
export const toBlob = (cv: HTMLCanvasElement, type: string) => new Promise<Blob>((ok, no) => cv.toBlob(b => b ? ok(b) : no(new Error('Could not make the picture')), type, .92))
