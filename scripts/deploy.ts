#!/usr/bin/env node
// Deploy VeilAgent.sol to BSC testnet (97). Needs tBNB in deployer.
// Faucet note (19 Dec 2026): official faucet requires >=0.002 BNB on BSC
// mainnet; QuickNode/Chainstack also gate on mainnet balance/API key;
// thirdweb/Zalalena/Terra require browser captcha/login. If balance is 0
// this script exits with the blocker instead of pretending to deploy.
import { readFile } from "node:fs/promises";
import { formatEther, type Hex } from "viem";
import { publicClient, walletClient, loadPrivateKey, saveJson } from "../src/veil.ts";

const KEY = process.env.VEIL_DEPLOYER_KEY ?? "key/testnet-deployer.json";
const pk = await loadPrivateKey(KEY);
const wallet = walletClient(pk);
const client = publicClient();
const account = wallet.account!;
const balance = await client.getBalance({ address: account.address });
console.log("deployer", account.address, "balance", formatEther(balance), "tBNB");
if (balance === 0n) {
  console.error("BLOCKER: deployer has 0 tBNB. Claim faucet first (see header), then re-run: node scripts/deploy.ts");
  process.exit(3);
}
const artifact = JSON.parse(await readFile("build/forge-out/VeilAgent.sol/VeilAgent.json", "utf8"));
const hash = await wallet.deployContract({ abi: artifact.abi, bytecode: artifact.bytecode.object as Hex });
console.log("deploy tx", hash);
const receipt = await client.waitForTransactionReceipt({ hash });
const address = receipt.contractAddress!;
console.log("contract", address, "block", receipt.blockNumber.toString());
const code = await client.getCode({ address });
console.log("code bytes", code ? (code.length - 2) / 2 : 0);
const record = { chainId: 97, contract: address, deployTx: hash, blockNumber: receipt.blockNumber.toString(),
  deployer: account.address, explorer: `https://testnet.bscscan.com/address/${address}`,
  txExplorer: `https://testnet.bscscan.com/tx/${hash}`, deployedAt: new Date().toISOString() };
await saveJson("deployments/bsc-testnet.json", record);
console.log(JSON.stringify(record, null, 2));
// Sourcify verification (best effort, no API key). Full flow: scripts/verify-sourcify.ts
// NOTE: forge artifact.metadata is an OBJECT — JSON.parse(it) throws
// "[object Object] is not valid JSON" (the original bug).
try {
  const src = await readFile("contracts/VeilAgent.sol", "utf8");
  const metadata = typeof artifact.metadata === "string" ? JSON.parse(artifact.metadata) : artifact.metadata;
  const res = await fetch(`https://sourcify.dev/server/v2/verify/97/${address}`, {
    method: "POST", headers: { "content-type": "application/json" },
    body: JSON.stringify({
      stdJsonInput: { language: "Solidity",
        sources: { "contracts/VeilAgent.sol": { content: src } },
        settings: { optimizer: metadata.settings.optimizer, metadata: metadata.settings.metadata,
          evmVersion: metadata.settings.evmVersion,
          outputSelection: { "*": { "*": ["evm.bytecode", "evm.deployedBytecode", "abi"] } } } },
      compilerVersion: metadata.compiler.version,
      contractIdentifier: "contracts/VeilAgent.sol:VeilAgent",
      creationTransactionHash: hash }),
  });
  console.log("sourcify verify", res.status, (await res.text()).slice(0, 300));
} catch (e: any) { console.log("sourcify verify failed:", e.message); }
