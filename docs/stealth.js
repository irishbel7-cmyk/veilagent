// VeilAgent browser stealth helpers — ERC-5564 scheme 1, pinned 33B-compressed
// ECDH hash (same encoding as src/stealth.ts). Pure JS: secp256k1 (BigInt)
// + keccak-256, no dependencies, works offline. Test: node test/web-stealth.test.mjs
const P = 0xfffffffffffffffffffffffffffffffffffffffffffffffffffffffefffffc2fn;
const N = 0xfffffffffffffffffffffffffffffffebaaedce6af48a03bbfd25e8cd0364141n;
const G = { x: 0x79be667ef9dcbbac55a06295ce870b07029bfcdb2dce28d959f2815b16f81798n,
            y: 0x483ada7726a3c4655da4fbfc0e1108a8fd17b448a68554199c47d08ffb10d4b8n };
const mod = (a, m) => ((a % m) + m) % m;
function powmod(a, e, m) { let r = 1n; a = mod(a, m); while (e) { if (e & 1n) r = r * a % m; a = a * a % m; e >>= 1n; } return r; }
const inv = (a, m) => powmod(a, m - 2n, m);
function add(p, q) {
  if (!p) return q; if (!q) return p;
  if (p.x === q.x && mod(p.y + q.y, P) === 0n) return null;
  const l = p.x === q.x && p.y === q.y
    ? mod(3n * p.x * p.x * inv(2n * p.y, P), P)
    : mod((q.y - p.y) * inv(q.x - p.x, P), P);
  const x = mod(l * l - p.x - q.x, P);
  return { x, y: mod(l * (p.x - x) - p.y, P) };
}
function mul(k, p = G) { let r = null, a = p; k = mod(k, N); while (k) { if (k & 1n) r = add(r, a); a = add(a, a); k >>= 1n; } return r; }
const hexToBytes = h => { h = h.replace(/^0x/, ""); const b = new Uint8Array(h.length / 2); for (let i = 0; i < b.length; i++) b[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16); return b; };
const bytesToHex = b => "0x" + [...b].map(x => x.toString(16).padStart(2, "0")).join("");
const bytesToBig = b => { let x = 0n; for (const c of b) x = (x << 8n) | BigInt(c); return x; };
const bigTo32 = x => hexToBytes(x.toString(16).padStart(64, "0"));
function compress(p) { const b = new Uint8Array(33); b[0] = (p.y & 1n) ? 3 : 2; b.set(bigTo32(p.x), 1); return b; }
function decompress(b) {
  const x = bytesToBig(b.slice(1));
  const y2 = mod(x * x % P * x + 7n, P);
  let y = powmod(y2, (P + 1n) / 4n, P);
  if (Number(y & 1n) !== (b[0] & 1)) y = P - y;
  return { x, y };
}
function pointAddress(p) {
  const buf = new Uint8Array(64); buf.set(bigTo32(p.x)); buf.set(bigTo32(p.y), 32);
  return "0x" + bytesToHex(keccak256(buf)).slice(-40);
}

// keccak-256 (Keccak-f[1600], rate 1088, suffix 0x01)
const RC = [0x0000000000000001n,0x0000000000008082n,0x800000000000808an,0x8000000080008000n,0x000000000000808bn,0x0000000080000001n,0x8000000080008081n,0x8000000000008009n,0x000000000000008an,0x0000000000000088n,0x0000000080008009n,0x000000008000000an,0x000000008000808bn,0x800000000000008bn,0x8000000000008089n,0x8000000000008003n,0x8000000000008002n,0x8000000000000080n,0x000000000000800an,0x800000008000000an,0x8000000080008081n,0x8000000000008080n,0x0000000080000001n,0x8000000080008008n];
const ROT = [0,1,62,28,27,36,44,6,55,20,3,10,43,25,39,41,45,15,21,8,18,2,61,56,14];
const M64 = (1n << 64n) - 1n;
const rotl = (x, n) => n === 0 ? x : ((x << BigInt(n)) | (x >> BigInt(64 - n))) & M64;
export function keccak256(input) {
  const rate = 136, s = new Array(25).fill(0n);
  const padded = [...input, 0x01];
  while (padded.length % rate !== rate - 1) padded.push(0);
  padded.push(0x80);
  for (let off = 0; off < padded.length; off += rate) {
    for (let i = 0; i < rate / 8; i++) {
      let lane = 0n;
      for (let j = 7; j >= 0; j--) lane = (lane << 8n) | BigInt(padded[off + i * 8 + j]);
      s[i] ^= lane;
    }
    for (let round = 0; round < 24; round++) {
      const c = [], d = [];
      for (let x = 0; x < 5; x++) c[x] = s[x] ^ s[x + 5] ^ s[x + 10] ^ s[x + 15] ^ s[x + 20];
      for (let x = 0; x < 5; x++) d[x] = c[(x + 4) % 5] ^ rotl(c[(x + 1) % 5], 1);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++) s[x + 5 * y] ^= d[x];
      const b = new Array(25);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++)
        b[y + 5 * ((2 * x + 3 * y) % 5)] = rotl(s[x + 5 * y], ROT[x + 5 * y]);
      for (let x = 0; x < 5; x++) for (let y = 0; y < 5; y++)
        s[x + 5 * y] = b[x + 5 * y] ^ ((~b[((x + 1) % 5) + 5 * y]) & b[((x + 2) % 5) + 5 * y]) & M64;
      s[0] ^= RC[round];
    }
  }
  const out = new Uint8Array(32);
  for (let i = 0; i < 4; i++) for (let j = 0; j < 8; j++) out[i * 8 + j] = Number((s[i] >> BigInt(j * 8)) & 0xffn);
  return out;
}
export const keccakHex = data => bytesToHex(keccak256(typeof data === "string" ? new TextEncoder().encode(data) : data));

function randomPriv() {
  const b = new Uint8Array(32);
  (globalThis.crypto ?? { getRandomValues: a => a }).getRandomValues(b);
  return bytesToHex(bigTo32(mod(bytesToBig(b), N - 1n) + 1n));
}
export function generateStealthKeys(spendPriv, viewPriv) {
  const sp = spendPriv ?? randomPriv(), vp = viewPriv ?? randomPriv();
  const spendPub = bytesToHex(compress(mul(bytesToBig(hexToBytes(sp)))));
  const viewPub = bytesToHex(compress(mul(bytesToBig(hexToBytes(vp)))));
  return { spendPriv: sp, viewPriv: vp, spendPub, viewPub, metaAddress: spendPub + viewPub.slice(2) };
}
export function deriveStealthPayment(metaAddress, ephemeralPriv) {
  const meta = hexToBytes(metaAddress);
  if (meta.length !== 66) throw new Error("meta-address must be 66 bytes");
  const spendPub = decompress(meta.slice(0, 33)), viewPub = decompress(meta.slice(33, 66));
  const eph = ephemeralPriv ?? randomPriv();
  const shared = compress(mul(bytesToBig(hexToBytes(eph)), viewPub));
  const sh = keccak256(shared);
  const stealthPub = add(spendPub, mul(bytesToBig(sh)));
  return { stealthAddress: pointAddress(stealthPub),
    ephemeralPubKey: bytesToHex(compress(mul(bytesToBig(hexToBytes(eph))))),
    viewTag: sh[0], metadata: bytesToHex(new Uint8Array([sh[0]])) };
}
export function scanAnnouncement(keys, ephemeralPubKey, metadata, announcedStealthAddress) {
  const R = decompress(hexToBytes(ephemeralPubKey));
  const shared = compress(mul(bytesToBig(hexToBytes(keys.viewPriv)), R));
  const sh = keccak256(shared);
  const meta = hexToBytes(metadata);
  if (meta.length > 0 && meta[0] !== sh[0]) return null;
  const stealthScalar = mod(bytesToBig(hexToBytes(keys.spendPriv)) + bytesToBig(sh), N);
  const stealthAddress = pointAddress(mul(stealthScalar));
  if (announcedStealthAddress && announcedStealthAddress.toLowerCase() !== stealthAddress.toLowerCase()) return null;
  return { stealthAddress, stealthPriv: bytesToHex(bigTo32(stealthScalar)) };
}
