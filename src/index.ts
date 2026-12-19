// VeilAgent agent SDK — skeleton (19 Dec 2026)
// Identity: Anoma App SDK keyring + Pay Address (browser WASM path).
// Settlement: AnomaPay shielded transfer if backend reachable;
// fallback: ERC-5564 stealth payment via VeilAgent contract on BSC testnet (97).
export interface Invoice {
  id: string; payeePayAddress: string; stealthMetaAddress: string;
  amountWei: string; token: "tBNB" | "USDT"; memoHash: string; expiry: number;
}
export const BSC_TESTNET = { chainId: 97, rpc: "https://data-seed-prebsc-1-s1.binance.org:8545" };
export const ERC5564_ANNOUNCER = "0x55649E01B5Df198D18D95b5cc5051630cfD45564";
export const ERC6538_REGISTRY = "0x6538E6bf4B0eBd30A8Ea093027Ac2422ce5d6538";
// TODO spike: initSdk() in browser, createUserKeyring, getPayAddressFromKeyring,
// TransferBackendClient chain config for BSC, stealth derivation (scheme 1).
