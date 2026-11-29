<!--
	The route. `?run=<id>&run=<id>` compares those runs; without one, every task with its results.
	`&t=` opens the replay at a moment: `m:ss` as the timeline shows it, seconds, or `end`;
	`&speed=` is the rate it opens at and `&play` starts it there. The address is the whole state,
	so a view is a link, and a page that embeds the replay needs no script of its own to drive it.
-->
<script lang="ts">
	import Compare from "./Compare.svelte";
	import Home from "./Home.svelte";
	import type { RunWithSession, TaskTrials } from "./run.ts";

	/** Where the replay opens, how fast, and whether it is already running; from then on the
	 *  timeline owns all three. */
	const opened = new URLSearchParams(location.search);
	const ids = opened.getAll("run");
	const start = opened.get("t") ?? "0";
	let t = $state(
		start === "end"
			? Infinity
			: start.split(":").reduce((s, part) => s * 60 + Number(part), 0) * 1000 || 0
	);
	const speed = Number(opened.get("speed")) || undefined;
	const autoplay = opened.has("play");

	async function get(path: string) {
		const r = await fetch(`data/${path}.json`);
		if (!r.ok) throw new Error(await r.text());
		return r.json();
	}

	const tasks: Promise<TaskTrials[]> = get("tasks");
	const runs: Promise<RunWithSession[]> = Promise.all(ids.map(get));
</script>

{#if ids.length}
	{#await Promise.all([tasks, runs]) then [tasks, runs]}
		<Compare
			{runs}
			bind:t
			{speed}
			{autoplay}
			task={tasks.find((task) => task.id === runs[0].task)}
		/>
	{:catch error}
		<p>{error.message}</p>
	{/await}
{:else}
	{#await tasks then tasks}
		<Home {tasks} />
	{:catch error}
		<p>{error.message}</p>
	{/await}
{/if}

<style>
	/* Reduck's palette (app/src/lib/styles/colorPalette.css), on a warm light page. Text is
	   grey-900, never pure black; the brand orange is the one accent. Where the two tools are
	   told apart, Reduck takes the orange and Chrome the ink. The brand orange itself is too
	   light to read on white (2.9:1), so marks take orange-600 (3.6:1, over the 3:1 a graphic
	   needs) and text orange-700 (5.2:1, over the 4.5:1 text needs). */
	:global(:root) {
		--ink: #111827;
		--ink-2: #4b5563;
		--ink-3: #6b7280;
		--line: rgb(17 24 39 / 0.1);
		--surface: #fcfcfb;
		--brand: #f37321;
		--pass: #16a34a;
		--fail: #dc2626;
		--brand-text: #c2410c;
		--reduck: #ea580c;
		--chrome: var(--ink);
		--shopduck: #ea580c;
		--muse: var(--ink);
	}
	:global(body) {
		margin: 0;
		background: var(--surface);
		color: var(--ink);
		font: 14px/20px Inter, system-ui, sans-serif;
		font-optical-sizing: auto;
	}
	p {
		padding: 24px 32px;
	}
</style>
