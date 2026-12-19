// VeilAgent shared logic: invoices, local ledger simulation, onchain (BSC testnet 97).
import { createPublicClient, createWalletClient, http, keccak256, toBytes, parseEther, formatEther, defineChain, type Hex } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { generateStealthKeys, deriveStealthPayment, scanAnnouncement, type StealthKeys } from "./stealth.ts";

export const bscTestnet = defineChain({
  id: 97, name: "BNB Smart Chain Testnet",
  nativeCurrency: { name: "tBNB", symbol: "tBNB", decimals: 18 },
  // publicnode: binance data-seed RPCs reject eth_getLogs (-32005) even for 100-block ranges (19 Dec 2026)
  rpcUrls: { default: { http: [process.env.VEIL_RPC ?? "https://bsc-testnet-rpc.publicnode.com"] } },
  blockExplorers: { default: { name: "BscScan Testnet", url: "https://testnet.bscscan.com" } },
});

export const VEIL_ABI = [
  { type: "function", name: "createInvoice", stateMutability: "nonpayable",
    inputs: [{ name: "stealthMetaAddress", type: "bytes" }, { name: "memoHash", type: "bytes32" }, { name: "amount", type: "uint256" }, { name: "expiry", type: "uint64" }],
    outputs: [{ name: "invoiceId", type: "bytes32" }] },
  { type: "function", name: "payInvoice", stateMutability: "payable",
    inputs: [{ name: "invoiceId", type: "bytes32" }, { name: "stealthAddress", type: "address" }, { name: "ephemeralPubKey", type: "bytes" }, { name: "metadata", type: "bytes" }], outputs: [] },
  { type: "function", name: "cancelInvoice", stateMutability: "nonpayable",
    inputs: [{ name: "invoiceId", type: "bytes32" }], outputs: [] },
  { type: "function", name: "invoices", stateMutability: "view",
    inputs: [{ name: "", type: "bytes32" }],
    outputs: [{ name: "payee", type: "address" }, { name: "stealthMetaAddress", type: "bytes" }, { name: "memoHash", type: "bytes32" }, { name: "amount", type: "uint256" }, { name: "expiry", type: "uint64" }, { name: "paid", type: "bool" }, { name: "stealthPaidTo", type: "address" }] },
  { type: "event", name: "InvoiceCreated", inputs: [
    { name: "invoiceId", type: "bytes32", indexed: true }, { name: "payee", type: "address", indexed: true },
    { name: "amount", type: "uint256", indexed: false }, { name: "expiry", type: "uint64", indexed: false }] },
  { type: "event", name: "Announcement", inputs: [
    { name: "schemeId", type: "uint256", indexed: true }, { name: "stealthAddress", type: "address", indexed: true },
    { name: "caller", type: "address", indexed: true }, { name: "ephemeralPubKey", type: "bytes", indexed: false },
    { name: "metadata", type: "bytes", indexed: false }] },
] as const;

export interface Invoice {
  veil: "invoice/v1"; id: Hex; stealthMetaAddress: Hex; payeePayAddress?: string;
  amountWei: string; amountTbnb: string; token: "tBNB"; memo: string; memoHash: Hex;
  expiry: number; chainId: 97; contract?: Hex; createdTx?: Hex; mode: "onchain" | "local-simulation";
}

export function publicClient() { return createPublicClient({ chain: bscTestnet, transport: http() }); }

export async function loadPrivateKey(path?: string): Promise<Hex> {
  if (process.env.VEIL_PRIVATE_KEY) return process.env.VEIL_PRIVATE_KEY as Hex;
  if (!path) throw new Error("need --key <file> or VEIL_PRIVATE_KEY");
  const raw = JSON.parse(await readFile(path, "utf8"));
  const pk = raw.privateKey ?? raw.private_key ?? raw.data?.[0]?.private_key ?? raw.data?.[0]?.privateKey;
  if (!pk) throw new Error(`no private key field in ${path}`);
  return (pk.startsWith("0x") ? pk : `0x${pk}`) as Hex;
}

export function walletClient(pk: Hex) {
  return createWalletClient({ account: privateKeyToAccount(pk), chain: bscTestnet, transport: http() });
}

export function makeInvoice(opts: { metaAddress: Hex; amountTbnb: string; memo: string; expiryHours?: number; payeePayAddress?: string; contract?: Hex }): Invoice {
  const amountWei = parseEther(opts.amountTbnb);
  const memoHash = keccak256(toBytes(opts.memo));
  const expiry = Math.floor(Date.now() / 1000) + Math.round((opts.expiryHours ?? 24) * 3600);
  const id = keccak256(toBytes(`${opts.metaAddress}:${memoHash}:${amountWei}:${expiry}:${Math.random()}`));
  return { veil: "invoice/v1", id, stealthMetaAddress: opts.metaAddress, payeePayAddress: opts.payeePayAddress,
    amountWei: amountWei.toString(), amountTbnb: opts.amountTbnb, token: "tBNB", memo: opts.memo, memoHash,
    expiry, chainId: 97, contract: opts.contract, mode: opts.contract ? "onchain" : "local-simulation" };
}

const LEDGER = process.env.VEIL_LEDGER ?? "veil-ledger.json";
export async function readLedger(): Promise<any[]> {
  if (!existsSync(LEDGER)) return [];
  try { return JSON.parse(await readFile(LEDGER, "utf8")); } catch { return []; }
}
export async function appendLedger(entry: any) {
  const all = await readLedger(); all.push(entry);
  await writeFile(LEDGER, JSON.stringify(all, null, 2));
}

export async function payInvoiceLocal(inv: Invoice) {
  const pay = deriveStealthPayment(inv.stealthMetaAddress);
  const entry = { type: "Announcement", schemeId: 1, invoiceId: inv.id, stealthAddress: pay.stealthAddress,
    ephemeralPubKey: pay.ephemeralPubKey, metadata: pay.metadata, viewTag: pay.viewTag,
    amountWei: inv.amountWei, amountTbnb: inv.amountTbnb, mode: "local-simulation", at: new Date().toISOString() };
  await appendLedger(entry);
  return entry;
}

export async function scanLocal(keys: Pick<StealthKeys, "spendPriv" | "viewPriv">) {
  const found: any[] = [];
  for (const e of await readLedger()) {
    if (e.type !== "Announcement") continue;
    const hit = scanAnnouncement(keys, e.ephemeralPubKey, e.metadata, e.stealthAddress);
    if (hit) found.push({ ...e, stealthPriv: hit.stealthPriv });
  }
  return found;
}

export async function scanOnchain(contract: Hex, keys: Pick<StealthKeys, "spendPriv" | "viewPriv">, fromBlock?: bigint) {
  const client = publicClient();
  const latest = await client.getBlockNumber();
  const start = fromBlock ?? 0n;
  const CHUNK = 500n; // public BSC RPCs reject wide eth_getLogs ranges
  const logs: any[] = [];
  for (let from = start; from <= latest; from += CHUNK) {
    const to = from + CHUNK - 1n > latest ? latest : from + CHUNK - 1n;
    logs.push(...await client.getLogs({ address: contract, event: VEIL_ABI[5], fromBlock: from, toBlock: to }));
  }
  const found: any[] = [];
  for (const log of logs) {
    const hit = scanAnnouncement(keys, log.args.ephemeralPubKey as Hex, log.args.metadata as Hex, log.args.stealthAddress as Hex);
    if (hit) {
      const bal = await client.getBalance({ address: hit.stealthAddress });
      found.push({ stealthAddress: hit.stealthAddress, stealthPriv: hit.stealthPriv, balanceWei: bal.toString(),
        balanceTbnb: formatEther(bal), txHash: log.transactionHash, blockNumber: log.blockNumber?.toString() });
    }
  }
  return { scanned: logs.length, found };
}

export { generateStealthKeys, deriveStealthPayment, scanAnnouncement, formatEther, parseEther };
export async function saveJson(path: string, obj: any, mode = 0o644) {
  const dir = path.includes("/") ? path.slice(0, path.lastIndexOf("/")) : ".";
  await mkdir(dir, { recursive: true });
  await writeFile(path, JSON.stringify(obj, null, 2), { mode });
}
