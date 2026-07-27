# The `commons` network

`commons` is a `dotli-community` network entry for
[cord-commons](../../..): a solo Aura+GRANDPA chain that plays all four
`ServicesConfig` roles (relay, assethub, bulletin, people) under **one**
genesis, instead of the relay + parachains topology every other network here
uses. See `ServicesConfig.solo` in `packages/config/src/network.ts` for what
that changes downstream, and `packages/resolver/src/smoldot.ts`'s
`getSoloChain()` for how the resolver adds it to smoldot exactly once.

The entry in `packages/config/src/network.ts` ships with a **placeholder**
genesis hash (`COMMONS_GENESIS_PLACEHOLDER`) because cord-commons mints a
fresh genesis on every `--dev`, `--tmp`, or `scripts/local-testnet.sh` start —
any value committed here would be stale by the next run. Point a build at a
live instance by filling it in first.

## Quick start: fill in the genesis hash (two commands)

1. Start the node (from the main `cord-commons` repo):

   ```sh
   cord-commons --dev --tmp --rpc-methods unsafe
   ```

2. Read its genesis hash and drop it into `network.ts`:

   ```sh
   curl -s -H "content-type: application/json" \
     -d '{"id":1,"jsonrpc":"2.0","method":"chain_getBlockHash","params":[0]}' \
     http://127.0.0.1:9944
   ```

   (If the node only accepts WebSocket, not plain HTTP POST, substitute
   `websocat ws://127.0.0.1:9944` piping the same JSON-RPC body, or read the
   `genesisHash` field back out of a fresh
   `docs/deployments/*.json` capture in the main repo — see
   `docs/runbooks/contract-suites.md` there for how those are produced.)

   Replace `COMMONS_GENESIS_PLACEHOLDER`'s value in
   `packages/config/src/network.ts` with the `result` field from the
   response (keep the `0x` prefix, 64 hex chars). All four role slots
   (`relay`, `assethub`, `bulletin`, `people`) read from that one constant,
   so this is the only edit needed.

This is enough to run with the **rpc-gateway** backend
(`?chainBackend=rpc-gateway`), which talks to `rpcs: ["ws://127.0.0.1:9944"]`
directly and never starts smoldot — see "Endpoints and chain state" below for
how to point that RPC endpoint (and the IPFS gateway) at your own deployment
if it isn't on localhost, and "Build and run" for the build flags.

## Optional: enable the smoldot backend

The smoldot backends (`smoldot-direct`, `smoldot-shared-worker`) need a real
chain spec, not just a genesis hash — smoldot verifies blocks itself and has
no upstream RPC to trust. Today `packages/resolver/src/chain-specs/index.ts`'s
four `commons` switch arms all call `commonsChainSpecUnavailable()`, which
throws at runtime rather than shipping a fake spec:

```
commons smoldot path requires a generated chainspec — use rpc-gateway or generate per README-commons.md
```

To generate and wire one in:

```sh
# From the main cord-commons repo, against the preset you're deploying:
cord-commons build-spec --chain dev --raw --disable-default-bootnode \
  > dotli-community/packages/resolver/src/chain-specs/commons.smol.json
```

Then in `packages/resolver/src/chain-specs/index.ts`:

1. Add `import commonsUrl from "./commons.smol.json?url";` alongside the
   other chain-spec imports.
2. Replace the four `return commonsChainSpecUnavailable();` arms (in
   `relayUrlFor`, `assetHubUrlFor`, `bulletinUrlFor`, `peopleUrlFor`) with
   `return commonsUrl;` — one file backs every role, the same pattern
   `paseo-bulletin.smol.json` uses for a single-role network.

**You must populate `bootNodes` in the exported spec before a smoldot backend
can sync at all — including locally.** Every cord-commons preset today exports
`bootNodes: []` (main repo `docs/runbooks/launch.md` §4.3), and a light client
with no bootnodes has no peer to warp-sync from. This is not a
production-only concern: the `rpcs` entry in the network config is used by the
rpc-gateway backend only, so it does nothing for smoldot, and an empty
`bootNodes` list leaves a local `smoldot-direct` build hanging on sync exactly
as it would leave a remote one.

Two further browser constraints on whatever multiaddr you add:

- Browser smoldot cannot dial raw TCP, so entries must be `/wss`
  (WebSocket-secure) or WebRTC, e.g.
  `/dns/rpc-1.commons.example/tcp/443/wss/p2p/12D3KooW...`.
- smoldot is started with `forbidNonLocalWs: true` (see `smoldot.ts`), so
  plaintext `ws://` is accepted only for loopback addresses. A local
  experiment can therefore use a `/ip4/127.0.0.1/tcp/30333/ws/p2p/…` bootnode,
  but anything published must be `/wss`.

Also ensure at least one reachable node serves GRANDPA warp proofs (the
default for cord-commons' `new_full`).

## Endpoints and chain state

`rpcs` is `ws://127.0.0.1:9944` on every role and `ipfsGateways` is
`http://127.0.0.1:8080`; both assume the node and the IPFS gateway run on the
same machine as the browser. Any other deployment needs `wss://` and
`https://` — a page served over HTTPS cannot connect to a plaintext endpoint.

Filling in the genesis is necessary but not sufficient for name resolution:
the dotns addresses below only resolve if the chain is in the state the main
repo's `docs/deployments/commons-dev.json` describes (authorizers funded,
personhood recognized, DotNS dispatcher wired, contract suite deployed). Bring
a fresh chain to that state with the main repo's
`scripts/bootstrap-local-platform.sh` first.

## The `dotns` addresses

`DOTNS_REGISTRY` / `DOTNS_CONTENT_RESOLVER` and the storage slots in the
`commons` entry are **not placeholders** — they're copied from the main
repo's `docs/deployments/commons-dev.json` (Task 6.2's live deploy record).
They are reproducible only for a chain built from the exact same deploy
pipeline, in the same order, from the same deployer accounts (CREATE/CREATE2/
CREATE3-derived addresses depend on the nonce sequence). A fresh production
deploy gets its own address set — re-run
`docs/runbooks/contract-suites.md`'s playbook and update both this network
entry and its own deployment record; don't treat these as portable.

## Build and run

`VITE_NETWORKS` is required at build time and lists the networks the build
offers in its settings selector. Include `commons`:

```sh
bun install
VITE_NETWORKS=commons bun run preview
# or alongside the upstream networks:
VITE_NETWORKS=paseo-next-v2,previewnet,commons bun run preview
```

`bun run preview` builds all three apps and starts `scripts/preview-server.ts`
on port 5173, which routes by hostname: the host shell is served from
`*.localhost:5173`, the sandbox from `*.app.localhost:5173`, and the protocol
iframe from `host.localhost:5173`. Select the backend per the section above:

```
http://<label>.localhost:5173/?network=commons&chainBackend=rpc-gateway
```

## What this changed for the existing networks

Nothing. `solo` is undefined for `paseo-next-v1`, `paseo-next-v2` and
`previewnet`, so they never enter the solo path: they still add a relay chain,
still pass `potentialRelayChains` for each parachain, and — because their four
roles have four distinct genesis hashes — the per-role resolution in
`chains.ts` still picks exactly the role the previous ordered genesis match
would have picked (the match order is unchanged).
