// Turns text into speech on this device with the Supertonic voice model. No text leaves the page.
importScripts('ort.wasm.min.js', 'common.js');
ort.env.wasm.numThreads = 1; // extra threads need headers this page doesn't have
ort.env.wasm.wasmPaths = new URL('./', self.location.href).href;

const VERSION = 'supertonic3-int8-1';
const PARTS = {"duration": [["v3-duration-0.bin", 3700147]], "flow": [["v3-flow-0.bin", 20000000], ["v3-flow-1.bin", 20000000], ["v3-flow-2.bin", 20000000], ["v3-flow-3.bin", 18400833]], "letters": [["v3-letters.bin", 262144]], "sound": [["v3-sound-0.bin", 20000000], ["v3-sound-1.bin", 5991073]], "text": [["v3-text-0.bin", 20000000], ["v3-text-1.bin", 16416150]], "voices": [["v3-voices.bin", 517168]]};
const RATE = 44100, HOP = 512 * 6, DIM = 24 * 6;
let S = {}, letters, styles = [];
const files = keeper('reader-voices', VERSION, PARTS), whole = id => files.whole(id);

async function load() {
  await files.dropOld();
  letters = new Int32Array((await whole('letters')).buffer);
  const v = await whole('voices'), f = new Float32Array(v.buffer, 48), a = 50 * 256, b = 8 * 16;
  for (let i = 0; i < 10; i++) styles.push({ ttl: new ort.Tensor('float32', f.slice(i * a, i * a + a), [1, 50, 256]), dp: new ort.Tensor('float32', f.slice(10 * a + i * b, 10 * a + i * b + b), [1, 8, 16]) });
  for (const id of ['duration', 'text', 'flow', 'sound']) S[id] = await ort.InferenceSession.create(await whole(id), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
}

function prepare(text, lang) {
  text = text.replace(/https?:\/\/(www\.)?([^\s/]+)\S*/g, '$2').normalize('NFKD')
    .replace(/[–‑—−]/g, '-').replace(/[“”„«»]/g, '"').replace(/[‘’´`]/g, "'").replace(/…/g, '...').replace(/[_[\]|/#→←•*]/g, ' ')
    .replace(/@/g, ' at ').replace(/&/g, { en: ' and ', fr: ' et ', es: ' y ', pt: ' e ' }[lang] || ' ').replace(/e\.g\.,?/g, 'for example,').replace(/i\.e\.,?/g, 'that is,')
    .replace(/ ([,.!?;:'])/g, '$1').replace(/"{2,}/g, '"').replace(/\s+/g, ' ').trim();
  if (!/[.!?;:,'")}]$/.test(text)) text += '.';
  const ids = []; for (const c of `<${lang}>${text}</${lang}>`) { const n = letters[c.codePointAt(0)]; if (n >= 0) ids.push(n); } // skip unknown symbols
  return ids;
}
async function say({ text, lang, voice, steps, pause }) {
  const ids = prepare(text, lang), n = ids.length, st = styles[voice];
  const text_ids = new ort.Tensor('int64', BigInt64Array.from(ids, BigInt), [1, n]), text_mask = new ort.Tensor('float32', new Float32Array(n).fill(1), [1, 1, n]);
  const secs = (await S.duration.run({ text_ids, style_dp: st.dp, text_mask })).duration.data[0] / 1.05;
  const { text_emb } = await S.text.run({ text_ids, style_ttl: st.ttl, text_mask });
  const len = Math.max(1, Math.ceil(Math.floor(secs * RATE) / HOP)), noise = new Float32Array(DIM * len);
  for (let i = 0; i < noise.length; i++) noise[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
  let x = new ort.Tensor('float32', noise, [1, DIM, len]);
  const latent_mask = new ort.Tensor('float32', new Float32Array(len).fill(1), [1, 1, len]), one = v => new ort.Tensor('float32', new Float32Array([v]), [1]), total_step = one(steps);
  for (let i = 0; i < steps; i++) x = (await S.flow.run({ noisy_latent: x, text_emb, style_ttl: st.ttl, latent_mask, text_mask, current_step: one(i), total_step })).denoised_latent;
  const wav = (await S.sound.run({ latent: x })).wav_tts.data;
  return clip(wav.subarray(0, Math.min(wav.length, Math.floor(secs * RATE))), RATE, pause);
}
serve(load, say);
