const cpu = (t) => { const d = process.cpuUsage(t); return (d.user + d.system) / 1000; };
const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
const LUT = new Uint8Array(256).fill(255);
for (let i = 0; i < B64.length; i++) LUT[B64.charCodeAt(i)] = i;
function fastDecode(str) {
  const n = str.length;
  let pad = 0;
  if (str.charCodeAt(n - 1) === 61) pad++;
  if (str.charCodeAt(n - 2) === 61) pad++;
  const out = new Uint8Array((n >> 2) * 3 - pad);
  let o = 0;
  for (let i = 0; i < n; i += 4) {
    const a = LUT[str.charCodeAt(i)], b = LUT[str.charCodeAt(i + 1)], c = LUT[str.charCodeAt(i + 2)], d = LUT[str.charCodeAt(i + 3)];
    out[o++] = (a << 2) | (b >> 4);
    if (o < out.length) out[o++] = ((b & 15) << 4) | (c >> 2);
    if (o < out.length) out[o++] = ((c & 3) << 6) | d;
  }
  return out;
}
const t0 = process.cpuUsage();
const { INDEX_B64 } = await import('./src/bin_index.js');
const importCpu = cpu(t0);
const t1 = process.cpuUsage();
const bin = fastDecode(INDEX_B64);
const decodeCpu = cpu(t1);
const t2 = process.cpuUsage();
const dv = new DataView(bin.buffer);
const nKeys = dv.getUint32(4, true);
let at = 8;
const keyOff = new Uint32Array(bin.buffer.slice(at, at + (nKeys + 1) * 4)); at += (nKeys + 1) * 4;
const idOff = new Uint32Array(bin.buffer.slice(at, at + (nKeys + 1) * 4)); at += (nKeys + 1) * 4;
const ids = new Uint32Array(bin.buffer.slice(at, at + idOff[nKeys] * 4)); at += idOff[nKeys] * 4;
const keyBytes = at;
const viewsCpu = cpu(t2);
if (global.gc) global.gc();
console.log(JSON.stringify({ nKeys, ids: idOff[nKeys], bytes: bin.length,
  importCpuMs: +importCpu.toFixed(0), decodeCpuMs: +decodeCpu.toFixed(0), viewsCpuMs: +viewsCpu.toFixed(1),
  totalLoadMs: +(importCpu + decodeCpu + viewsCpu).toFixed(0),
  heapMB: +(process.memoryUsage().heapUsed / 1048576).toFixed(1) }));
