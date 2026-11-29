/**
 * What the replay page reads, under `data/`: `tasks.json`, every task that has runs with its
 * trials, and `<folder>/<task>.<arm>.json`, one run with its session. Each file is exactly a type
 * of `replay/run.ts`.
 *
 * Both are read from `runs/`, the one store of results: `pnpm serve` serves them live and
 * `pnpm build` writes them into the site (vite.config.ts), so the site is the `runs/` of `main`.
 */
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import type { Run, RunWithSession, TaskTrials } from "./replay/run.ts";
import type { Session } from "./session.ts";
import type { Task } from "./task.ts";

const RUNS = join(import.meta.dirname, "runs");

/** A run as recorded, with where its transcript is: what the transcript says is read from it. */
export type Recorded = Omit<Run, "context"> & { transcript: string };

/** Every recorded run that has its conversation. A run's id is its folder under `runs/`,
 *  `<folder>/<task>.<arm>`, where run.ts writes its `session.json`. */
export function runs(): Recorded[] {
	if (!existsSync(RUNS)) return [];
	return readdirSync(RUNS).flatMap((folder) => {
		const file = join(RUNS, folder, "results.jsonl");
		if (!existsSync(file)) return [];
		return readFileSync(file, "utf8")
			.split("\n")
			.filter(Boolean)
			.map((line) => JSON.parse(line))
			.map((row) => ({
				id: `${folder}/${row.task}.${row.arm}`,
				task: row.task,
				arm: row.arm,
				prompt: row.prompt,
				verdict: row.verdict,
				outcome: row.outcome,
				wallMs: row.wallMs,
				costUsd: row.costUsd,
				answer: row.answer,
				transcript: join(RUNS, folder, `${row.task}.${row.arm}`, "session.json")
			}))
			.filter((r) => existsSync(r.transcript));
	});
}

/** Every run, without its session. */
export const list = (): Run[] => runs().map((r) => withoutSession(withSession(r)));

/** One run, whole; null when there is none. */
export function load(id: string): RunWithSession | null {
	const run = runs().find((r) => r.id === id);
	return run ? withSession(run) : null;
}

const withoutSession = ({ session: _, ...run }: RunWithSession): Run => run;

/** The tasks that have runs, each with a trial per prompt it ran on, newest first (Reduck MCP
 *  first within one); pinned tasks first, then the task run most recently first. A run whose task
 *  file is gone is left out: there is nothing to title it with. */
export function index(runs: Run[], tasks: Task[]): TaskTrials[] {
	const pinned = new Set(tasks.filter((t) => t.pinned).map((t) => t.id));
	return tasks
		.map(({ id, name, prompt }) => {
			const mine = runs.filter((r) => r.task === id).sort((a, b) => (a.id < b.id ? 1 : -1));
			const trials = Object.values(Object.groupBy(mine, (r) => r.prompt)).map((all) => ({
				id: all![0].id.split("/")[0],
				runs: all!
					.filter((r, i) => all!.findIndex((o) => o.arm === r.arm) === i)
					.sort((a, b) => b.arm.localeCompare(a.arm))
			}));
			return { id, name, prompt, trials };
		})
		.filter((t) => t.trials.length)
		.sort(
			(a, b) =>
				Number(pinned.has(b.id)) - Number(pinned.has(a.id)) ||
				(a.trials[0].id < b.trials[0].id ? 1 : -1)
		);
}

/** A run's conversation: the `session.json` run.ts wrote. */
export const readSession = (transcript: string): Session => JSON.parse(readFileSync(transcript, "utf8"));

export function withSession({ transcript, ...run }: Recorded): RunWithSession {
	const { ask, start, durationMs, steps, models, context } = readSession(transcript);
	return {
		...run,
		context: context.end,
		calls: steps.filter((s) => s.kind === "tool").length,
		session: { ask, start, durationMs, steps, models }
	};
}
