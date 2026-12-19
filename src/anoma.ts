// Anoma App SDK integration (spike-verified 19 Dec 2026, SDK v2.0.1).
//
// What works in Node 24:
//  - createUserKeyring(seed?) + getPayAddressFromKeyring + isValidPayAddress
//    work WITHOUT WASM init (pure TS key derivation).
//  - initSdk() (WASM) fails in plain Node: arm-bindings fetches its .wasm via
//    fetch(new URL(..., import.meta.url)) and Node fetch rejects file:// URLs.
//    Workaround below: shim global fetch for file: URLs before importing SDK.
//    With the shim, initSdk() succeeds in Node.
// What does NOT work yet:
//  - TransferBuilder.init() needs chain verifying keys from backend network
//    config; backend/indexer/envio at *.anoma.money are unreachable from this
//    VM (curl 000) and docs say endpoint access needs Heliax credentials.
//  - Installed SDK v2.0.1 does NOT export TransferBackendClient /
//    allSupportedChains / initWasm that docs.anoma.net describes — docs are
//    ahead of the published package. BSC is listed as supported in docs;
//    GenericCallForwarder on BNB Smart Chain per docs:
//    0xee4b283fA62AE445DcfDf9a34a7569a8Bc6Ba7D5 (mainnet; resolve from backend
//    network config at runtime, never hard-code for settlement).
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";

export const ANOMA_BACKEND_URL = "https://backend.anoma.money";
export const ANOMA_INDEXER_URL = "https://indexer.anoma.money";
export const ANOMA_ENVIO_URL = "https://envio.anoma.money/v1/graphql";

let sdkPromise: Promise<any> | null = null;

export function loadAnomaSdk(): Promise<any> {
  if (!sdkPromise) {
    const origFetch = globalThis.fetch;
    globalThis.fetch = async (input: any, init?: any) => {
      const url = typeof input === "string" ? input : input?.url ?? String(input);
      if (url.startsWith("file:")) {
        const buf = await readFile(fileURLToPath(url));
        return new Response(buf, { headers: { "content-type": "application/wasm" } });
      }
      return origFetch(input, init);
    };
    sdkPromise = import("@anomaorg/anoma-app-sdk");
  }
  return sdkPromise;
}

export async function createAgentIdentity(seed?: Uint8Array) {
  const sdk = await loadAnomaSdk();
  const keyring = sdk.createUserKeyring(seed);
  const payAddress: string = sdk.getPayAddressFromKeyring(keyring);
  return { keyring, payAddress, valid: sdk.isValidPayAddress(payAddress) };
}

export async function initAnomaWasm(): Promise<void> {
  const sdk = await loadAnomaSdk();
  await sdk.initSdk();
}
