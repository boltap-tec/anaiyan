import test from 'node:test'
import assert from 'node:assert/strict'
import { hit } from '../src/search.ts'
const yes = (q, ...v) => assert.ok(hit(q, ...v), `${q} should find ${v}`), no = (q, ...v) => assert.ok(!hit(q, ...v), `${q} should not find ${v}`)
test('English typing finds Tamil names', () => {
  for (const [q, v] of [['senthil', 'K.செந்தில்குமார்'], ['Senthil Kumar', 'K.செந்தில்குமார்'], ['k senthil', 'K.செந்தில்குமார்'], ['moorthy', 'மூர்த்தி'], ['murthi', 'மூர்த்தி'], ['prabhu', 'பிரபு'], ['krishnan', 'பாலகிருஷ்ணன்'], ['balakrishnan', 'பாலகிருஷ்ணன்'], ['rajendran', 'ராஜேந்திரன்'],
    ['dharmalingam', 'தர்மலிங்கம்'], ['tharmalingam', 'தர்மலிங்கம்'], ['shanmugam', 'ஷண்முகம்'], ['jayakumar', 'ஜெயகுமார்'], ['jeyakumar', 'ஜெயகுமார்'], ['lakshmi', 'லட்சுமி'], ['subramani', 'சுப்பிரமணி'], ['chandran', 'சந்திரன்'], ['mahesh', 'மகேஷ்'], ['gounder', 'கவுண்டர்'], ['vetrivel', 'வெற்றிவேல்'],
    ['palani', 'பழனி'], ['pazhani', 'பழனி'], ['balusamy', 'பாலுசாமி'], ['baluswamy', 'பாலுசாமி'], ['vignesh', 'விக்னேஷ்'], ['gnanam', 'ஞானம்'], ['vijay', 'விஜயா'], ['saraswathi', 'சரஸ்வதி'], ['thiru', 'திருமுருகன்'], ['jothi', 'ஜோதி'], ['subramaniam', 'சுப்ரமணியன்'], ['seran', 'சேரன்'], ['ser', 'சேரன்']]) yes(q, v)
})
test('each letter typed keeps the name in the list', () => { for (const [q, v] of [['krishnaveni', 'கிருஷ்ணவேணி'], ['senthilkumar', 'செந்தில்குமார்'], ['moorthy', 'மூர்த்தி'], ['shanmugam', 'ஷண்முகம்'], ['thirumurugan', 'திருமுருகன்'], ['mohan', 'மோகன்']]) for (let i = 1; i <= q.length; i++) yes(q.slice(0, i), v) })
test('Tamil typing finds Tamil and English names', () => { yes('செந்தில்', 'K.Senthilkumar'); yes('செந்', 'செந்தில்'); no('செந்', 'சிந்து') })
test('other names, numbers and codes', () => {
  no('kumar', 'மூர்த்தி'); no('senthil', 'செல்வம்'); no('mani', 'பிரபு'); no('99', 'மணி', '8800'); no('a02', 'மணி', 'A01'); no('---', 'மணி')
  yes('', 'மணி'); yes('880', 'மணி', '8800', null); yes('a01', 'மணி', 'A01'); yes('mani a01', 'மணி', 'A01'); no('mani a02', 'மணி', 'A01')
})
