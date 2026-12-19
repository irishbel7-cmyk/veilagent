# VeilAgent — private payments for AI agents on BNB Chain

**BNB Chain Privacy Hackathon entry** · AnomaPay track (primary) ·
Hinkal / Privacy Pools (secondary narrative, see below)
Solo builder: Chairul Amri (Ayvania Lawyers) · Deadline: 15 Jan 2027 23:59 UTC

> Your payment graph is your business model. Stop giving it away.

## Problem

AI agents now hire, pay, and get paid by other agents and humans — but every
payment on a public chain leaks who paid whom, how much, and how often. An
agent's counterparties, pricing, and revenue are exposed for free to anyone
watching the chain.

## Product

VeilAgent is a private payment rail for agents, with two settlement paths
behind one invoice format:

1. **Agent identity = Pay Address.** Each agent generates an Anoma keyring
   (`@anomaorg/anoma-app-sdk`) and publishes one shareable Pay Address — no
   wallet address exposed. It also publishes an ERC-5564 stealth meta-address.
2. **Invoices / payment intents.** A payee agent issues an invoice (amount,
   token, memo-hash, expiry, meta-address) as JSON/link/QR another agent can
   consume programmatically. The memo itself never goes onchain.
3. **Shielded settlement via AnomaPay (primary track).** Payer settles through
   the Anoma App SDK shielded transfer flow — sender, receiver, and amount
   hidden. *Status: identity/Pay Address generation works today in Node
   (verified); shielded transfer is integration-ready but blocked on Anoma
   backend access/credentials from our environment — see
   `docs/SPIKE-ANOMA.md`. We do not claim a live shielded transfer yet.*
4. **Stealth settlement + receipts on BSC (live on testnet).** ERC-5564
   scheme-1 stealth addresses with view tags: funds land at a one-time address
   unlinkable to the payee's meta-address, announced onchain so the payee can
   scan with a viewing key. Non-custodial invoice registry contract.
5. **View-key audit.** Share the viewing key with an accountant/auditor to
   prove income without exposing the whole graph or any spending power.

## Live demo — BSC testnet (chain 97), verified 19 Dec 2026

Real transactions, end to end: identity → invoice → pay → scan → balance check.
Full record: [`deployments/demo-flow.json`](deployments/demo-flow.json)

| Step | Link |
|---|---|
| Contract `0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b` | [BscScan testnet](https://testnet.bscscan.com/address/0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b) |
| Deploy tx | [`0x8d9473…0638`](https://testnet.bscscan.com/tx/0x8d94737a54c8c078a00cbc4c835c7c5efbbd0924cc3c220596714bce68cb0638) |
| `createInvoice` tx | [`0xac6486…33e1e`](https://testnet.bscscan.com/tx/0xac648624b08f2a4b043f7bee19fb44d0d72e61487cefea474e9003d466b33e1e) |
| `payInvoice` tx — 0.0001 tBNB → one-time stealth `0x25e2ba…8462` | [`0xa50c1e…6644`](https://testnet.bscscan.com/tx/0xa50c1e7e36467687ce9d9b494e9fda85ee06d516158e52a0202c3fafa9ca6644) |
| Source verification | [Sourcify — exact match](https://repo.sourcify.dev/97/0xCFC7C40a36411AF8961D44f23d5C1EAcFe692e2b) |

Scan result: 1 announcement scanned from deploy block, 1 payment found,
stealth balance exactly 0.0001 tBNB, invoice marked paid onchain. All checks
in `deployments/demo-flow.json` are `true`.

## Architecture

```
Payee agent ──invoice (JSON/link/QR)──▶ Payer agent
     │                                        │
     │ Pay Address (Anoma keyring)            │ shielded transfer (AnomaPay SDK)
     │ stealth meta-address (ERC-5564)        │ or stealth payment (BSC)
     ▼                                        ▼
InvoiceRegistry (BSC)                  Announcement event (ERC-5564)
     │                                        │
     └────── scan with viewing key ◀──────────┘  → receipts / audit view
```

- `contracts/VeilAgent.sol` — invoice registry + ERC-5564 announcer +
  `payInvoice` (native) / `payInvoiceERC20` / `cancelInvoice`. Non-custodial:
  funds go straight to the one-time stealth address. Stores memo *hashes* only.
- `src/stealth.ts` — ERC-5564 scheme 1 (secp256k1 + view tags). Pinned
  encoding: `s_h = keccak256(ECDH shared secret, 33-byte compressed)`,
  view tag `s_h[0]`. Documented in-file with test vectors.
- `src/anoma.ts` — Anoma App SDK wrapper: keyring + Pay Address generation
  (with a Node WASM `file://` fetch shim), backend config.
- `src/cli.ts` / `src/veil.ts` — agent SDK/CLI: `veil identity create`,
  `veil invoice create|pay|scan`; onchain with `--contract/--key`, otherwise a
  local simulation ledger. JSON in/out for agent-to-agent use.
- `web/` — single-page UI (identity / invoice / pay / scan-audit), zero-dep
  pure-JS secp256k1+keccak that matches the TS test vectors exactly.
- `scripts/` — `deploy.ts` (BSC testnet deploy + Sourcify), `demo-flow.ts`
  (full onchain demo), `verify-demo.ts`, `verify-sourcify.ts`.

## Privacy properties (honest)

- **Shielded path (AnomaPay):** sender, receiver, amount hidden by ZK
  resources — once backend access lands. Not claimed live today.
- **Stealth path (live):** receiver unlinkable to the published meta-address;
  sender + amount remain visible onchain. We never claim amount privacy here.
- **View key:** selective disclosure for audit; spending key never shared.

## Track fit

- **AnomaPay (primary, $10,000):** the brief explicitly lists *"AI agents or
  bots that can send/receive private payments"* and *"tools for businesses,
  creators, or communities that need private payouts"*. VeilAgent is exactly
  that, built on `@anomaorg/anoma-app-sdk` (keyring, Pay Address, shielded
  transfers).
- **Hinkal / Privacy Pools (secondary narrative):** the same invoice/intent
  layer can settle through shielded-pool rails (private send/receive with
  compliance-friendly selective disclosure via view keys) where AnomaPay is
  unavailable. Narrative only today — no Hinkal/Privacy Pools integration is
  claimed; the settlement adapter is the extension point.

## Setup

Requirements: Node ≥ 22. Foundry for contract tests.

```bash
npm install
npm test            # stealth TS + web stealth + Foundry contract tests (8/8)
npm run web         # UI at http://localhost:4173

# CLI (agent-to-agent, JSON in/out)
node src/cli.ts identity create --out key/my-identity.json
node src/cli.ts invoice create --amount 0.0001 --memo "task payment" \
  --keys key/my-identity.json \
  --contract 0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b --key key/payer.json
node src/cli.ts invoice pay  --invoice veil-invoice.json --key key/payer.json
node src/cli.ts invoice scan --keys key/my-identity.json \
  --contract 0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b --from-block 149389426

# Reproduce the verified demo / verification
node scripts/demo-flow.ts        # needs tBNB in key/testnet-deployer.json
node scripts/verify-demo.ts      # re-verify demo-flow.json against chain
node scripts/verify-sourcify.ts  # Sourcify source verification
```

Notes: BSC testnet RPC default is `bsc-testnet-rpc.publicnode.com` (Binance
data-seed RPCs reject `eth_getLogs`); override with `VEIL_RPC`. Testnet only —
no mainnet funds anywhere in this repo. Keys live in `key/` (gitignored,
0600); never commit identity files.

## Docs

- `docs/PLAN.md` — hackathon plan, verified facts, progress log
- `docs/ARCHITECTURE.md` — components + privacy properties
- `docs/SPIKE-ANOMA.md` — Anoma SDK spike findings + backend blocker
- `docs/SUBMISSION.md` — X post + video script drafts

## License

MIT
