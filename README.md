# Still For Sale

An experiment: read every US consumer product recall since 2023 and check a shop's listings against them.

**Status: stopped on Dec 24, 2026.** It failed the test written for it before it was run. The agent found 40 of 40 recalls but named a recall on 7 of 40 near misses, and the limit was 4. `bench/KILL_RESULT.md` has every number and what the 7 were. There is no web page and nothing is deployed from this version.

## What is here and runs

- `agent/recalls.ts` reads the CPSC feed: 1,625 recalls on Dec 24, 2026. `node checks/1-reader.ts` compares 30 of them with their public pages.
- `agent/finder.ts` picks up to five similar recalls by plain search. `agent/examiner.ts` (claude-haiku-5-5) names at most one. `agent/doubter.ts` (claude-sonnet-5-6) argues it is a different product. `agent/gate.ts` is plain code and decides.
- `agent/runner.ts` saves every step, retries, and picks up after a crash. `agent/shop.ts` and `agent/net.ts` read a public Shopify product list. These are tested with stand-ins and have not been run on a real shop.

```
npm install
npm test
node scripts/pull-recalls.ts
node checks/1-reader.ts
```

## Sources, libraries and models

US Consumer Product Safety Commission recall API. Canada's recall site (contains information licensed under the Open Government Licence - Canada). `@anthropic-ai/sdk`, Next.js, React, TypeScript. Built with Claude Code.
