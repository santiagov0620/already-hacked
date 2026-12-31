// SHA-256 without waiting, so the record can be written inside a step. Checked against Node's own in the tests.
const K = new Uint32Array(64), H = new Uint32Array(8)
{
  const root = (n: number, p: number) => { const x = n ** (1 / p); return ((x - Math.floor(x)) * 2 ** 32) >>> 0 }
  for (let n = 2, i = 0; i < 64; n++) { let prime = true; for (let d = 2; d * d <= n; d++) if (n % d === 0) { prime = false; break } if (prime) { if (i < 8) H[i] = root(n, 2); K[i++] = root(n, 3) } }
}
const turn = (x: number, n: number) => (x >>> n) | (x << (32 - n))
export function sha256(text: string): string {
  const raw = new TextEncoder().encode(text), size = ((raw.length + 72) >> 6) << 6, data = new Uint8Array(size), view = new DataView(data.buffer), h = H.slice(), w = new Uint32Array(64)
  data.set(raw); data[raw.length] = 0x80; view.setUint32(size - 8, Math.floor(raw.length / 2 ** 29)); view.setUint32(size - 4, (raw.length * 8) >>> 0)
  for (let at = 0; at < size; at += 64) {
    for (let i = 0; i < 16; i++) w[i] = view.getUint32(at + i * 4)
    for (let i = 16; i < 64; i++) { const a = w[i - 15]!, b = w[i - 2]!; w[i] = w[i - 16]! + (turn(a, 7) ^ turn(a, 18) ^ (a >>> 3)) + w[i - 7]! + (turn(b, 17) ^ turn(b, 19) ^ (b >>> 10)) }
    let [a, b, c, d, e, f, g, z] = h as unknown as [number, number, number, number, number, number, number, number]
    for (let i = 0; i < 64; i++) {
      const t = (z + (turn(e, 6) ^ turn(e, 11) ^ turn(e, 25)) + ((e & f) ^ (~e & g)) + K[i]! + w[i]!) >>> 0, u = ((turn(a, 2) ^ turn(a, 13) ^ turn(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0
      z = g; g = f; f = e; e = (d + t) >>> 0; d = c; c = b; b = a; a = (t + u) >>> 0
    }
    ;[a, b, c, d, e, f, g, z].forEach((x, i) => { h[i] = h[i]! + x })
  }
  return [...h].map(x => x.toString(16).padStart(8, '0')).join('')
}
