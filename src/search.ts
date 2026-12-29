// Search by sound, so a name saved in Tamil is found by typing it in English (and the other way round).
// Tamil writes one letter for several English sounds (த = t, th, d, dh), so both sides are folded to the same few letters.
const TA = /[\u0b80-\u0bff]/, VOWEL: Record<string, string> = { 'ா': 'a', 'ி': 'i', 'ீ': 'i', 'ு': 'u', 'ூ': 'u', 'ெ': 'e', 'ே': 'e', 'ை': 'ai', 'ொ': 'o', 'ோ': 'o', 'ௌ': 'au', '்': '' }
const FIRST: Record<string, string> = { 'அ': 'a', 'ஆ': 'a', 'இ': 'i', 'ஈ': 'i', 'உ': 'u', 'ஊ': 'u', 'எ': 'e', 'ஏ': 'e', 'ஐ': 'ai', 'ஒ': 'o', 'ஓ': 'o', 'ஔ': 'au' }
const CONS: Record<string, string> = { 'க': 'k', 'ங': 'n', 'ச': 's', 'ஞ': 'n', 'ட': 't', 'ண': 'n', 'த': 't', 'ந': 'n', 'ப': 'p', 'ம': 'm', 'ய': 'y', 'ர': 'r', 'ல': 'l', 'வ': 'v', 'ழ': 'l', 'ள': 'l', 'ற': 'r', 'ன': 'n', 'ஜ': 'j', 'ஷ': 's', 'ஸ': 's', 'ஹ': 'h', 'ஶ': 's' }
function latin(s: string) {
  let out = ''; s = s.replace(/ற்ற/g, 'ட்ர').replace(/ன்ற/g, 'ன்ட்ர')
  for (let i = 0; i < s.length; i++) { const c = CONS[s[i]]; if (c) { const v = VOWEL[s[i + 1]]; out += c + (v ?? 'a'); if (v !== undefined) i++ } else out += FIRST[s[i]] ?? (TA.test(s[i]) ? '' : s[i]) }
  return out
}
const fold = (word: string) => latin(word).replace(/[^a-z]/g, '')
  .replace(/^gn/, 'n').replace(/tch|ch|sh/g, 's').replace(/ck/g, 'k').replace(/zh/g, 'l').replace(/([tdkgbp])h/g, '$1').replace(/x/g, 'ks')
  .replace(/c(?=[aoukrlt])/g, 'k').replace(/[cjz]/g, 's').replace(/[gq]/g, 'k').replace(/d/g, 't').replace(/[bf]/g, 'p').replace(/w/g, 'v')
  .replace(/(^|[aeiouy])h(?=[aeiouy])/g, '$1k').replace(/h/g, '')
  .replace(/ou|ov(?![aeiouy])/g, 'au').replace(/ae|ea/g, 'i').replace(/[ey]/g, 'i').replace(/o/g, 'u').replace(/(.)\1+/g, '$1')
const words = (s: string) => s.normalize('NFC').toLowerCase().replace(/[\u200b-\u200d]/g, '').split(/[^a-z0-9\u0b80-\u0bff]+/).filter(Boolean)
// Spellings that differ by more than one letter: Prabhu பிரபு, Krishna கிருஷ்ண, Jayakumar ஜெயகுமார், Lakshmi லட்சுமி, Gounder கவுண்டர், Swamy சாமி.
const SPELL: ((s: string) => string)[] = [s => s, s => s.replace(/([kpt])[iu]r(?=[aiu])/g, '$1r'), s => s.replace(/([kpt])iru/g, '$1ri'), s => s.replace(/avu/g, 'au'), s => s.replace(/svam/g, 'sam')]
const known = new Map<string, string[][]>()
function sounds(v: string) {
  let r = known.get(v); if (r) return r
  const w = words(v), from = [w, w.map(x => x.replace(/ஜெ/g, 'ஜ')), w.map(x => x.replace(/ட்சு?மி/g, 'க்ஸ்மி'))].map(x => x.map(fold).filter(Boolean))
  r = SPELL.flatMap(f => from.map(x => x.map(f))); r = [...new Map(r.map(x => [x.join(' '), x])).values()]
  if (known.size > 5000) known.clear()
  known.set(v, r); return r
}
function alike(token: string, v: string) {
  if (/\d/.test(token) || (TA.test(token) && TA.test(v))) return false
  const f = fold(token), q = [...new Set([f, f.replace(/svam/g, 'sam'), f.replace(/ir$/, 'ar'), f.replace(/iam$/, 'ian')])].filter(Boolean)
  // One or two letters match the start of a word only, or nearly every name would be listed.
  return q.some(s => sounds(v).some(w => s.length < 3 ? w.some(x => x.startsWith(s)) : w.join('').includes(s)))
}
/** Does the search text match any of these values? Every typed word has to be found. */
export function hit(q: string, ...v: (string | null | undefined)[]) {
  const s = q.trim().toLowerCase(), all = v.filter((x): x is string => !!x); if (!s || all.some(x => x.toLowerCase().includes(s))) return true
  const typed = words(s); return typed.length > 0 && typed.every(w => all.some(x => x.toLowerCase().includes(w) || alike(w, x)))
}
