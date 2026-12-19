#!/usr/bin/env node
// veil — VeilAgent CLI: private agent payments (AnomaPay identity + ERC-5564 stealth on BSC testnet 97)
//   veil identity create [--out keys.json]
//   veil invoice create --amount 0.01 --memo "..." (--meta 0x.. | --keys keys.json) [--expiry-hours 24] [--contract 0x.. --key deployer.json] [--out invoice.json]
//   veil invoice pay --invoice invoice.json [--contract 0x.. --key payer.json]
//   veil invoice scan --keys keys.json [--contract 0x..] [--from-block N]
// Without --contract, pay/scan run against a local simulation ledger (veil-ledger.json).
import { readFile } from "node:fs/promises";
import { keccak256, toBytes, type Hex } from "viem";
import { createAgentIdentity } from "./anoma.ts";
import {
  generateStealthKeys, makeInvoice, payInvoiceLocal, scanLocal, scanOnchain,
  publicClient, walletClient, loadPrivateKey, saveJson, VEIL_ABI, deriveStealthPayment,
} from "./veil.ts";

const args = process.argv.slice(2);
function flag(name: string): string | undefined {
  const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined;
}
function need(name: string): string { const v = flag(name); if (!v) throw new Error(`missing --${name}`); return v; }
const out = (o: any) => console.log(JSON.stringify(o, null, 2));

async function main() {
  const [cmd, sub] = args;
  if (cmd === "identity" && sub === "create") {
    const stealth = generateStealthKeys();
    let payAddress: string | null = null, payValid = false;
    try { const id = await createAgentIdentity(); payAddress = id.payAddress; payValid = id.valid; } catch (e: any) { console.error("anoma identity failed:", e.message); }
    const identity = { veil: "identity/v1", createdAt: new Date().toISOString(), payAddress, payValid, stealth };
    const path = flag("out") ?? "veil-identity.json";
    await saveJson(path, identity, 0o600);
    return out({ saved: path, payAddress, payValid, stealthMetaAddress: stealth.metaAddress,
      warning: "identity file contains spend/view private keys — keep it secret, share only payAddress + stealthMetaAddress" });
  }
  if (cmd === "invoice" && sub === "create") {
    let meta = flag("meta") as Hex | undefined, payAddress: string | undefined;
    if (!meta) {
      const id = JSON.parse(await readFile(need("keys"), "utf8"));
      meta = id.stealth?.metaAddress ?? id.metaAddress; payAddress = id.payAddress;
    }
    if (!meta) throw new Error("need --meta or --keys with stealth meta-address");
    const contract = (flag("contract") ?? process.env.VEIL_CONTRACT) as Hex | undefined;
    const inv = makeInvoice({ metaAddress: meta, amountTbnb: need("amount"), memo: flag("memo") ?? "",
      expiryHours: Number(flag("expiry-hours") ?? 24), payeePayAddress: payAddress, contract });
    if (contract) {
      const pk = await loadPrivateKey(flag("key"));
      const wallet = walletClient(pk), client = publicClient();
      const hash = await wallet.writeContract({ address: contract, abi: VEIL_ABI, functionName: "createInvoice",
        args: [inv.stealthMetaAddress, inv.memoHash, BigInt(inv.amountWei), BigInt(inv.expiry)] });
      const receipt = await client.waitForTransactionReceipt({ hash });
      // invoiceId is emitted in InvoiceCreated topic1
      const log = receipt.logs.find(l => l.topics.length > 1);
      if (log) inv.id = log.topics[1] as Hex;
      inv.createdTx = hash;
      inv.mode = "onchain";
    }
    const path = flag("out") ?? "veil-invoice.json";
    await saveJson(path, inv);
    return out({ saved: path, ...inv });
  }
  if (cmd === "invoice" && sub === "pay") {
    const inv = JSON.parse(await readFile(need("invoice"), "utf8"));
    const contract = (flag("contract") ?? inv.contract ?? process.env.VEIL_CONTRACT) as Hex | undefined;
    if (!contract) return out(await payInvoiceLocal(inv));
    const pay = deriveStealthPayment(inv.stealthMetaAddress);
    const pk = await loadPrivateKey(flag("key"));
    const wallet = walletClient(pk), client = publicClient();
    const hash = await wallet.writeContract({ address: contract, abi: VEIL_ABI, functionName: "payInvoice",
      args: [inv.id, pay.stealthAddress, pay.ephemeralPubKey, pay.metadata], value: BigInt(inv.amountWei) });
    const receipt = await client.waitForTransactionReceipt({ hash });
    return out({ mode: "onchain", txHash: hash, blockNumber: receipt.blockNumber.toString(),
      stealthAddress: pay.stealthAddress, viewTag: pay.viewTag, amountTbnb: inv.amountTbnb,
      explorer: `https://testnet.bscscan.com/tx/${hash}` });
  }
  if (cmd === "invoice" && sub === "scan") {
    const id = JSON.parse(await readFile(need("keys"), "utf8"));
    const keys = id.stealth ?? id;
    const contract = (flag("contract") ?? process.env.VEIL_CONTRACT) as Hex | undefined;
    if (!contract) {
      const found = await scanLocal(keys);
      return out({ mode: "local-simulation", found: found.length, payments: found });
    }
    const from = flag("from-block") ? BigInt(flag("from-block")!) : undefined;
    const res = await scanOnchain(contract, keys, from);
    return out({ mode: "onchain", contract, ...res });
  }
  console.error("usage: veil identity create | veil invoice create|pay|scan  (see header of src/cli.ts)");
  process.exit(2);
}
main().catch(e => { console.error("error:", e.shortMessage ?? e.message); process.exit(1); });
