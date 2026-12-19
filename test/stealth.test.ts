// Stealth test vectors — deterministic keys, pinned 33B-compressed ECDH encoding.
import assert from "node:assert";
import { generateStealthKeys, deriveStealthPayment, scanAnnouncement } from "../src/stealth.ts";
import { privateKeyToAddress } from "viem/accounts";

const SPEND = "0x0000000000000000000000000000000000000000000000000000000000000001";
const VIEW = "0x0000000000000000000000000000000000000000000000000000000000000002";
const EPH = "0x0000000000000000000000000000000000000000000000000000000000000003";

const keys = generateStealthKeys(SPEND, VIEW);
console.log("metaAddress", keys.metaAddress);
assert.equal(keys.metaAddress.length, 2 + 132);

const pay = deriveStealthPayment(keys.metaAddress, EPH);
console.log("stealthAddress", pay.stealthAddress, "viewTag", pay.viewTag, "ephemeral", pay.ephemeralPubKey);

const found = scanAnnouncement(keys, pay.ephemeralPubKey, pay.metadata, pay.stealthAddress);
assert.ok(found, "receiver must find own payment");
assert.equal(found.stealthAddress.toLowerCase(), pay.stealthAddress.toLowerCase());
// stealth private key must control the stealth address (independent check via viem)
assert.equal(privateKeyToAddress(found.stealthPriv).toLowerCase(), pay.stealthAddress.toLowerCase());
console.log("stealthPriv controls address OK");

// wrong view key -> not found
const stranger = generateStealthKeys(
  "0x0000000000000000000000000000000000000000000000000000000000000009",
  "0x0000000000000000000000000000000000000000000000000000000000000008",
);
assert.equal(scanAnnouncement(stranger, pay.ephemeralPubKey, pay.metadata, pay.stealthAddress), null);
// tampered view tag -> fast reject
assert.equal(scanAnnouncement(keys, pay.ephemeralPubKey, "0x00", pay.stealthAddress), null);
// random roundtrip x20
for (let i = 0; i < 20; i++) {
  const k = generateStealthKeys();
  const p = deriveStealthPayment(k.metaAddress);
  const f = scanAnnouncement(k, p.ephemeralPubKey, p.metadata, p.stealthAddress);
  assert.ok(f && privateKeyToAddress(f.stealthPriv).toLowerCase() === p.stealthAddress.toLowerCase());
}
console.log("ALL STEALTH TESTS PASS");
