// Copyright 2026 Parity Technologies (UK) Ltd.
// SPDX-License-Identifier: AGPL-3.0-only

// Pins `createChainProvider`'s per-role resolution (`packages/resolver/src/
// chains.ts`): ROLE_ORDER decides which roles match a genesis hash,
// ROLE_OPTION_RANK decides which matching role's provider actually gets
// called. On a shared-genesis (solo) network every role matches the same
// hash, and the People role must win the tie because it is the only role
// whose smoldot options (`statementStore`) are a strict superset of the
// others' — the bug this replaced always let Asset Hub match first and
// silently dropped People's options.

import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  getActiveServicesConfig: vi.fn(),
  getActiveSupportedGenesisHashes: vi.fn(),
  getDappAssetHubProvider: vi.fn(),
  getBulletinChain: vi.fn(),
  getPeopleChain: vi.fn(),
  getRelayChain: vi.fn(),
  makeNonRemovingChain: vi.fn((chain: unknown) => chain),
  getSmProvider: vi.fn((factory: () => Promise<unknown>) => {
    // Mirrors the real `getSmProvider`'s job just enough to observe which
    // underlying getter a role's provider factory reaches for: invoke it
    // eagerly instead of lazily on first RPC call.
    void factory();
    const provider = vi.fn();
    (provider as Record<string, unknown>).__factory = factory;
    return provider;
  }),
}));

vi.mock("@dotli/config/network", () => ({
  getActiveServicesConfig: mocks.getActiveServicesConfig,
  getActiveSupportedGenesisHashes: mocks.getActiveSupportedGenesisHashes,
}));

vi.mock("@dotli/shared/log", () => ({
  log: { warn: vi.fn(), debug: vi.fn(), error: vi.fn() },
}));

vi.mock("polkadot-api/sm-provider", () => ({
  getSmProvider: mocks.getSmProvider,
}));

vi.mock("@dotli/resolver/smoldot", () => ({
  getDappAssetHubProvider: mocks.getDappAssetHubProvider,
  getBulletinChain: mocks.getBulletinChain,
  getPeopleChain: mocks.getPeopleChain,
  getRelayChain: mocks.getRelayChain,
  makeNonRemovingChain: mocks.makeNonRemovingChain,
}));

const FAKE_CHAIN = {
  sendJsonRpc: vi.fn(),
  nextJsonRpcResponse: vi.fn(),
  jsonRpcResponses: (async function* () {})(),
  remove: vi.fn(),
};

let createChainProvider: typeof import("@dotli/resolver/chains").createChainProvider;

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.getDappAssetHubProvider.mockReturnValue({ __role: "assethub" });
  mocks.getRelayChain.mockResolvedValue(FAKE_CHAIN);
  mocks.getBulletinChain.mockResolvedValue(FAKE_CHAIN);
  mocks.getPeopleChain.mockResolvedValue(FAKE_CHAIN);
  const mod = await import("@dotli/resolver/chains");
  createChainProvider = mod.createChainProvider;
});

// Every role's genesis is identical, as a solo network (`ServicesConfig.
// solo`) declares it — the shape `chains.ts`'s role-union merge exists for.
const SHARED_GENESIS =
  "0xshared00000000000000000000000000000000000000000000000000000000";

function sharedGenesisConfig() {
  return {
    assethub: { genesis: SHARED_GENESIS },
    relay: { genesis: SHARED_GENESIS },
    bulletin: { genesis: SHARED_GENESIS },
    people: { genesis: SHARED_GENESIS },
  };
}

// Four distinct genesis hashes, one per role — the shape every real
// relay+parachain network (e.g. Paseo) declares.
const DISTINCT_GENESIS = {
  assethub: "0xaaaa000000000000000000000000000000000000000000000000000000000",
  relay: "0xbbbb000000000000000000000000000000000000000000000000000000000",
  bulletin: "0xcccc000000000000000000000000000000000000000000000000000000000",
  people: "0xdddd000000000000000000000000000000000000000000000000000000000",
};

function distinctGenesisConfig() {
  return {
    assethub: { genesis: DISTINCT_GENESIS.assethub },
    relay: { genesis: DISTINCT_GENESIS.relay },
    bulletin: { genesis: DISTINCT_GENESIS.bulletin },
    people: { genesis: DISTINCT_GENESIS.people },
  };
}

describe("createChainProvider — shared genesis (solo network shape)", () => {
  beforeEach(() => {
    mocks.getActiveServicesConfig.mockReturnValue(sharedGenesisConfig());
  });

  it("resolves through the People role for every request, no matter how many roles match", () => {
    createChainProvider(SHARED_GENESIS);

    expect(mocks.getPeopleChain).toHaveBeenCalledTimes(1);
    expect(mocks.getDappAssetHubProvider).not.toHaveBeenCalled();
    expect(mocks.getBulletinChain).not.toHaveBeenCalled();
    expect(mocks.getRelayChain).not.toHaveBeenCalled();
  });

  it("is case-insensitive on the genesis hash", () => {
    createChainProvider(SHARED_GENESIS.toUpperCase());

    expect(mocks.getPeopleChain).toHaveBeenCalledTimes(1);
  });
});

describe("createChainProvider — distinct genesis (paseo shape)", () => {
  beforeEach(() => {
    mocks.getActiveServicesConfig.mockReturnValue(distinctGenesisConfig());
  });

  it("resolves the Asset Hub genesis through the Asset Hub role only", () => {
    createChainProvider(DISTINCT_GENESIS.assethub);

    expect(mocks.getDappAssetHubProvider).toHaveBeenCalledTimes(1);
    expect(mocks.getRelayChain).not.toHaveBeenCalled();
    expect(mocks.getBulletinChain).not.toHaveBeenCalled();
    expect(mocks.getPeopleChain).not.toHaveBeenCalled();
  });

  it("resolves the relay genesis through the relay role only", () => {
    createChainProvider(DISTINCT_GENESIS.relay);

    expect(mocks.getRelayChain).toHaveBeenCalledTimes(1);
    expect(mocks.getDappAssetHubProvider).not.toHaveBeenCalled();
    expect(mocks.getBulletinChain).not.toHaveBeenCalled();
    expect(mocks.getPeopleChain).not.toHaveBeenCalled();
  });

  it("resolves the bulletin genesis through the bulletin role only", () => {
    createChainProvider(DISTINCT_GENESIS.bulletin);

    expect(mocks.getBulletinChain).toHaveBeenCalledTimes(1);
    expect(mocks.getDappAssetHubProvider).not.toHaveBeenCalled();
    expect(mocks.getRelayChain).not.toHaveBeenCalled();
    expect(mocks.getPeopleChain).not.toHaveBeenCalled();
  });

  it("resolves the people genesis through the people role only", () => {
    createChainProvider(DISTINCT_GENESIS.people);

    expect(mocks.getPeopleChain).toHaveBeenCalledTimes(1);
    expect(mocks.getDappAssetHubProvider).not.toHaveBeenCalled();
    expect(mocks.getRelayChain).not.toHaveBeenCalled();
    expect(mocks.getBulletinChain).not.toHaveBeenCalled();
  });

  it("returns null for an unrecognized genesis hash", () => {
    const result = createChainProvider(
      "0xffff000000000000000000000000000000000000000000000000000000000",
    );

    expect(result).toBeNull();
    expect(mocks.getDappAssetHubProvider).not.toHaveBeenCalled();
    expect(mocks.getRelayChain).not.toHaveBeenCalled();
    expect(mocks.getBulletinChain).not.toHaveBeenCalled();
    expect(mocks.getPeopleChain).not.toHaveBeenCalled();
  });
});
