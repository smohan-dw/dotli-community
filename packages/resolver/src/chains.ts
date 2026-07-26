// Copyright 2026 Parity Technologies (UK) Ltd.
// SPDX-License-Identifier: AGPL-3.0-only

// dot.li Chain provider factory.
//
// Maps well-known genesis hashes to smoldot chain specs and creates
// JsonRpcProviders on demand. For Asset Hub Paseo and the Paseo relay
// chain, providers are shared with the resolver via the broker. This
// avoids spinning up duplicate parachain instances in smoldot and
// ensures dApp connections are immediately usable (the resolver's
// chain is already synced by the time a dApp loads).

import { getSmProvider } from "polkadot-api/sm-provider";
import type { JsonRpcProvider } from "polkadot-api";
import {
  getActiveServicesConfig,
  getActiveSupportedGenesisHashes,
} from "@dotli/config/network";
import { log } from "@dotli/shared/log";

import {
  getDappAssetHubProvider,
  getBulletinChain,
  getPeopleChain,
  makeNonRemovingChain,
  getRelayChain,
} from "./smoldot";

export function isChainSupported(genesisHash: string): boolean {
  return getActiveSupportedGenesisHashes().has(genesisHash.toLowerCase());
}

/** The service roles a network's config declares, keyed as in `ServicesConfig`. */
type ChainRole = "assethub" | "relay" | "bulletin" | "people";

/**
 * Match order. Identical to the ordered if-chain this replaced, so on a
 * network whose four roles have four distinct genesis hashes (every
 * relay+parachain network) resolution is unchanged.
 */
const ROLE_ORDER: readonly ChainRole[] = [
  "assethub",
  "relay",
  "bulletin",
  "people",
];

/**
 * How much a role adds to the shared chain's smoldot options. When several
 * roles share one genesis they are ONE chain in smoldot, so we must resolve
 * through the role whose getter asks for the superset of options — the
 * People role carries `statementStore`, the others carry nothing extra.
 *
 * Under the ordered if-chain this was the actual bug: with all four roles on
 * one genesis, Asset Hub matched first and every request — including the
 * People role's — got a chain added without a statement store.
 *
 * The union itself is realized in `@dotli/resolver/smoldot`: on a `solo`
 * network all four getters resolve to a single `addChain` carrying every
 * role's options, so the ranking here only decides which getter to call.
 */
const ROLE_OPTION_RANK: Record<ChainRole, number> = {
  assethub: 0,
  relay: 0,
  bulletin: 0,
  people: 1,
};

const ROLE_PROVIDER: Record<ChainRole, () => JsonRpcProvider> = {
  assethub: () => {
    log.warn("[dot.li chains] Returning shared Asset Hub provider");
    return getDappAssetHubProvider();
  },
  relay: () => {
    log.warn("[dot.li chains] Returning shared relay chain provider");
    return getSmProvider(() =>
      getRelayChain().then((chain) => makeNonRemovingChain(chain)),
    );
  },
  bulletin: () => {
    log.warn("[dot.li chains] Returning Bulletin Paseo provider (smoldot)");
    return getSmProvider(() =>
      getBulletinChain().then((chain) => makeNonRemovingChain(chain)),
    );
  },
  people: () => {
    log.warn("[dot.li chains] Returning People Paseo provider (smoldot)");
    // On a solo network `getPeopleChain()` already returns a non-removing
    // chain (it aliases the shared solo chain); this wrap is then a no-op
    // re-wrap, kept because the non-solo path still needs it — `getSmProvider`
    // calls `.remove()` on disconnect, and the raw People chain there is a
    // real, still-removable shared singleton.
    return getSmProvider(() =>
      getPeopleChain().then((chain) => makeNonRemovingChain(chain)),
    );
  },
};

/**
 * Create a JsonRpcProvider for a given genesis hash.
 *
 * Reuses the resolver's shared chains. The ChainBroker provides session
 * isolation so dApp connections cannot interfere with the resolver.
 * This means no duplicate parachain sync: the resolver's Asset Hub is
 * already synced by the time a dApp loads, so chain queries work immediately.
 *
 * Resolution is per ROLE, not first-genesis-match: a solo network declares
 * the same genesis in all four role slots, and picking the first match would
 * always answer "Asset Hub" and drop the other roles' smoldot options.
 */
export function createChainProvider(
  genesisHash: string,
): JsonRpcProvider | null {
  const key = genesisHash.toLowerCase();
  const cfg = getActiveServicesConfig();

  const roles = ROLE_ORDER.filter(
    (role) => cfg[role].genesis.toLowerCase() === key,
  );

  if (roles.length === 0) {
    log.warn(`[dot.li chains] Unsupported chain: ${genesisHash}`);
    return null;
  }

  const role = roles.reduce((best, candidate) =>
    ROLE_OPTION_RANK[candidate] > ROLE_OPTION_RANK[best] ? candidate : best,
  );

  if (roles.length > 1) {
    log.warn(
      `[dot.li chains] ${String(roles.length)} roles share this genesis (${roles.join(", ")}), resolving as "${role}"`,
    );
  }

  return ROLE_PROVIDER[role]();
}
