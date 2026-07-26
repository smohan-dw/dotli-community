// Copyright 2026 Parity Technologies (UK) Ltd.
// SPDX-License-Identifier: AGPL-3.0-only

// Network Configuration

export const NetworkName = {
  PASEO_NEXT_V1: "paseo-next-v1",
  PASEO_NEXT_V2: "paseo-next-v2",
  PREVIEW_NET: "previewnet",
  COMMONS: "commons",
} as const;

export type NetworkName = (typeof NetworkName)[keyof typeof NetworkName];

export type Network = NetworkName;

export interface DotnsStorageSlots {
  readonly REGISTRY_RECORDS: number;
  readonly CONTENTHASH: number;
  readonly TEXT_RECORDS?: number;
}

export interface DotnsContracts {
  readonly DOTNS_REGISTRY: `0x${string}`;
  readonly DOTNS_CONTENT_RESOLVER: `0x${string}`;
  readonly storageSlots: DotnsStorageSlots;
}

export interface ChainService {
  readonly genesis: string;
  readonly rpcs: readonly string[];
}

export interface BulletinService extends ChainService {
  readonly ipfsGateways: readonly string[];
}

export interface ServicesConfig {
  readonly label: string;
  readonly description: string;
  readonly relay: ChainService;
  readonly assethub: ChainService;
  readonly bulletin: BulletinService;
  readonly people: ChainService;
  readonly dotns: DotnsContracts;
  /**
   * True for a solo Aura+GRANDPA chain that plays all four roles (relay,
   * assethub, bulletin, people) under one genesis instead of a relay +
   * parachains topology. When set:
   *  - `relay`, `assethub`, `bulletin`, and `people` all carry the SAME
   *    genesis hash (the solo chain's own).
   *  - smoldot never fetches or adds a separate relay chain for this
   *    network: `getRelayChain()` is not called, and `addChain` omits
   *    `potentialRelayChains` for every chain added on this network.
   *  - the resolver's role-union logic (`@dotli/resolver/chains`) adds the
   *    shared genesis to smoldot exactly once, with the merged options every
   *    co-resident role needs (e.g. the People role's `statementStore`).
   */
  readonly solo?: true;
}

/**
 * NOT A REAL GENESIS HASH — fill this in before pointing a build at a live
 * cord-commons instance (README-commons.md at this repo's root has the
 * two-command procedure).
 *
 * cord-commons dev and local chains regenerate genesis on every fresh start
 * (`--dev`, `--tmp`, and each new `scripts/local-testnet.sh` run mint a new
 * one), so there is no value that could be committed here and still be
 * correct tomorrow. Committing one from a past run would be worse than this
 * sentinel: it looks authoritative, and when it inevitably fails to match it
 * fails as an opaque "Unsupported chain: 0x…" rather than as an obvious
 * "nobody filled this in".
 *
 * Shaped as valid 0x + 64 lowercase hex so it satisfies the genesis-format
 * invariants the test suite asserts across every network, and spelled
 * `c0117715` ("commons") so it is greppable and unmistakably synthetic.
 */
const COMMONS_GENESIS_PLACEHOLDER =
  "0xc011771500000000000000000000000000000000000000000000000000000000";

export const NETWORK_NAME_TO_SERVICES_CONFIG: Record<
  NetworkName,
  ServicesConfig
> = {
  [NetworkName.PASEO_NEXT_V1]: {
    label: "Paseo Next V1",
    description: "Legacy Paseo Next system chains",
    relay: {
      genesis:
        "0x77afd6190f1554ad45fd0d31aee62aacc33c6db0ea801129acb813f913e0764f",
      rpcs: [
        "wss://paseo-rpc.n.dwellir.com",
        "wss://paseo.dotters.network",
        "wss://paseo.ibp.network",
        "wss://paseo.rpc.amforc.com",
      ],
    },
    assethub: {
      genesis:
        "0xd6eec26135305a8ad257a20d003357284c8aa03d0bdb2b357ab0a22371e11ef2",
      rpcs: [
        "wss://asset-hub-paseo-rpc.n.dwellir.com",
        "wss://asset-hub-paseo.dotters.network",
        "wss://asset-hub-paseo.ibp.network",
        "wss://sys.turboflakes.io/asset-hub-paseo",
      ],
    },
    bulletin: {
      genesis:
        "0x744960c32e3a3df5440e1ecd4d34096f1ce2230d7016a5ada8a765d5a622b4ea",
      rpcs: [],
      ipfsGateways: ["https://paseo-ipfs.polkadot.io"],
    },
    people: {
      genesis:
        "0xa22a2424d2cbf561eaecf7da8b1b548fa9d1939f60265e942b1049616a012f71",
      rpcs: [],
    },
    dotns: {
      DOTNS_REGISTRY: "0x4Da0d37aBe96C06ab19963F31ca2DC0412057a6f",
      DOTNS_CONTENT_RESOLVER: "0x7756DF72CBc7f062e7403cD59e45fBc78bed1cD7",
      storageSlots: { REGISTRY_RECORDS: 0, CONTENTHASH: 1 },
    },
  },
  [NetworkName.PASEO_NEXT_V2]: {
    label: "Paseo Next V2",
    description: "Upgraded Paseo Next system chains",
    relay: {
      genesis:
        "0x77afd6190f1554ad45fd0d31aee62aacc33c6db0ea801129acb813f913e0764f",
      rpcs: [
        "wss://paseo-rpc.n.dwellir.com",
        "wss://paseo.dotters.network",
        "wss://paseo.ibp.network",
        "wss://paseo.rpc.amforc.com",
      ],
    },
    assethub: {
      genesis:
        "0xbf0488dbe9daa1de1c08c5f743e26fdc2a4ecd74cf87dd1b4b1eeb99ae4ef19f",
      rpcs: ["wss://paseo-asset-hub-next-rpc.polkadot.io"],
    },
    bulletin: {
      genesis:
        "0x8cfe6717dc4becfda2e13c488a1e2061ff2dfee96e7d031157f72d36716c0a22",
      rpcs: ["wss://paseo-bulletin-next-rpc.polkadot.io"],
      ipfsGateways: ["https://paseo-bulletin-next-ipfs.polkadot.io"],
    },
    people: {
      genesis:
        "0xc5af1826b31493f08b7e2a823842f98575b806a784126f28da9608c68665afa5",
      rpcs: ["wss://paseo-people-next-system-rpc.polkadot.io"],
    },
    dotns: {
      DOTNS_REGISTRY: "0xa1b2b939E82b2ecE55Bd8a0E283818BfC1CA6CDc",
      DOTNS_CONTENT_RESOLVER: "0x8A26480b0B5Df3d4D9b95adc24a5Ecb33A5b8F64",
      storageSlots: { REGISTRY_RECORDS: 0, CONTENTHASH: 0, TEXT_RECORDS: 1 },
    },
  },
  [NetworkName.PREVIEW_NET]: {
    label: "Previewnet",
    description: "Product Preview Network",
    relay: {
      genesis:
        "0x946053e2be0d883a5ae3de0394a683c63e3b1b3b98848feb721b1b127bd4aaf4",
      rpcs: [
        "wss://previewnet.substrate.dev/relay/alice",
        "wss://previewnet.substrate.dev/relay/bob",
      ],
    },
    assethub: {
      genesis:
        "0x29f7b15e6227f86b90bf5199b5c872c28649a30e5f15fae6dd8fa9d5d48d6fbb",
      rpcs: ["wss://previewnet.substrate.dev/asset-hub"],
    },
    bulletin: {
      genesis:
        "0xf37fa1f1450ea120edbf64c3fc447f671a00e1f1095a698f42eeec073c7ee487",
      rpcs: ["wss://previewnet.substrate.dev/bulletin"],
      ipfsGateways: ["https://previewnet.substrate.dev"],
    },
    people: {
      genesis:
        "0x3389bc9179d3be32568c67278bd080d05631ac71982d28a3fe545421147b311e",
      rpcs: ["wss://previewnet.substrate.dev/people"],
    },
    dotns: {
      DOTNS_REGISTRY: "0x5622CA75C75726Da13ae46C69127C07c87538633",
      DOTNS_CONTENT_RESOLVER: "0xBD003d5Dd04E68aC60d529a46AEfBdEf8941868C",
      storageSlots: { REGISTRY_RECORDS: 0, CONTENTHASH: 0, TEXT_RECORDS: 1 },
    },
  },
  // CORD Commons: a single solo Aura+GRANDPA node that serves every role.
  // All four role slots therefore carry the SAME genesis and the SAME RPC
  // endpoint — see `solo` on ServicesConfig for what that changes downstream.
  //
  // EVERY VALUE BELOW IS DEPLOYMENT-SPECIFIC AND MUST BE RE-CHECKED BEFORE
  // USE — none of them is a portable constant. The genesis is a placeholder
  // that MUST be replaced (see COMMONS_GENESIS_PLACEHOLDER above). The dotns
  // addresses are real, from the main repo's docs/deployments/commons-dev.json,
  // and are reproducible only for a chain that re-ran the same deploy
  // pipeline in the same order; a fresh deploy gets its own set. The
  // endpoints assume the node and IPFS gateway run on this machine.
  // README-commons.md at the repo root documents how to re-derive each one.
  [NetworkName.COMMONS]: {
    label: "CORD Commons (local)",
    description: "Solo cord-commons dev node (assethub + bulletin + people)",
    relay: {
      genesis: COMMONS_GENESIS_PLACEHOLDER,
      rpcs: ["ws://127.0.0.1:9944"],
    },
    assethub: {
      genesis: COMMONS_GENESIS_PLACEHOLDER,
      rpcs: ["ws://127.0.0.1:9944"],
    },
    bulletin: {
      genesis: COMMONS_GENESIS_PLACEHOLDER,
      rpcs: ["ws://127.0.0.1:9944"],
      ipfsGateways: ["http://127.0.0.1:8080"],
    },
    people: {
      genesis: COMMONS_GENESIS_PLACEHOLDER,
      rpcs: ["ws://127.0.0.1:9944"],
    },
    dotns: {
      DOTNS_REGISTRY: "0x7f717C5870410CB38dCaa6237cDFd4886b29f341",
      DOTNS_CONTENT_RESOLVER: "0xdfc6973a0de0e40cDb62589951d551b8e926feC5",
      storageSlots: { REGISTRY_RECORDS: 0, CONTENTHASH: 0, TEXT_RECORDS: 1 },
    },
    solo: true,
  },
};

export const NETWORK_KEY = "dotli:network";

const VALID_NETWORK_LIST: readonly Network[] = [
  NetworkName.PASEO_NEXT_V1,
  NetworkName.PASEO_NEXT_V2,
  NetworkName.PREVIEW_NET,
  NetworkName.COMMONS,
];

const VALID_NETWORKS: ReadonlySet<string> = new Set<Network>(
  VALID_NETWORK_LIST,
);

/**
 * Every network name this build accepts, in declaration order.
 *
 * Exported so error messages elsewhere (e.g. the host-to-sandbox contract
 * validator) can name the accepted values without keeping their own copy of
 * the list, which drifts the moment a network is added.
 */
export function listValidNetworks(): readonly Network[] {
  return VALID_NETWORK_LIST;
}

/**
 * Networks this deployment supports, set at build time via the required
 * `VITE_NETWORKS` env var.
 */
export function getEnabledNetworks(): Network[] {
  const raw = (import.meta as { env?: Record<string, string | undefined> }).env
    ?.VITE_NETWORKS;
  if (raw === undefined || raw.trim() === "") {
    throw new Error(
      'VITE_NETWORKS is not set. The deployment must declare a comma-separated list of networks (e.g. "paseo-next-v2,previewnet").',
    );
  }
  const seen = new Set<Network>();
  const parsed: Network[] = [];
  for (const entry of raw.split(",")) {
    const trimmed = entry.trim();
    if (trimmed === "") {
      continue;
    }
    if (!isValidNetwork(trimmed)) {
      throw new Error(
        `VITE_NETWORKS contains an unknown network "${trimmed}". Valid values: ${[
          ...VALID_NETWORKS,
        ].join(", ")}.`,
      );
    }
    if (!seen.has(trimmed)) {
      seen.add(trimmed);
      parsed.push(trimmed);
    }
  }
  if (parsed.length === 0) {
    throw new Error(
      "VITE_NETWORKS is empty after parsing. Provide at least one valid network.",
    );
  }
  return parsed;
}

export function defaultNetwork(): Network {
  return getEnabledNetworks()[0];
}
let networkOverride: Network | null = null;

export function isValidNetwork(value: string): value is Network {
  return VALID_NETWORKS.has(value);
}

export function setNetworkOverride(network: Network): void {
  networkOverride = network;
}

export function getNetwork(): Network {
  if (networkOverride !== null) {
    return networkOverride;
  }
  const enabled = getEnabledNetworks();
  try {
    const stored = localStorage.getItem(NETWORK_KEY);
    if (stored !== null && isValidNetwork(stored) && enabled.includes(stored)) {
      return stored;
    }
    const computed = defaultNetwork();
    localStorage.setItem(NETWORK_KEY, computed);
    return computed;
    // eslint-disable-next-line no-restricted-syntax -- localStorage may be unavailable (private mode, quota, disabled cookies). Non-fatal by design: readers fall back to defaults, writers drop silently. No metric, noisy on every page load.
  } catch {
    /* localStorage unavailable. Intentionally non-fatal. */
  }
  return defaultNetwork();
}

export function setNetwork(network: Network): void {
  try {
    localStorage.setItem(NETWORK_KEY, network);
    // eslint-disable-next-line no-restricted-syntax
  } catch {
    /* localStorage unavailable */
  }
}

/** Full service config for the active network. */
export function getActiveServicesConfig(): ServicesConfig {
  return NETWORK_NAME_TO_SERVICES_CONFIG[getNetwork()];
}

/**
 * Genesis hashes that dApps may target on the active network. Used by the
 * protocol bridge to reject unknown chains before dispatching to smoldot.
 */
export function getActiveSupportedGenesisHashes(): Set<string> {
  const cfg = getActiveServicesConfig();
  return new Set(
    [
      cfg.relay.genesis,
      cfg.assethub.genesis,
      cfg.bulletin.genesis,
      cfg.people.genesis,
    ].map((h) => h.toLowerCase()),
  );
}

/**
 * Chains advertised to sandboxed dApps in **RPC-gateway** mode: the curated
 * system chains that have configured WSS RPC endpoints. The Bulletin chain is
 * intentionally excluded because its content is served through IPFS gateways.
 * This list controls feature advertisement, not access control: the shared
 * Rust-core connection callback also serves core-owned Bulletin operations.
 *
 * Single source of truth shared by the host's chain-support advertisement
 * (`isRemoteChainSupported`) and the gateway provider factory
 * (`createRpcChainProvider`).
 */
export function getActiveGatewayChains(): ChainService[] {
  const cfg = getActiveServicesConfig();
  return [cfg.relay, cfg.assethub, cfg.people].filter((c) => c.rpcs.length > 0);
}

/** Genesis hashes (lowercased) advertised to dApps in RPC-gateway mode. */
export function getActiveGatewaySupportedGenesisHashes(): Set<string> {
  return new Set(getActiveGatewayChains().map((c) => c.genesis.toLowerCase()));
}

/** Gateway chains accepted by the shared Rust-core connection callback. */
export function getActiveCoreGatewayChains(): ChainService[] {
  const cfg = getActiveServicesConfig();
  return [...getActiveGatewayChains(), cfg.bulletin].filter(
    (chain) => chain.rpcs.length > 0,
  );
}
