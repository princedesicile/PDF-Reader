// Shared by the two voice workers: saved downloads and turning samples into a playable clip.
function keeper(dbName, version, parts) {
  const total = Object.values(parts).flat().reduce((n, p) => n + p[1], 0); let got = 0;
  const db = new Promise(ok => {
    try { const r = indexedDB.open(dbName, 1); r.onupgradeneeded = () => r.result.createObjectStore('f'); r.onsuccess = () => ok(r.result); r.onerror = () => ok(null); } catch { ok(null); }
  });
  const tx = async (mode, fn) => {
    const d = await db; if (!d) return null;
    return new Promise(ok => { try { const t = d.transaction('f', mode), r = fn(t.objectStore('f')); r.onsuccess = () => ok(r.result); r.onerror = t.onabort = () => ok(null); } catch { ok(null); } });
  };
  const tell = () => postMessage({ type: 'progress', value: got / total });
  async function part([name, size], into, at) {
    const key = version + name, kept = await tx('readonly', s => s.get(key));
    if (kept?.byteLength === size) { into.set(new Uint8Array(kept), at); got += size; tell(); return; }
    for (let attempt = 0; ; attempt++) {
      let n = 0;
      try {
        const res = await fetch(name); if (!res.ok) throw new Error('HTTP ' + res.status);
        const rd = res.body.getReader();
        for (;;) { const { done, value } = await rd.read(); if (done) break; into.set(value, at + n); n += value.length; got += value.length; tell(); }
        if (n !== size) throw new Error('short file');
        break;
      } catch (e) { got -= n; if (attempt === 2) throw e; await new Promise(r => setTimeout(r, 1000)); }
    }
    await tx('readwrite', s => s.put(into.slice(at, at + size).buffer, key));
  }
  return {
    async dropOld() { for (const k of await tx('readonly', s => s.getAllKeys()) || []) if (!k.startsWith(version)) await tx('readwrite', s => s.delete(k)); },
    async whole(id) {
      const ps = parts[id], out = new Uint8Array(ps.reduce((n, p) => n + p[1], 0)); let at = 0;
      for (const p of ps) { await part(p, out, at); at += p[1]; }
      return out;
    }
  };
}

// The models put up to half a second of silence at each end. Cut it, then add only the pause we want.
function clip(wav, rate, pause) {
  const w = Math.floor(rate / 100), n = Math.floor(wav.length / w), loud = new Float32Array(n); let peak = 0;
  for (let i = 0; i < n; i++) { let m = 0; for (let j = i * w; j < (i + 1) * w; j++) m = Math.max(m, Math.abs(wav[j])); loud[i] = m; peak = Math.max(peak, m); }
  let a = 0, b = n - 1; while (a < b && loud[a] < peak * .01) a++; while (b > a && loud[b] < peak * .01) b--;
  const from = Math.max(0, a - 4) * w, to = Math.min(wav.length, (b + 7) * w), m = to - from, all = m + Math.floor(pause * rate);
  const buf = new ArrayBuffer(44 + all * 2), d = new DataView(buf), pcm = new Int16Array(buf, 44, all);
  const s = (o, t) => [...t].forEach((c, i) => d.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); d.setUint32(4, 36 + all * 2, true); s(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); s(36, 'data'); d.setUint32(40, all * 2, true);
  for (let i = 0; i < m; i++) pcm[i] = Math.max(-1, Math.min(1, wav[from + i])) * 32767;
  return { buf, dur: all / rate };
}

function serve(load, say) {
  onmessage = async ({ data: q }) => {
    if (q.type === 'load') return load(q).then(() => postMessage({ type: 'ready' })).catch(e => postMessage({ type: 'failed', message: String(e?.message || e) }));
    const t = performance.now();
    try { const r = await say(q); postMessage({ type: 'audio', key: q.key, buf: r.buf, dur: r.dur, took: (performance.now() - t) / 1000 }, [r.buf]); }
    catch (e) { postMessage({ type: 'audio', key: q.key, error: String(e?.message || e) }); }
  };
}
