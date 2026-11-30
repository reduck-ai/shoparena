/**
 * Run each task in `tasks/` once per arm, each runner file in a lane of its own, and record its
 * conversation.
 *
 *   pnpm bench                                        # every task, every arm
 *   pnpm bench --task t1 --arm muse,shopduck --timeout 10   # minutes per run, default 15
 *   pnpm bench --task t1 --arm muse --read <chat id> --into <time>
 *
 * `--read` records a run whose question went through but whose recording failed, from the
 * conversation the agent holds (the runner's `read`), and `--into` files it with its own call.
 *
 * An arm is a runner under its name (`runners/`): given the prompt, it returns the conversation.
 * One call writes into `runs/<time>/`, which is published as it is once committed to `main`. The
 * replay page compares the newest run of each arm on the same prompt, whichever call ran it.
 *
 * A run leaves `runs/<time>/<task>.<arm>/session.json`, its conversation, and one row in
 * `runs/<time>/results.jsonl`, with the prompt it got. Its time is the conversation's own, from the
 * ask to the last message, so what a runner spends to reach its agent is not counted. A reviewer
 * gives its verdict later (`set_verdict` in mcp.ts). A run that did not go end to end
 * (faults.ts) is kept under `runs/_faulty/`, where the page does not read it.
 */
import { appendFileSync, existsSync, mkdirSync, renameSync, writeFileSync } from "node:fs";
import { basename, join } from "node:path";
import { parseArgs } from "node:util";
import { fault } from "./faults.ts";
import claude from "./runners/claude.ts";
import grok from "./runners/grok.ts";
import muse from "./runners/muse.ts";
import shopduck from "./runners/shopduck.ts";
import type { Session } from "./session.ts";
import { tasks, type Runner, type Task } from "./task.ts";

const families = [claude, grok, muse, shopduck];
const runners: Record<string, Runner> = Object.assign({}, ...families);

const { values: flags } = parseArgs({
	options: {
		task: { type: "string" },
		arm: { type: "string" },
		timeout: { type: "string", default: "15" },
		read: { type: "string" },
		into: { type: "string" }
	}
});
/** `--task` and `--arm` each take one name or a comma-separated list. */
const only = (flag: string | undefined) => (flag ? new Set(flag.split(",")) : null);
const onlyTasks = only(flags.task);
const arms = flags.arm?.split(",") ?? Object.keys(runners);
for (const arm of arms) if (!runners[arm]) throw new Error(`no arm ${arm}: ${Object.keys(runners).join(", ")}`);
if (flags.read && (onlyTasks?.size !== 1 || arms.length !== 1 || !runners[arms[0]].read))
	throw new Error(`--read takes one --task and one --arm of: ${Object.keys(runners).filter((a) => runners[a].read).join(", ")}`);
const timeoutMs = Number(flags.timeout) * 60_000;
const RUNS = join(import.meta.dirname, "runs");
const out = join(RUNS, flags.into ?? new Date().toISOString().replace(/[:.]/g, "-"));
mkdirSync(out, { recursive: true });

async function run(task: Task, arm: string) {
	const name = `${task.id}.${arm}`;
	const dir = join(out, name);
	mkdirSync(dir, { recursive: true });
	const start = Date.now();
	const timeout = AbortSignal.timeout(timeoutMs);
	let session: Session | null = null;
	let outcome = "success";
	try {
		// A runner that does not watch the signal is left behind when the time is up.
		session = await Promise.race([
			flags.read ? runners[arm].read!(flags.read, timeout) : runners[arm](task.prompt, timeout),
			new Promise<never>((_, stop) => timeout.addEventListener("abort", () => stop(timeout.reason)))
		]);
	} catch (e) {
		outcome = timeout.aborted
			? `timeout after ${flags.timeout} min`
			: `crash: ${e instanceof Error ? e.message : String(e)}`;
	}
	if (session) writeFileSync(join(dir, "session.json"), JSON.stringify(session));
	const row = {
		task: task.id,
		arm,
		prompt: task.prompt,
		verdict: null,
		outcome,
		wallMs: session?.durationMs ?? Date.now() - start,
		// Null when the agent shows no cost: unknown, not free.
		costUsd: session?.cost?.usd ?? null,
		answer: session?.answer ?? ""
	};
	const faulty = fault(row, session?.steps ?? []);
	if (faulty) {
		const aside = join(RUNS, "_faulty", basename(out));
		mkdirSync(aside, { recursive: true });
		// A run set aside before, under the same name, keeps its folder: this one gets the time.
		const to = existsSync(join(aside, name)) ? `${name}-${Date.now()}` : name;
		renameSync(dir, join(aside, to));
		appendFileSync(join(aside, "results.jsonl"), JSON.stringify({ ...row, fault: faulty }) + "\n");
		console.log(`${name.padEnd(28)} FAULTY ${faulty}: kept in runs/_faulty/${basename(out)}`);
		return;
	}
	appendFileSync(join(out, "results.jsonl"), JSON.stringify(row) + "\n");
	console.log(
		`${name.padEnd(28)} ${(row.wallMs / 1000).toFixed(0)}s  ` +
			`${row.costUsd === null ? "$–" : `$${row.costUsd.toFixed(2)}`}  ${outcome}`
	);
}

// One lane per runner file, all at once: the runners of a file share what they drive (the Claude
// arms, the paired Chrome), so they take turns, and no file waits on another.
const todo = tasks().filter((t) => !onlyTasks || onlyTasks.has(t.id));
await Promise.all(
	families.map(async (family) => {
		for (const task of todo) for (const arm of arms) if (arm in family) await run(task, arm);
	})
);
console.log(`results: ${join(out, "results.jsonl")}`);
