/**
 * Grok (https://grok.com), xAI's agent, through the Reduck scripts of grok.com run on the paired
 * Chrome, where the account is signed in. `ask` sends the prompt in a new conversation, and
 * `get_chat_messages` reads it until Grok stops writing (an answer longer than `ask`'s run comes
 * back pending).
 *
 * The conversation is Grok's own: its answer is a text step, the pages it cites listed under it,
 * and each tool call it made (a web search, an opened page) is a tool step, with what Grok gave the
 * tool as its input and what the tool returned as its result. Grok records the time of its turn,
 * not of each step: every step spans the turn. Grok shows no token count and no cost.
 */
import type { Step } from "../replay/chat/chat.ts";
import type { Session } from "../session.ts";
import { reduck, type Runner } from "../task.ts";

type Message = {
	role: string;
	text: string;
	steps: { kind: string; tool?: string; args?: unknown; result?: unknown }[];
	citations: { url: string; title: string | null }[];
	model: string | null;
	startedAt: string | null;
	endedAt: string | null;
};

/** A conversation as a run, read from Grok alone: so a run whose question went through is
 *  recorded again from its conversation id. */
async function read(conversationId: string, signal: AbortSignal): Promise<Session> {
	let chat;
	for (;;) {
		chat = await reduck("reduck/grok.com/get_chat_messages", { conversationId });
		if (!chat.streaming) break;
		// A run past its time stops reading: the next run's Grok scripts would run beside it.
		signal.throwIfAborted();
		await new Promise((done) => setTimeout(done, 15_000));
	}
	const messages = chat.messages as Message[];
	const asked = messages.find((m) => m.role === "user");
	const reply = messages.filter((m) => m.role === "assistant").at(-1);
	if (!asked || !reply) throw new Error(`Grok conversation ${conversationId} has no answer`);
	const start = reply.startedAt ?? new Date().toISOString();
	const end = reply.endedAt ?? start;
	const answer = [reply.text, ...reply.citations.map((c) => `- [${c.title ?? c.url}](${c.url})`)].join("\n");
	const steps: Step[] = [
		...reply.steps
			.filter((s) => s.kind === "tool")
			.map(
				(s): Step => ({
					kind: "tool",
					at: start,
					end,
					tool: s.tool ?? "unknown",
					input: s.args,
					error: false,
					result: JSON.stringify(s.result),
					images: []
				})
			),
		{ kind: "text", at: end, text: answer }
	];
	return {
		id: conversationId,
		path: chat.url,
		title: null,
		ask: asked.text,
		answer,
		start,
		end,
		durationMs: Date.parse(end) - Date.parse(start),
		models: reply.model ? [reply.model] : [],
		turns: 0,
		steps,
		tokens: { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 },
		context: { start: 0, peak: 0, end: 0 },
		cost: null
	};
}

const grok: Runner = Object.assign(
	async (prompt: string, signal: AbortSignal) => {
		const asked = await reduck("reduck/grok.com/ask", { question: prompt });
		return read(asked.conversationId, signal);
	},
	{ read }
);

export default { grok };
