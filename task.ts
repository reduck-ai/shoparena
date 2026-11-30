/**
 * What a benchmark task is: a prompt, and what runs it: a runner. A run is judged by a reviewer
 * reading its session (`set_verdict` in mcp.ts), never by code.
 *
 * Task files live in `tasks/`, each a JSON list of tasks.
 */
import { execFile } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { promisify } from "node:util";
import type { Session } from "./session.ts";

/** What a task runs on: given the prompt, it returns the conversation, and throws when the run
 *  did not come to an end. How it reaches its agent (a CLI, an HTTP API, a Reduck script) is its
 *  own. A file of `runners/` default-exports its runners by name, and the name is the run's arm.
 *  `read` returns a conversation the agent already holds, by its own id: a run that went through
 *  but whose recording failed is recorded again from it (`pnpm bench --read`). */
export type Runner = ((prompt: string, signal: AbortSignal) => Promise<Session>) & {
	read?: (id: string, signal: AbortSignal) => Promise<Session>;
};
/** Whether a run succeeded, and why. `products` are those its answer gives, each read live from
 *  its store: `ok` when it exists, is in stock, fits the ask and costs what the answer said, so
 *  the run passes only when it gives some and every one is ok. `wasted` counts the calls that
 *  brought nothing new: a fast run that looked at little loses on price, a slow one on waste.
 *  `seen` counts the products the agent read, and `relevant` those of them that fit the ask: how
 *  widely it looked, beside how well it chose (`products`). */
export type Verdict = {
	pass: boolean;
	detail: string;
	products?: { url: string; price: number | null; ok: boolean; note?: string }[];
	wasted?: number;
	seen?: number;
	relevant?: number;
};
export type Task = {
	id: string;
	/** A short title for the people reading the results; `prompt`, what the agent gets, says
	 *  the rest. */
	name: string;
	prompt: string;
	/** Shown first on the page, whatever its trials' dates. */
	pinned?: boolean;
};

/** Every task in `tasks/`. Read from disk on each call, so a long-lived process (the
 *  `pnpm serve` server) serves what is there. */
export function tasks(): Task[] {
	const dir = join(import.meta.dirname, "tasks");
	return readdirSync(dir, { recursive: true, encoding: "utf8" })
		.filter((f) => f.endsWith(".json"))
		.flatMap((f) => JSON.parse(readFileSync(join(dir, f), "utf8")) as Task[]);
}

/** Run a saved Reduck script on the paired browser, through the Reduck CLI, and return its
 *  result. The CLI and the arms drive the same Chrome profile, so what a script sees here is
 *  what an arm will see. */
export async function reduck(script: string, args: Record<string, string> = {}): Promise<any> {
	const kv = Object.entries(args).map(([k, v]) => `${k}=${v}`);
	const { stdout } = await promisify(execFile)(
		"npx",
		["-y", "@reduck-ai/cli@latest", "run", "--script", script, ...kv],
		{ maxBuffer: 16 * 1024 * 1024 }
	);
	return JSON.parse(stdout);
}
