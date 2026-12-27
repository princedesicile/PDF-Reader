// British narrators: the Kokoro 82M model, run on this device. No text leaves the page.
importScripts('ort.wasm.min.js', 'common.js', 'phonemizer.js');
const PARTS = {"voices": [["k2-voices.bin", 2088960]], "model": [["k2-model-0.bin", 20000000], ["k2-model-1.bin", 20000000], ["k2-model-2.bin", 20000000], ["k2-model-3.bin", 20000000], ["k2-model-4.bin", 20000000], ["k2-model-5.bin", 20000000], ["k2-model-6.bin", 8036457]]};
const TOKENS = {";": 1, ":": 2, ",": 3, ".": 4, "!": 5, "?": 6, "—": 9, "…": 10, "\"": 11, "(": 12, ")": 13, "“": 14, "”": 15, " ": 16, "̃": 17, "ʣ": 18, "ʥ": 19, "ʦ": 20, "ʨ": 21, "ᵝ": 22, "ꭧ": 23, "A": 24, "I": 25, "O": 31, "Q": 33, "S": 35, "T": 36, "W": 39, "Y": 41, "ᵊ": 42, "a": 43, "b": 44, "c": 45, "d": 46, "e": 47, "f": 48, "h": 50, "i": 51, "j": 52, "k": 53, "l": 54, "m": 55, "n": 56, "o": 57, "p": 58, "q": 59, "r": 60, "s": 61, "t": 62, "u": 63, "v": 64, "w": 65, "x": 66, "y": 67, "z": 68, "ɑ": 69, "ɐ": 70, "ɒ": 71, "æ": 72, "β": 75, "ɔ": 76, "ɕ": 77, "ç": 78, "ɖ": 80, "ð": 81, "ʤ": 82, "ə": 83, "ɚ": 85, "ɛ": 86, "ɜ": 87, "ɟ": 90, "ɡ": 92, "ɥ": 99, "ɨ": 101, "ɪ": 102, "ʝ": 103, "ɯ": 110, "ɰ": 111, "ŋ": 112, "ɳ": 113, "ɲ": 114, "ɴ": 115, "ø": 116, "ɸ": 118, "θ": 119, "œ": 120, "ɹ": 123, "ɾ": 125, "ɻ": 126, "ʁ": 128, "ɽ": 129, "ʂ": 130, "ʃ": 131, "ʈ": 132, "ʧ": 133, "ʊ": 135, "ʋ": 136, "ʌ": 138, "ɣ": 139, "ɤ": 140, "χ": 142, "ʎ": 143, "ʒ": 147, "ʔ": 148, "ˈ": 156, "ˌ": 157, "ː": 158, "ʰ": 162, "ʲ": 164, "↓": 169, "→": 171, "↗": 172, "↘": 173, "ᵻ": 177};
const RATE = 24000, files = keeper('reader-british', 'kokoro1-fast-1', PARTS);
let model, styles;

async function load({ threads }) {
  await files.dropOld();
  ort.env.wasm.numThreads = self.crossOriginIsolated ? threads : 1; // sw.js adds the headers that allow threads
  ort.env.wasm.wasmPaths = new URL('./', self.location.href).href;
  styles = new Float32Array((await files.whole('voices')).buffer);
  model = await ort.InferenceSession.create(await files.whole('model'), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
  await phonemize('ready', 'en');
}

/* Written text -> spoken words. Follows the rules in kokoro-js (Apache-2.0, github.com/hexgrad/kokoro). */
const year = y => { const n = +y.slice(0, 4), s = y.endsWith('s') ? 's' : '', a = y.slice(0, 2), b = +y.slice(2, 4); if (n < 1100 || n % 1000 < 10) return y; return n % 1000 >= 100 && b < 10 ? (b ? `${a} oh ${b}${s}` : `${a} hundred${s}`) : `${a} ${b}${s}`; };
const clock = (_, h, m) => +m === 0 ? `${h} o'clock` : +m < 10 ? `${h} oh ${+m}` : `${h} ${m}`;
const UNIT = { $: ['dollar', 'cent', 'cents'], '£': ['pound', 'penny', 'pence'], '€': ['euro', 'cent', 'cents'] };
const money = (_, u, n, c, big) => { const [a, one, many] = UNIT[u]; if (big) return `${n}${c ? '.' + c : ''}${big} ${a}s`; const x = c ? +c.padEnd(2, '0').slice(0, 2) : 0; return `${n} ${a}${n === '1' ? '' : 's'}${x ? ` and ${x} ${x === 1 ? one : many}` : ''}`; };
function spoken(t) {
  return t.replace(/https?:\/\/(www\.)?([^\s/]+)\S*/g, '$2').replace(/[‘’´`]/g, "'").replace(/[“”„«»]/g, '"').replace(/…/g, '...').replace(/\s+/g, ' ')
    .replace(/--+|–|―/g, '—').replace(/&/g, ' and ').replace(/%/g, ' percent').replace(/@/g, ' at ').replace(/[_|#*•~^=<>]/g, ' ')
    .replace(/\bDr\.(?= [A-Z])/g, 'Doctor').replace(/\bMr\./g, 'Mister').replace(/\bMrs\./g, 'Missus').replace(/\bMs\./g, 'Miz').replace(/\bSt\.(?= [A-Z])/g, 'Saint').replace(/\bProf\./g, 'Professor').replace(/\betc\./g, 'et cetera').replace(/\be\.g\./g, 'for example').replace(/\bi\.e\./g, 'that is').replace(/\bvs\./g, 'versus').replace(/\bNo\. (?=\d)/g, 'number ')
    .replace(/(?<=\d),(?=\d{3})/g, '').replace(/([$£€])(\d+)(?:\.(\d+))?( hundred| thousand| million| billion| trillion)?/g, money)
    .replace(/\b(1[0-2]|0?[1-9]|2[0-3]|1[3-9]):([0-5]\d)\b/g, clock).replace(/(?<![\d.])\b\d{4}s?\b(?!\.\d)/g, year).replace(/(\d+)\.(\d+)/g, (_, a, b) => `${a} point ${[...b].join(' ')}`).replace(/(?<=\d)-(?=\d)/g, ' to ').trim();
}
async function tokens(text) {
  let ph = '';
  for (const s of spoken(text).split(/(\s*[;:,.!?—"()[\]{}]+\s*)/)) ph += !s ? '' : /[\p{L}\p{N}]/u.test(s) ? (await phonemize(s, 'en')).join(' ') : s.replace(/[[{]/g, '(').replace(/[\]}]/g, ')');
  ph = ph.replace(/ʲ/g, 'j').replace(/r/g, 'ɹ').replace(/x/g, 'k').replace(/ɬ/g, 'l').replace(/(?<=[a-zɹː])(?=hˈʌndɹɪd)/g, ' ').replace(/ z(?=[;:,.!?—" ]|$)/g, 'z').trim();
  return [...ph].map(c => TOKENS[c]).filter(n => n !== undefined).slice(0, 508);
}
async function say({ text, voice, pause }) {
  const ids = await tokens(text), row = Math.min(509, Math.max(0, ids.length)), at = (voice * 510 + row) * 256;
  const out = await model.run({ tokens: new ort.Tensor('int64', BigInt64Array.from([0, ...ids, 0], BigInt), [1, ids.length + 2]), style: new ort.Tensor('float32', styles.slice(at, at + 256), [1, 256]), speed: new ort.Tensor('float32', new Float32Array([1]), [1]) });
  return clip(out.audio.data, RATE, pause);
}
serve(load, say);
