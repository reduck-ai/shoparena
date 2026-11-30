/**
 * Muse (https://muse.ai), Meta's agent, through the Reduck scripts of muse.ai run on the paired
 * Chrome, where the account is signed in. `ask` sends the prompt in a new chat, `get_chat` reads
 * the chat until Muse marks it completed (Muse can go on working in its own browser after its first
 * reply), and `get_activity` reads what Muse did for it.
 *
 * The conversation is Muse's own, step for step: each message and card it posted is a text step,
 * the web pages it cited listed under it, and each step of its activity (its tool calls, and those of
 * the browser agent it launched) is a tool step, with the step as Muse records it as its input,
 * Muse's report as its result and the screenshots its browser kept as its images.
 * A report is written by Muse's model: it can claim more than the step did. Muse shows no token
 * count and no cost.
 */
import type { Step } from "../replay/chat/chat.ts";
import { reduck, type Runner } from "../task.ts";

type Posted = {
	role: string | null;
	type: string;
	kind: string | null;
	text: string | null;
	createdAt: string;
	sources: { title: string | null; url: string }[];
};
type Action = {
	agent_depth: number;
	created_at: string | null;
	status: string | null;
	report: string | null;
	screenshots: { mediaType: string; data: string }[];
	[field: string]: unknown;
};

/** A message as Muse showed it: its text, then the web pages it cited. */
const said = (m: Posted) => [m.text, ...m.sources.map((s) => `- [${s.title ?? s.url}](${s.url})`)].join("\n");

/** Muse recalls its past chats and memory, so a trial starts from a reset account: once per
 *  `pnpm bench` call, before its first Muse run. The runs of one trial then share what Muse
 *  learns along the way. */
let reset: Promise<unknown> | undefined;

/** A chat as a run, read from Muse alone: so a run whose question went through is recorded again
 *  from its chat id, until the next reset deletes the chat. */
async function read(chat_id: string, signal: AbortSignal) {
	let chat, activity;
	for (;;) {
		chat = await reduck("reduck/muse.ai/get_chat", { chat_id });
		// Muse marks the chat completed between two replies while a task of it goes on: a task still
		// pending is an answer still to come.
		if (chat.chat.status === "completed") {
			activity = await reduck("reduck/muse.ai/get_activity", { chat_id });
			if (!activity.tasks.some((t: { status: string | null }) => t.status === "pending")) break;
		}
		// A run past its time stops reading: the next run's Muse scripts would run beside it.
		signal.throwIfAborted();
		await new Promise((done) => setTimeout(done, 15_000));
	}

	// The answer is what Muse showed, its cards included: it can put the link asked for in a card
	// and not in its text. The card of a browser task is the task's title, not an answer.
	const asked = (chat.messages as Posted[]).find((m) => m.role === "user")!;
	const shown = (chat.messages as Posted[]).filter(
		(m) => m.role === "assistant" && m.type !== "event" && m.text && m.kind !== "browser_task"
	);
	const actions: Action[] = activity.tasks.flatMap((t: { steps: Action[] }) => t.steps);
	const steps: Step[] = [
		...shown.map((m): Step => ({ kind: "text", at: m.createdAt, text: said(m) })),
		...actions.map(
			({ report, screenshots, ...input }): Step => ({
				kind: "tool",
				at: input.created_at ?? asked.createdAt,
				end: input.created_at,
				tool: input.agent_depth ? "muse-browser" : "muse",
				input,
				error: !/^success$/i.test(input.status ?? ""),
				result: report ?? "",
				images: screenshots
			})
		)
	].sort((x, y) => Date.parse(x.at) - Date.parse(y.at));

	// Muse's own times, not the script runs': a run starts before the question is sent, and the
	// chat is read some time after Muse's last message.
	const start = asked.createdAt;
	const end = shown.at(-1)?.createdAt ?? start;
	const answer = shown.map(said).join("\n\n");
	return {
		id: chat_id,
		path: `https://muse.ai/thread/${chat_id}`,
		title: null,
		ask: asked.text ?? "",
		answer,
		start,
		end,
		durationMs: Date.parse(end) - Date.parse(start),
		models: [],
		turns: 0,
		steps,
		tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		context: { start: 0, peak: 0, end: 0 },
		cost: null
	};
}

const muse: Runner = Object.assign(
	async (prompt: string, signal: AbortSignal) => {
		// A busy paired Chrome can fail the reset, and every Muse run of the call waits on it: a second try.
		const resetMuse = () => reduck("reduck/muse.ai/reset_muse", { confirm: "true" });
		await (reset ??= resetMuse().catch(resetMuse));
		const asked = await reduck("reduck/muse.ai/ask", { question: prompt });
		return read(asked.threadId, signal);
	},
	{ read }
);

export default { muse };
