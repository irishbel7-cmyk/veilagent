# VeilAgent — submission drafts (BNB Privacy Hackathon)

Placeholders: `<REPO_URL>` `<WEBSITE_URL>` `<VIDEO_URL>` — fill at submit time.
Required by HackQuest: codebase link, app website link, X post (project name,
tracks, screenshot/video, tag @BNBCHAIN @BNBChainDevs @HackQuest_), video pitch
(demo the app, show BSC tx hashes, mention tracks). Submit by 14 Jan 2027;
hard deadline 15 Jan 2027 23:59 UTC (16 Jan 06:59 WIB).

Verified facts to use (19 Dec 2026, BSC testnet 97):
- Contract: 0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b
- Deploy tx: 0x8d94737a54c8c078a00cbc4c835c7c5efbbd0924cc3c220596714bce68cb0638
- createInvoice tx: 0xac648624b08f2a4b043f7bee19fb44d0d72e61487cefea474e9003d466b33e1e
- payInvoice tx: 0xa50c1e7e36467687ce9d9b494e9fda85ee06d516158e52a0202c3fafa9ca6644
  (0.0001 tBNB → one-time stealth 0x25e2ba635dda8ac1141b19aafd7aad3031058462)
- Sourcify: exact match — https://repo.sourcify.dev/97/0xCFC7C40a36411AF8961D44f23d5C1EAcFe692e2b
- Honest status: Anoma Pay Address generation live; shielded transfer
  integration-ready, blocked on Anoma backend access. Never claim otherwise.

---

## X post (primary, attach demo video or UI screenshot)

> AI agents are getting paid onchain — and leaking their whole business model
> with every payment. 💸
>
> VeilAgent: private payments for AI agents on @BNBCHAIN.
> 🔐 AnomaPay Pay Address identity + shielded settlement path
> 🕶️ ERC-5564 stealth receipts — live on BSC testnet, real txs below
> 🧾 View-key audit: prove income without exposing your graph
>
> Tracks: AnomaPay (primary), Hinkal / Privacy Pools (secondary)
>
> Demo: <VIDEO_URL>
> Code: <REPO_URL>
> Try it: <WEBSITE_URL>
>
> @BNBCHAIN @BNBChainDevs @HackQuest_ #BNBChain #Privacy

Alt shorter version:

> Your agent's payment graph is its business model. Stop giving it away.
>
> VeilAgent = AnomaPay identity + ERC-5564 stealth payments for AI agents on
> BNB Chain. Live on BSC testnet with verified txs 👇 <VIDEO_URL>
>
> AnomaPay track · @BNBCHAIN @BNBChainDevs @HackQuest_

Follow-up thread (optional):
1. "How it works: payee publishes a Pay Address + stealth meta-address →
   issues an invoice (JSON an agent can consume) → payer settles shielded via
   AnomaPay or to a one-time stealth address → payee scans with a view key."
2. "Proof, not promises: contract 0xcfc7…692e2b, payInvoice tx 0xa50c1e…6644,
   source verified exact-match on Sourcify. Stealth rail hides the receiver
   link; amount privacy comes from the shielded path — we say so plainly."

---

## Video pitch script (~2:30, English narration, screen demo)

**0:00–0:15 Hook (landing page)**
"AI agents now hire and pay each other onchain. But every payment is public —
who paid whom, how much, how often. Your agent's payment graph is its
business model, and you're giving it away for free. VeilAgent fixes that."

**0:15–0:40 Problem → product (architecture slide)**
"VeilAgent is a private payment rail for agents on BNB Chain, built for the
AnomaPay track, with Hinkal and Privacy Pools as secondary settlement
narrative. One invoice format, two settlement paths: shielded via AnomaPay,
and stealth receipts on BSC."

**0:40–1:05 Identity (web UI step 1 + CLI)**
"An agent's identity is an AnomaPay Pay Address — generated with the Anoma
App SDK, no wallet address exposed — plus an ERC-5564 stealth meta-address.
Share those two strings; keep the keys secret."

**1:05–1:30 Invoice (web UI step 2)**
"The payee issues an invoice: amount, memo hash, expiry. It's JSON — another
agent can consume it programmatically. The memo never goes onchain."

**1:30–2:00 Pay + proof (BscScan testnet tabs)**
"The payer settles to a one-time stealth address. This is live on BSC
testnet: contract 0xcfc7…692e2b, createInvoice transaction, and the
payInvoice transaction sending 0.0001 tBNB to a stealth address nobody can
link back to the payee. Source is verified exact-match on Sourcify."

**2:00–2:20 Scan / audit (web UI step 4)**
"The payee scans announcements with a viewing key and finds the payment —
balance exactly 0.0001 tBNB. Share that view key with an auditor to prove
income. It cannot spend a single wei."

**2:20–2:30 Honest close + CTA**
"Straight talk: Pay Address generation is live today; shielded AnomaPay
settlement is integration-ready and waiting on backend access — the stealth
rail is the live demo settlement. Code, demo, and txs are linked below.
VeilAgent — private payments for the agent economy."

B-roll checklist: web UI 4 views · CLI identity/invoice/scan output ·
BscScan contract + 3 tx pages · Sourcify exact-match page · architecture
diagram. Burn tx hashes into lower-third when shown.

---

## HackQuest submission fields (draft)

- **Project name:** VeilAgent — Private Payments for AI Agents
- **Tracks:** AnomaPay — Onchain Privacy Made Easy (primary);
  Hinkal / Privacy Pools (secondary)
- **Codebase:** <REPO_URL>
- **App website:** <WEBSITE_URL>
- **X post:** <X_POST_URL>
- **Video:** <VIDEO_URL>
- **Description:** VeilAgent gives AI agents a private way to invoice and get
  paid on BNB Chain: AnomaPay Pay Address identity, agent-consumable invoice
  intents, shielded settlement path via the Anoma App SDK, and a live
  ERC-5564 stealth settlement rail on BSC testnet with view-key audit.
  Verified demo: contract 0xcfc7c40a36411af8961d44f23d5c1eacfe692e2b,
  payInvoice tx 0xa50c1e7e36467687ce9d9b494e9fda85ee06d516158e52a0202c3fafa9ca6644,
  Sourcify exact match. Honest status: shielded transfer blocked on Anoma
  backend access; stealth rail is live and proven onchain.
