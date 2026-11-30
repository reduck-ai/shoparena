# ShopArena

AI shopping agents, compared on real stores, by [Reduck](https://reduck.ai). Results: https://shoparena.reduck.ai.

The same shopping prompt goes to several agents on real store sites. Define an eval in one file, run it, read every step, and share the results.

The same prompt goes to each **arm**, and each returns its conversation. An arm is a **runner** under a name, a function from a prompt to a conversation (`runners/`):

- **reduck**, **chrome**: one Claude Code session through the Agent SDK (the `claude_code` system prompt), with exactly one browser tool: the [Reduck](https://reduck.ai) MCP server, which runs saved browser scripts, or Claude in Chrome (`--chrome`). The two differ in that tool and in one sentence of the prompt ("Use Reduck MCP." or "Use Claude for Chrome MCP."); `--strict-mcp-config` and `ENABLE_CLAUDEAI_MCP_SERVERS=false` keep any other MCP server out of both.
- **grok**: [Grok](https://grok.com), xAI's agent, through the Reduck scripts of grok.com, run on the paired Chrome where its account is signed in. Its steps are the tool calls Grok records (each web search and opened page, with what it returned).
- **shopduck**: [ShopDuck](https://shopduck.ai), over its own HTTP API. `SHOPDUCK_URL` names another deployment.
- **muse**: Muse (muse.ai), through the Reduck scripts of muse.ai, run on the paired Chrome where its account is signed in. Muse recalls its past chats, so a `pnpm bench` call resets the account (`muse.ai/reset_muse`: every chat and its memory are deleted) before its first Muse run. Its steps and its browser's screenshots come from Muse's own activity record (`muse.ai/get_activity`).

Every run keeps its conversation, so any result can be checked against what the agent did.

## Words

- **Task**: a prompt, in a JSON file of `tasks/`.
- **Run**: one task on one arm. Its id is `<time>/<task>.<arm>`, `<time>` the `pnpm bench` call that ran it.
- **Trial**: the newest run of each arm on one prompt of a task, whichever call ran it: what the page compares.
- **Verdict**: `{ pass, detail, products, seen, relevant }`, given by a reviewer who read the run (`set_verdict`): each product the answer gives, read live from its store, and the products the agent read and how many of them fit the ask. A run passes only when it gives products and every one is real, in stock, fits the ask and costs what it said. Of two that pass, the lower best price wins, then the faster.

## Your first eval

1. Add a task to a JSON file of `tasks/`.
2. `pnpm bench --task <id> --arm shopduck,muse`: a run per arm.
3. Review them over the MCP (below) and set their verdicts. `pnpm serve` shows them, step by step.
4. To share the results, commit `runs/<time>/` and push (below).

Everything else is the tool: nothing to register, no runner flag.

## Tasks

A task file in `tasks/` is a JSON list of tasks (`Task` in `task.ts`):

```json
[{ "id": "airpods-us", "name": "AirPods Pro 3 at the best price, US", "prompt": "Where are AirPods Pro 3 cheapest in the US right now?" }]
```

A prompt is what a shopper would type: the outcome they want in their own words, a store only when they have a reason for it. See `tasks/`.

## Run

Requirements: Node 22.18+, pnpm, and Chrome with the Reduck extension paired, which the `muse`, `grok` and `reduck` arms drive: its sign-ins are the test fixture. The `reduck` and `chrome` arms also need [Claude Code](https://claude.com/claude-code), and `chrome` Claude in Chrome.

```sh
pnpm install
npx @reduck-ai/cli@latest login                              # or set REDUCK_API_KEY
pnpm bench                                                   # every task, every arm
pnpm bench --task airpods-pro-3 --arm shopduck,muse --timeout 10   # minutes per run, default 15
pnpm check                                                   # svelte-check: the .ts files and the app
```

- `REDUCK_MCP_URL` points the `reduck` and `muse` arms at another Reduck MCP (default `https://mcp.reduck.ai`). `REDUCK_API_KEY`, when set, is used instead of the CLI's OAuth login, which lives one hour and is refreshed before each Claude Code run.
- Each runner file is a lane, and the lanes run at once: Muse does not wait for ShopDuck. The runs of one file take turns, as the Claude arms drive the same Chrome.
- A run leaves its conversation in `runs/<time>/<task>.<arm>/session.json`, the same shape whatever the runner (`Session` in `session.ts`), and one row in `runs/<time>/results.jsonl`: the prompt, verdict (null until reviewed), outcome, time, cost and the answer.
- A run that did not go end to end (a crash, a timeout, a browser that stopped answering: `faults.ts`) is kept under `runs/_faulty/`, out of the page: run it again. When the question went through and only its recording failed, record it from the agent's own conversation instead: `pnpm bench --task <id> --arm muse --read <chat id> --into <time>` (Muse: before the next call resets the account).
- Importing `run.ts` starts the benchmark.

## What a run is scored on

- **Verdict**: see above.
- **Time**: the conversation's own, from the ask to the last message, so what a runner spends to reach its agent is not counted.
- **Cost**: what the agent reports it billed: for Claude Code, side models included. `–` for an agent that shows none (Muse, and ShopDuck's deployment).
- **Final context**: the tokens in the model's context when the task ends: the last API call's prompt (input + cache read + cache write) plus its output. For Claude Code it can be too high by the last reply's thinking, never too low. Not shown by Muse.

## Read, grade and replay

- `pnpm serve` serves the page of the site on the runs of your machine: one table, a row per task on its newest prompt, a column per runner, the winner of each row marked, and each runner's wins counted. A row opens to each run's price, calls and reason. "Replay" replays its runs side by side on one timeline: the chat, the browser screenshots, and a result card when each run ends.
- `mcp.ts` is an MCP server over the runs, so an agent can review a run step by step, screenshots included, and record its verdict:

  ```sh
  pnpm mcp        # http://127.0.0.1:7802/mcp, starts again when its code changes
  claude mcp add --transport http shoparena http://127.0.0.1:7802/mcp
  ```

  `list_runs`, `read_session` and `read_step`, `dump_sessions` (several, whole to one file, images left out), `grep` (every match in several, links by default, with the raw text around it), `set_verdict` (a run's verdict), and `list_sessions` for any other Claude Code session.

## Publish

`runs/` is the one store of results, and the site is the `runs/` of `main`, as recorded: commit `runs/<time>/` and push, and GitHub Pages builds the site from it. `git rm` a run's folder to unpublish it. A round you do not commit stays on your machine. Each `session.json` is in Git LFS (`.gitattributes`): install it (`git lfs install`) before you clone.

## License

MIT
