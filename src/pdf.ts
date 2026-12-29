// Makes the printed report as pages the phone can share. The Android app's web view cannot print, so the page is laid out
// with the same print styles in a hidden frame, cut into A4 pages between rows, and drawn as pictures.
const W = 710, PAGE = { w: 794, h: 1123, x: 42, y: 40 }, ROOM = PAGE.h - PAGE.y * 2 - 14, SCALE = 2
const dataUrl = async (u: string) => { const b = await (await fetch(u)).blob(); return new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result as string); r.onerror = () => no(r.error); r.readAsDataURL(b) }) }
/** The app's styles as they are on paper: print rules always on, screen-size rules off, fonts carried inside. */
async function paperCss() {
  let css = ''
  const add = (rules: CSSRuleList) => { for (const r of rules) {
    if (r instanceof CSSMediaRule) { if (/print/.test(r.conditionText)) add(r.cssRules) }
    else if (!(r instanceof CSSPageRule)) css += r.cssText + '\n'
  } }
  for (const s of document.styleSheets) add(s.cssRules)
  const files = [...new Set([...css.matchAll(/url\("?([^")]+\.woff2?)"?\)/g)].map(m => m[1]))], used = files.filter(f => f.endsWith('2'))
  const inside = new Map(await Promise.all(used.map(async f => [f, await dataUrl(new URL(f, document.baseURI).href)] as const)))
  // @font-face lists a second, older format; only the first is carried
  return css.replace(/,\s*url\("?[^")]+\.woff"?\)\s*format\("woff"\)/g, '').replace(/url\("?([^")]+\.woff2)"?\)/g, (_, f) => `url(${inside.get(f)})`) +
    `html,svg{font-size:13px}body,.sheetbody{margin:0;width:${W}px;background:#fff;color:var(--ink);font:13px/1.5 Digits,'Mukta Malar',system-ui,sans-serif}.report{box-shadow:none}`
}
/** Rows and boxes that must stay whole; a page may end only where none of them is cut. */
const WHOLE = '.rephead,.col>h2,.first,.ghead,.col li,.sum,.left,.side>h2,.result,.counts,tr,.note,.side .row'
export async function reportPages(report: HTMLElement, foot: string): Promise<HTMLCanvasElement[]> {
  const copy = report.cloneNode(true) as HTMLElement
  copy.querySelectorAll('.noprint').forEach(e => e.remove())
  await Promise.all([...copy.querySelectorAll('img')].map(async i => { i.src = await dataUrl(i.src) }))
  const css = await paperCss(), frame = document.createElement('iframe')
  frame.style.cssText = `position:fixed;left:-9999px;top:0;width:${W}px;height:2000px;border:0`; frame.setAttribute('aria-hidden', 'true')
  document.body.append(frame)
  try {
    const doc = frame.contentDocument!; doc.open(); doc.write('<!doctype html><html><head><style></style></head><body></body></html>'); doc.close()
    doc.querySelector('style')!.textContent = css; doc.body.append(doc.importNode(copy, true)); await doc.fonts.ready
    await Promise.all([...doc.fonts].map(f => f.status === 'unloaded' ? undefined : f.loaded.catch(() => {}))); await new Promise(ok => setTimeout(ok, 50))
    const box = (e: Element) => { const r = e.getBoundingClientRect(); return [r.top, r.bottom] as const }
    const total = Math.ceil(doc.body.getBoundingClientRect().height), whole = [...doc.querySelectorAll(WHOLE)].map(box)
    // a heading goes with the first row under it, a total with the last row above it
    for (const h of doc.querySelectorAll('.ghead,.side>h2,thead')) { const next = h.matches('thead') ? h.parentElement!.querySelector('tbody tr') : h.matches('.ghead') ? h.parentElement!.querySelector('li') : h.nextElementSibling; if (next) whole.push([box(h)[0], next.matches('.scroll,.ledger') ? box(h)[1] + 60 : box(next)[1]]) }
    for (const s of doc.querySelectorAll('.sum,tfoot')) { const up = [...(s.matches('tfoot') ? s.parentElement!.querySelectorAll('tbody tr') : s.parentElement!.querySelectorAll('li,.first'))].at(-1); if (up) whole.push([box(up)[0], box(s)[1]]) }
    const tables = [...doc.querySelectorAll('table')].map(x => ({ t: box(x), head: box(x.querySelector('thead') ?? x) }))
    const cuts: { from: number; to: number; head?: readonly [number, number] }[] = []
    for (let from = 0; from < total - 1;) {
      const inTable = tables.find(x => x.head[1] <= from && x.t[1] > from + 1), head = from && inTable ? inTable.head : undefined
      let to = Math.min(total, from + ROOM - (head ? head[1] - head[0] : 0))
      if (to < total) for (let again = true; again;) { again = false; for (const [a, b] of whole) if (a < to - .5 && b > to + .5 && a > from + 1) { to = a; again = true } }
      cuts.push({ from, to, head }); from = to
    }
    const xml = new XMLSerializer().serializeToString(doc.body.firstElementChild!), style = css.replace(/&/g, '&amp;').replace(/</g, '&lt;')
    const picture = new Image(); picture.src = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W * SCALE}" height="${total * SCALE}" viewBox="0 0 ${W} ${total}"><style>${style}</style><foreignObject width="${W}" height="${total}"><div xmlns="http://www.w3.org/1999/xhtml" class="sheetbody">${xml}</div></foreignObject></svg>`)
    await picture.decode()
    return cuts.map(({ from, to, head }, i) => {
      const cv = document.createElement('canvas'); cv.width = PAGE.w * SCALE; cv.height = PAGE.h * SCALE
      const g = cv.getContext('2d')!; g.fillStyle = '#fff'; g.fillRect(0, 0, cv.width, cv.height)
      const strip = (a: number, b: number, y: number) => { g.save(); g.beginPath(); g.rect(PAGE.x * SCALE, y * SCALE, W * SCALE, (b - a) * SCALE); g.clip(); g.drawImage(picture, PAGE.x * SCALE, (y - a) * SCALE, W * SCALE, total * SCALE); g.restore() }
      const extra = head ? head[1] - head[0] : 0
      if (head) strip(head[0], head[1], PAGE.y)
      strip(from, to, PAGE.y + extra)
      g.fillStyle = '#4d686e'; g.font = `${11 * SCALE}px Digits,'Mukta Malar',sans-serif`; g.textBaseline = 'middle'; const y = (PAGE.h - PAGE.y / 2) * SCALE
      g.fillText(foot, PAGE.x * SCALE, y); g.textAlign = 'right'; g.fillText(`${i + 1} / ${cuts.length}`, (PAGE.w - PAGE.x) * SCALE, y)
      return cv
    })
  } finally { frame.remove() }
}
/** The smallest PDF that holds one JPEG picture on each A4 page. */
export async function makePdf(pages: { jpg: Blob; w: number; h: number }[]): Promise<Blob> {
  const parts: BlobPart[] = [], at: number[] = []; let size = 0
  const add = (p: string | Blob) => { parts.push(p); size += typeof p === 'string' ? p.length : p.size }
  const obj = (n: number, ...body: (string | Blob)[]) => { at[n] = size; add(`${n} 0 obj\n`); body.forEach(add); add('\nendobj\n') }
  add('%PDF-1.4\n')
  obj(1, '<</Type/Catalog/Pages 2 0 R>>'); obj(2, `<</Type/Pages/Count ${pages.length}/Kids[${pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ')}]>>`)
  pages.forEach((p, i) => {
    const n = 3 + i * 3, draw = 'q 595.28 0 0 841.89 0 0 cm /P Do Q'
    obj(n, `<</Type/Page/Parent 2 0 R/MediaBox[0 0 595.28 841.89]/Resources<</XObject<</P ${n + 1} 0 R>>>>/Contents ${n + 2} 0 R>>`)
    obj(n + 1, `<</Type/XObject/Subtype/Image/Width ${p.w}/Height ${p.h}/ColorSpace/DeviceRGB/BitsPerComponent 8/Filter/DCTDecode/Length ${p.jpg.size}>>\nstream\n`, p.jpg, '\nendstream')
    obj(n + 2, `<</Length ${draw.length}>>\nstream\n${draw}\nendstream`)
  })
  const start = size, count = at.length
  add(`xref\n0 ${count}\n0000000000 65535 f \n${at.slice(1).map(a => String(a).padStart(10, '0') + ' 00000 n \n').join('')}trailer\n<</Size ${count}/Root 1 0 R>>\nstartxref\n${start}\n%%EOF`)
  return new Blob(parts, { type: 'application/pdf' })
}
