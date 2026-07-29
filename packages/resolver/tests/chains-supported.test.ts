// Copyright 2026 Parity Technologies (UK) Ltd.
// SPDX-License-Identifier: AGPL-3.0-only

// Upstream's `isChainSupported` coverage (added by #77's Rust-core port
// follow-ups). Kept in its own file rather than folded into `chains.test.ts`
// because that suite module-mocks `@dotli/config/network`; these cases exercise
// the real `getActiveSupportedGenesisHashes`/`isChainSupported` against the
// active config, which vitest's file-scoped mocks would otherwise shadow.

import { describe, expect, it } from "vitest";
import { getActiveSupportedGenesisHashes } from "@dotli/config/network";
import { isChainSupported } from "@dotli/resolver/chains";

describe("isChainSupported", () => {
  it("accepts every chain the host runtime can expose", () => {
    for (const genesisHash of getActiveSupportedGenesisHashes()) {
      expect(isChainSupported(genesisHash)).toBe(true);
    }
  });

  it("rejects unknown genesis hashes", () => {
    expect(isChainSupported("0xdeadbeef")).toBe(false);
  });
});
