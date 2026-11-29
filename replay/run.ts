/** What the page reads, and all that is published of a run (see data.ts). */
import type { Task, Verdict } from "../task.ts";
import type { Chat } from "./chat/chat.ts";

export type Run = {
	id: string;
	task: string;
	arm: string;
	/** What runs are compared on: the task's prompt when it ran. */
	prompt: string;
	verdict: Verdict | null;
	outcome: string;
	wallMs: number;
	/** Null for an agent that shows no cost. */
	costUsd: number | null;
	/** Tokens in the model's context at its last call: what the task cost it to hold. */
	context: number;
	/** Tool calls the agent made; absent from runs published before it was recorded. */
	calls?: number;
	answer: string;
};

export type RunWithSession = Run & { session: Chat & { models: string[] } };

/** Where a run is on its way to the site: its transcript as recorded, its scrubbed draft under
 *  review, or the approved file the site shows. The same shape at every stage (data.ts). */
export type Stage = "raw" | "draft" | "published";

/** The newest run of each arm on one prompt of a task: what the page compares. Its id is the
 *  folder of its newest run. */
export type Trial = { id: string; runs: Run[] };

/** A task and its trials, newest first: `data/tasks.json` is a list of these. */
export type TaskTrials = Pick<Task, "id" | "name" | "prompt"> & { trials: Trial[] };

export const ARM_NAMES: Record<string, string> = {
	reduck: "Claude with Reduck MCP",
	chrome: "Claude with Chrome MCP",
	shopduck: "ShopDuck",
	muse: "Muse"
};

export const usd = (cost: number | null) => (cost === null ? "–" : `$${cost.toFixed(2)}`);

export const kTokens = (n: number) => `${Math.round(n / 1000)}k`;

/** A verdict as shown: how many of its products are ok when it has some, else passed or failed. */
export function verdictLabel(run: Run): string {
	const v = run.verdict;
	if (!v) return "Not graded";
	const mark = v.pass ? "✓" : "✗";
	return v.products?.length
		? `${mark} ${v.products.filter((p) => p.ok).length}/${v.products.length} ok`
		: `${mark} ${v.pass ? "Passed" : "Failed"}`;
}

/** When a trial's newest run started: its id is the ISO time of that `pnpm bench` call, with
 *  `-` for `:` and `.`. */
export const day = (trial: Trial) =>
	new Date(trial.id.replace(/T(\d\d)-(\d\d)-(\d\d)-(\d+)Z$/, "T$1:$2:$3.$4Z")).toLocaleString("en-GB", {
		day: "numeric",
		month: "short",
		hour: "2-digit",
		minute: "2-digit"
	});

type Line = { n: string; word: string };

/** One metric against another's, a run's or a tool's mean, as a ratio worded for whichever
 *  way it goes. A ratio that would read 1.0× is a tie, said as such; with a zero there is no
 *  ratio to show, only the way it goes. */
function ratio(mine: number, theirs: number, better: string, worse: string, same: string): Line {
	if (!(mine > 0 && theirs > 0))
		return { n: "", word: mine === theirs ? same : mine < theirs ? better : worse };
	const n = (Math.max(mine, theirs) / Math.min(mine, theirs)).toFixed(1);
	if (n === "1.0") return { n: "", word: same };
	return { n: `${n}×`, word: mine < theirs ? better : worse };
}

/** The lowest live price among a run's ok products: the best it found. */
export function best(run: Run): number | null {
	const prices = (run.verdict?.products ?? []).flatMap((p) => (p.ok && p.price !== null ? [p.price] : []));
	return prices.length ? Math.min(...prices) : null;
}

/** What a verdict found, in one line: the best price, the calls wasted. */
export function found(run: Run): string {
	const v = run.verdict;
	const price = best(run);
	return [
		price !== null && `best ${price}`,
		v?.wasted !== undefined && `${run.calls ?? "?"} calls, ${v.wasted} wasted`
	]
		.filter(Boolean)
		.join(" · ");
}

/** Who won a trial, and why, over any number of runs: passed first, then the lower best price
 *  (the others stopped looking too early), then the faster. The winner is set against the
 *  runner-up, each metric worded for whichever way it goes. No winner while a run is ungraded,
 *  or when none passed. */
export function outcome(runs: Run[]): { winner: Run | null; lines: Line[]; text: string } {
	if (runs.length < 2) return { winner: null, lines: [], text: `Only ${ARM_NAMES[runs[0].arm]} ran` };
	if (runs.some((r) => !r.verdict)) return { winner: null, lines: [], text: "Not graded yet" };
	const [winner, other] = runs.toSorted(
		(a, b) =>
			Number(b.verdict!.pass) - Number(a.verdict!.pass) ||
			(best(a) ?? Infinity) - (best(b) ?? Infinity) ||
			a.wallMs - b.wallMs
	);
	if (!winner.verdict!.pass) return { winner: null, lines: [], text: "None passed" };
	const lines: Line[] = [];
	if (!other.verdict!.pass) lines.push({ n: "", word: "the only one to pass" });
	else {
		const [mine, theirs] = [best(winner), best(other)];
		// A percentage, not a ratio: prices a few percent apart would all read 1.0×.
		if (mine !== null && theirs !== null && mine < theirs)
			lines.push({ n: `${Math.max(1, Math.round(100 - (100 * mine) / theirs))}%`, word: "lower price" });
		lines.push(ratio(winner.wallMs, other.wallMs, "faster", "slower", "about as fast"));
		// A metric an agent does not show is no comparison.
		if (winner.costUsd !== null && other.costUsd !== null)
			lines.push(ratio(winner.costUsd, other.costUsd, "cheaper", "costlier", "about the same cost"));
		if (winner.context && other.context)
			lines.push(ratio(winner.context, other.context, "smaller context", "larger context", "about the same context"));
	}
	const said = lines.map((l) => (l.n ? `${l.n} ${l.word}` : l.word)).join(" · ");
	return { winner, lines, text: `${ARM_NAMES[winner.arm]} won · ${said}` };
}

/** The trial a task is shown by: its newest with several runners, else its newest. */
export const latest = (task: TaskTrials): Trial =>
	task.trials.find((t) => t.runs.length > 1) ?? task.trials[0];


/** A model id as people say it: `claude-opus-5-5` is "Opus 5.5". An id of another shape is
 *  shown as it is. */
export function modelName(id: string): string {
	const m = id.match(/^claude-([a-z]+)-(\d+)(?:-(\d{1,2}))?(?!\d)/);
	if (!m) return id;
	const [, family, major, minor] = m;
	return `${family[0].toUpperCase()}${family.slice(1)} ${major}${minor ? `.${minor}` : ""}`;
}
