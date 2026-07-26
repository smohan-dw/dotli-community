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
directly and never starts smoldot — see step 3 below for how to point that
RPC endpoint (and the IPFS gateway) at your own deployment if it isn't on
localhost.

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
cord-commons export-chain-spec --chain dev --raw \
  > dotli-community/packages/resolver/src/chain-specs/commons.smol.json
```

Then in `packages/resolver/src/chain-specs/index.ts`:

1. Add `import commonsUrl from "./commons.smol.json?url";` alongside the
   other chain-spec imports.
2. Replace the four `return commonsChainSpecUnavailable();` arms (in
   `relayUrlFor`, `assetHubUrlFor`, `bulletinUrlFor`, `peopleUrlFor`) with
   `return commonsUrl;` — one file backs every role, the same pattern
   `paseo-bulletin.smol.json` uses for a single-role network.

**Before shipping a smoldot-backed build, populate `bootNodes` in the
exported spec with at least one `/wss` (WebSocket-secure) or WebRTC
multiaddr.** Browser smoldot cannot dial raw TCP; see
`docs/runbooks/launch.md` §4.3 in the main repo (search "REQUIRED at launch:
populate `/wss` bootNodes") for the full requirement and an example
multiaddr. A `--dev --tmp` node with no bootnodes configured will warp-sync
fine for `smoldot-direct`/`smoldot-shared-worker` running against
`ws://127.0.0.1:9944` locally (non-local `ws://` is otherwise blocked — see
`forbidNonLocalWs` in `smoldot.ts`), but a spec with an empty `bootNodes` list
will not work for anyone off that machine.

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
