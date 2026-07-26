// Copyright 2026 Parity Technologies (UK) Ltd.
// SPDX-License-Identifier: AGPL-3.0-only

// Pins the solo-network `addChain` call in `packages/resolver/src/smoldot.ts`
// (`createSoloChain`): a solo network (`ServicesConfig.solo`) is one smoldot
// chain playing all four roles, so the single `addChain` must carry the
// UNION of every co-resident role's options (today, only the People role's
// `statementStore`) and must NOT pass `potentialRelayChains` — a solo chain
// is not a parachain, and smoldot rejects a spec that isn't one if it's
// given a relay set.

import { describe, expect, it, vi, beforeEach } from "vitest";

const mocks = vi.hoisted(() => ({
  addChain: vi.fn(),
}));

function makeFakeChain() {
  return {
    sendJsonRpc: vi.fn(),
    nextJsonRpcResponse: vi.fn(),
    jsonRpcResponses: (async function* () {})(),
    remove: vi.fn(),
  };
}

vi.mock("polkadot-api/smoldot", () => ({
  start: vi.fn(() => ({ addChain: mocks.addChain })),
}));

vi.mock("polkadot-api/smoldot/from-worker", () => ({
  startFromWorker: vi.fn(() => ({ addChain: mocks.addChain })),
}));

vi.mock("polkadot-api/smoldot/worker?worker", () => ({
  default: class MockWorker {},
}));

vi.mock("polkadot-api/sm-provider", () => ({
  getSmProvider: vi.fn((chain: unknown) => {
    const provider = vi.fn();
    (provider as Record<string, unknown>).__chain = chain;
    return provider;
  }),
}));

// A solo network's chain spec is fetched through the Asset Hub getter (see
// `createSoloChain`'s comment); the other three specs are mocked too so any
// accidental non-solo fallthrough fails loudly instead of hanging on a real
// fetch.
vi.mock("@dotli/resolver/chain-specs", () => ({
  getPaseoChainSpec: vi.fn().mockResolvedValue('{"name":"paseo"}'),
  getAssetHubPaseoChainSpec: vi
    .fn()
    .mockResolvedValue('{"name":"asset-hub-paseo"}'),
  getBulletinPaseoChainSpec: vi.fn().mockResolvedValue('{"name":"bulletin"}'),
  getPeopleChainSpec: vi.fn().mockResolvedValue('{"name":"people"}'),
  getCustomRelayChainSpec: vi.fn().mockResolvedValue('{"name":"custom-relay"}'),
}));

beforeEach(() => {
  vi.resetModules();
  mocks.addChain.mockReset();
  mocks.addChain.mockResolvedValue(makeFakeChain());
});

describe("solo network — single addChain call", () => {
  it("carries the merged statementStore and omits potentialRelayChains", async () => {
    const { setNetworkOverride, NetworkName } =
      await import("@dotli/config/network");
    setNetworkOverride(NetworkName.COMMONS);
    const { getRelayChain } = await import("@dotli/resolver/smoldot");

    await getRelayChain();

    expect(mocks.addChain).toHaveBeenCalledTimes(1);
    const options = mocks.addChain.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(options.statementStore).toEqual({ maxSeenStatements: 65536 });
    expect(options).not.toHaveProperty("potentialRelayChains");
  });

  it("adds the chain exactly once no matter which roles are requested", async () => {
    const { setNetworkOverride, NetworkName } =
      await import("@dotli/config/network");
    setNetworkOverride(NetworkName.COMMONS);
    const smoldotMod = await import("@dotli/resolver/smoldot");

    await Promise.all([
      smoldotMod.getRelayChain(),
      smoldotMod.getDappAssetHubChain(),
      smoldotMod.getBulletinChain(),
      smoldotMod.getPeopleChain(),
    ]);

    expect(mocks.addChain).toHaveBeenCalledTimes(1);
  });

  it("does not take the solo path on a non-solo network (control)", async () => {
    const { setNetworkOverride, NetworkName } =
      await import("@dotli/config/network");
    setNetworkOverride(NetworkName.PASEO_NEXT_V2);
    const { getRelayChain } = await import("@dotli/resolver/smoldot");

    await getRelayChain();

    expect(mocks.addChain).toHaveBeenCalledTimes(1);
    const options = mocks.addChain.mock.calls[0]?.[0] as Record<
      string,
      unknown
    >;
    expect(options.statementStore).toBeUndefined();
  });
});
