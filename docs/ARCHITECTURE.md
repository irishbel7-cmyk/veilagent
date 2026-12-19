# Architecture

```
Payee agent ──invoice(JSON/link)──▶ Payer agent
     │                                   │
     │ Pay Address (Anoma keyring)       │ shielded transfer (Anoma App SDK)
     │ stealth meta-address (ERC-5564)   │ or stealth payment (BSC testnet)
     ▼                                   ▼
InvoiceRegistry (BSC testnet)     StealthAnnouncer (ERC-5564 event)
     │                                   │
     └──── scan with viewing key ◀───────┘  → receipts / audit view
```

## Components
- `contracts/VeilAgent.sol` — InvoiceRegistry + announcer + payInvoice.
  Non-custodial: funds go straight to one-time stealth address.
  Invoice stores hashes, not memos (memo stays offchain between agents).
- `src/` — TS agent SDK/CLI wrapping Anoma App SDK + viem (BSC testnet).
- `web/` — single-page UI (identity, invoice, pay, scan/audit).

## Privacy properties (honest)
- Shielded path (AnomaPay): sender, receiver, amount hidden by ZK resources.
- Stealth path: receiver unlinkable to meta-address; sender + amount visible.
  Never claim amount privacy on stealth path.
- View key: selective disclosure for audit; spending key never shared.

## Track fit
- AnomaPay: SDK keyring/Pay Address/shielded payments for AI agents. Primary.
- NEAR Intents: invoice = payment intent (desired outcome, solver-agnostic
  settlement). Secondary narrative; integrate only if time.
