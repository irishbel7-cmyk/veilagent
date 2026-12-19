#!/usr/bin/env node
// Real BSC testnet (97) demo flow: identity -> createInvoice -> payInvoice
// (0.0001 tBNB to one-time stealth address) -> scan announcements with view
// key -> verify balances onchain. Saves deployments/demo-flow.json (public
// data only, NO private keys). Identity keys go to key/demo-identity.json 0600.
import { readFile } from "node:fs/promises";
import { formatEther, type Hex } from "viem";
import { createAgentIdentity } from "../src/anoma.ts";
import {
  generateStealthKeys, deriveStealthPayment, makeInvoice, scanOnchain,
  publicClient, walletClient, loadPrivateKey, saveJson, VEIL_ABI,
} from "../src/veil.ts";

const deployment = JSON.parse(await readFile("deployments/bsc-testnet.json", "utf8"));
const contract = deployment.contract as Hex;
const deployBlock = BigInt(deployment.blockNumber);
const pk = await loadPrivateKey("key/testnet-deployer.json");
const wallet = walletClient(pk);
const client = publicClient();
const account = wallet.account!;

const balBefore = await client.getBalance({ address: account.address });
console.log("payer/deployer", account.address, "balance", formatEther(balBefore), "tBNB");
console.log("contract", contract);
if (balBefore < 200_000_000_000_000n) { // 0.0002 tBNB floor: 0.0001 pay + gas
  console.error("BLOCKER: insufficient tBNB for demo flow (need >=0.0002). Faucet cooldown 1h.");
  process.exit(3);
}

// 1) Payee identity: Anoma Pay Address + ERC-5564 stealth keys
const stealth = generateStealthKeys();
let payAddress: string | null = null, payValid = false;
try { const id = await createAgentIdentity(); payAddress = id.payAddress; payValid = id.valid; }
catch (e: any) { console.error("anoma identity failed:", e.message); }
await saveJson("key/demo-identity.json",
  { veil: "identity/v1", createdAt: new Date().toISOString(), payAddress, payValid, stealth }, 0o600);
console.log("payee Pay Address valid:", payValid, "stealth meta:", stealth.metaAddress);

// 2) Create invoice onchain (0.0001 tBNB)
const inv = makeInvoice({ metaAddress: stealth.metaAddress, amountTbnb: "0.0001",
  memo: "VeilAgent demo: agent-to-agent private payment (BSC testnet)",
  expiryHours: 24 * 30, payeePayAddress: payAddress ?? undefined, contract });
const createHash = await wallet.writeContract({ address: contract, abi: VEIL_ABI,
  functionName: "createInvoice",
  args: [inv.stealthMetaAddress, inv.memoHash, BigInt(inv.amountWei), BigInt(inv.expiry)] });
const createReceipt = await client.waitForTransactionReceipt({ hash: createHash });
const createdLog = createReceipt.logs.find(l => l.topics.length > 1);
if (!createdLog) throw new Error("InvoiceCreated log not found");
inv.id = createdLog.topics[1] as Hex;
inv.createdTx = createHash; inv.mode = "onchain";
console.log("createInvoice tx", createHash, "block", createReceipt.blockNumber.toString(), "invoiceId", inv.id);
await saveJson("deployments/demo-invoice.json", inv);

// 3) Pay invoice: derive one-time stealth address, send exactly amountWei
const pay = deriveStealthPayment(inv.stealthMetaAddress);
const stealthBalBefore = await client.getBalance({ address: pay.stealthAddress });
const payHash = await wallet.writeContract({ address: contract, abi: VEIL_ABI,
  functionName: "payInvoice",
  args: [inv.id, pay.stealthAddress, pay.ephemeralPubKey, pay.metadata],
  value: BigInt(inv.amountWei) });
const payReceipt = await client.waitForTransactionReceipt({ hash: payHash });
console.log("payInvoice tx", payHash, "block", payReceipt.blockNumber.toString(),
  "stealth", pay.stealthAddress, "viewTag", pay.viewTag);

// 4) Scan announcements from deploy block with view key
const scan = await scanOnchain(contract, stealth, deployBlock);
console.log("scan: announcements", scan.scanned, "found", scan.found.length);
const hit = scan.found.find((f: any) => f.stealthAddress.toLowerCase() === pay.stealthAddress.toLowerCase());
if (!hit) throw new Error("scan did not find our stealth payment");

// 5) Verify onchain state + balances
const stealthBalAfter = await client.getBalance({ address: pay.stealthAddress });
const payerBalAfter = await client.getBalance({ address: account.address });
const onchainInv: any = await client.readContract({ address: contract, abi: VEIL_ABI,
  functionName: "invoices", args: [inv.id] });
const checks = {
  createTxSuccess: createReceipt.status === "success",
  payTxSuccess: payReceipt.status === "success",
  stealthBalanceExact: stealthBalAfter - stealthBalBefore === BigInt(inv.amountWei),
  scanFoundPayment: !!hit,
  scanBalanceMatches: BigInt(hit.balanceWei) === stealthBalAfter,
  invoiceMarkedPaid: onchainInv[5] === true,
  invoiceStealthPaidToMatches: (onchainInv[6] as string).toLowerCase() === pay.stealthAddress.toLowerCase(),
};
console.log("checks", checks);
if (!Object.values(checks).every(Boolean)) throw new Error("demo verification failed");

const record = {
  chainId: 97, network: "BNB Smart Chain Testnet", contract,
  contractExplorer: `https://testnet.bscscan.com/address/${contract}`,
  deployTx: deployment.deployTx,
  payer: account.address,
  payee: { payAddress, payAddressValid: payValid, stealthMetaAddress: stealth.metaAddress },
  invoice: { id: inv.id, amountTbnb: inv.amountTbnb, amountWei: inv.amountWei,
    memo: inv.memo, memoHash: inv.memoHash, expiry: inv.expiry },
  createInvoice: { txHash: createHash, blockNumber: createReceipt.blockNumber.toString(),
    gasUsed: createReceipt.gasUsed.toString(),
    explorer: `https://testnet.bscscan.com/tx/${createHash}` },
  payInvoice: { txHash: payHash, blockNumber: payReceipt.blockNumber.toString(),
    gasUsed: payReceipt.gasUsed.toString(), stealthAddress: pay.stealthAddress,
    ephemeralPubKey: pay.ephemeralPubKey, viewTag: pay.viewTag, metadata: pay.metadata,
    explorer: `https://testnet.bscscan.com/tx/${payHash}`,
    stealthExplorer: `https://testnet.bscscan.com/address/${pay.stealthAddress}` },
  scan: { fromBlock: deployBlock.toString(), announcementsScanned: scan.scanned,
    found: scan.found.map((f: any) => ({ stealthAddress: f.stealthAddress,
      balanceTbnb: f.balanceTbnb, txHash: f.txHash, blockNumber: f.blockNumber })) },
  balances: { payerBeforeTbnb: formatEther(balBefore), payerAfterTbnb: formatEther(payerBalAfter),
    stealthBeforeTbnb: formatEther(stealthBalBefore), stealthAfterTbnb: formatEther(stealthBalAfter) },
  checks, verifiedAt: new Date().toISOString(),
  note: "Real BSC testnet transactions. Stealth rail: receiver unlinkable to meta-address; sender+amount visible. Amount privacy = AnomaPay shielded path (backend access pending, see docs/SPIKE-ANOMA.md).",
};
await saveJson("deployments/demo-flow.json", record);
console.log(JSON.stringify(record, null, 2));
