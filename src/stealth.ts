// ERC-5564 stealth addresses, scheme 1 (secp256k1 + view tags).
//
// PINNED ENCODING (documented choice, test vectors in test/stealth.test.ts):
//   sharedSecret = ECDH(ephemeralPriv, viewPub)  -> compressed point, 33 bytes
//   s_h          = keccak256(sharedSecret33)
//   viewTag      = s_h[0]
//   stealthPub   = spendPub + s_h * G
//   stealthAddr  = last20(keccak256(uncompressed(stealthPub)[1:]))
//   stealthPriv  = (spendPriv + s_h) mod n        (receiver side)
// Meta-address = spendPub(33 compressed) || viewPub(33 compressed), hex.
// NOTE: some ERC-5564 implementations hash the 65-byte uncompressed shared
// point instead. We pin the 33-byte compressed form; sender and scanner MUST
// use this module (or match it) or payments will not be found.
import { secp256k1 } from "@noble/curves/secp256k1.js";
import { keccak256, bytesToHex, hexToBytes } from "viem";

const N = secp256k1.CURVE.n;
type Hex = `0x${string}`;

function mod(a: bigint, m: bigint): bigint { return ((a % m) + m) % m; }
function bytesToBigInt(b: Uint8Array): bigint {
  let x = 0n; for (const byte of b) x = (x << 8n) | BigInt(byte); return x;
}
function pointToAddress(p: InstanceType<typeof secp256k1.ProjectivePoint>): Hex {
  const uncompressed = p.toRawBytes(false); // 65 bytes, 0x04 prefix
  const hash = keccak256(uncompressed.slice(1));
  return `0x${hash.slice(-40)}` as Hex;
}

export interface StealthKeys {
  spendPriv: Hex; viewPriv: Hex;
  spendPub: Hex; viewPub: Hex;
  metaAddress: Hex; // 66 bytes
}

export function generateStealthKeys(spendPriv?: Hex, viewPriv?: Hex): StealthKeys {
  const sp = spendPriv ?? bytesToHex(secp256k1.utils.randomPrivateKey());
  const vp = viewPriv ?? bytesToHex(secp256k1.utils.randomPrivateKey());
  const spendPub = bytesToHex(secp256k1.getPublicKey(hexToBytes(sp), true));
  const viewPub = bytesToHex(secp256k1.getPublicKey(hexToBytes(vp), true));
  return { spendPriv: sp, viewPriv: vp, spendPub, viewPub, metaAddress: `${spendPub}${viewPub.slice(2)}` as Hex };
}

export interface StealthPayment {
  stealthAddress: Hex;
  ephemeralPubKey: Hex; // 33 bytes compressed
  viewTag: number;
  metadata: Hex; // ERC-5564 metadata: first byte = view tag
}

export function deriveStealthPayment(metaAddress: Hex, ephemeralPriv?: Hex): StealthPayment {
  const meta = hexToBytes(metaAddress);
  if (meta.length !== 66) throw new Error(`meta-address must be 66 bytes, got ${meta.length}`);
  const spendPub = secp256k1.ProjectivePoint.fromHex(meta.slice(0, 33));
  const viewPub = secp256k1.ProjectivePoint.fromHex(meta.slice(33, 66));
  const ephPriv = ephemeralPriv ?? bytesToHex(secp256k1.utils.randomPrivateKey());
  const ephScalar = mod(bytesToBigInt(hexToBytes(ephPriv)), N);
  const ephemeralPubKey = bytesToHex(secp256k1.getPublicKey(hexToBytes(ephPriv), true));
  const shared = viewPub.multiply(ephScalar).toRawBytes(true); // 33B compressed, pinned
  const s_h = hexToBytes(keccak256(shared));
  const stealthPub = spendPub.add(secp256k1.ProjectivePoint.BASE.multiply(mod(bytesToBigInt(s_h), N)));
  return {
    stealthAddress: pointToAddress(stealthPub),
    ephemeralPubKey,
    viewTag: s_h[0],
    metadata: bytesToHex(new Uint8Array([s_h[0]])),
  };
}

/** Receiver scan: returns stealth private key if announcement is ours, else null. */
export function scanAnnouncement(
  keys: Pick<StealthKeys, "spendPriv" | "viewPriv">,
  ephemeralPubKey: Hex,
  metadata: Hex,
  announcedStealthAddress?: Hex,
): { stealthAddress: Hex; stealthPriv: Hex } | null {
  const R = secp256k1.ProjectivePoint.fromHex(hexToBytes(ephemeralPubKey));
  const viewScalar = mod(bytesToBigInt(hexToBytes(keys.viewPriv)), N);
  const shared = R.multiply(viewScalar).toRawBytes(true);
  const s_h = hexToBytes(keccak256(shared));
  const meta = hexToBytes(metadata);
  if (meta.length > 0 && meta[0] !== s_h[0]) return null; // view tag mismatch, fast reject
  const spendScalar = mod(bytesToBigInt(hexToBytes(keys.spendPriv)), N);
  const stealthScalar = mod(spendScalar + bytesToBigInt(s_h), N);
  const stealthPriv = bytesToHex(new Uint8Array(Buffer.from(stealthScalar.toString(16).padStart(64, "0"), "hex")));
  const stealthAddress = pointToAddress(secp256k1.ProjectivePoint.BASE.multiply(stealthScalar));
  if (announcedStealthAddress && announcedStealthAddress.toLowerCase() !== stealthAddress.toLowerCase()) return null;
  return { stealthAddress, stealthPriv };
}
