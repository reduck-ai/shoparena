<!--
	Every task with results as one table: a row per task, on its newest prompt, and a column per
	runner, its newest run on that prompt. A cell shows the run's grade and time, and the row's
	winner has the medal; a column head counts its wins. A click on a row opens it in place: each
	run's cost, best price, calls and reason, then the prompt and "Replay", the runs side by side.
	Given a `stage` (under `pnpm replay`), the rows are those of that stage and "Replay" stays in it.
-->
<script lang="ts">
	import { faMedal, faPlay } from "@fortawesome/free-solid-svg-icons";
	import { FontAwesomeIcon } from "@fortawesome/svelte-fontawesome";
	import { SvelteSet } from "svelte/reactivity";
	import { clock } from "./chat/Timeline.svelte";
	import {
		ARM_NAMES,
		day,
		found,
		latest,
		outcome,
		usd,
		verdictLabel,
		type Stage,
		type TaskTrials,
		type Trial
	} from "./run.ts";

	let { tasks, stage }: { tasks: TaskTrials[]; stage?: Stage } = $props();

	const rows = $derived(
		tasks.map((task) => {
			const trial = latest(task);
			return { task, trial, winner: outcome(trial.runs).winner };
		})
	);
	/** The runners in a fixed order, those with a run on the page only. */
	const arms = $derived(
		Object.keys(ARM_NAMES).filter((arm) => rows.some((r) => r.trial.runs.some((run) => run.arm === arm)))
	);
	const open = new SvelteSet<string>();
	const toggle = (id: string) => (open.has(id) ? open.delete(id) : open.add(id));

	const replay = (trial: Trial) =>
		`?${trial.runs.map((r) => `run=${encodeURIComponent(r.id)}`).join("&")}${stage ? `&stage=${stage}` : ""}&t=end`;
</script>

<main>
	<header>
		<div class="top">
			<a class="by" href="https://reduck.ai">by <img src="./reduck.png" alt="Reduck" /></a>
			<a class="github" href="https://github.com/reduck-ai/shopping-arena">
				<!-- GitHub's mark (primer/octicons, mark-github-16). -->
				<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
					<path
						d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
					/>
				</svg>
				GitHub
			</a>
		</div>
		<h1>Shopping Arena</h1>
		<p class="tagline">AI shopping agents, compared on real stores.</p>
		<p>
			The same shopping prompt goes to several agents on real store sites. Each answer is graded on its products: real, in stock,
			as asked, at the price it said. The lowest price wins.
		</p>
	</header>

	{#if rows.length}
		<!-- Wider than a phone with several runners: the table scrolls in its own box, not the page. -->
		<div class="scroll">
			<div role="table" aria-label="Results" style:--arms={arms.length}>
				<div class="row head" role="row">
					<span role="columnheader">Task</span>
					{#each arms as arm (arm)}
						{@const wins = rows.filter((r) => r.winner?.arm === arm).length}
						<span role="columnheader" class="arm" style:--arm="var(--{arm})">
							{ARM_NAMES[arm]}
							<small>{wins} {wins === 1 ? "win" : "wins"}</small>
						</span>
					{/each}
				</div>
				{#each rows as { task, trial, winner } (task.id)}
					{@const expanded = open.has(task.id)}
					<div class="row" class:expanded role="row">
						<button class="task" role="rowheader" aria-expanded={expanded} onclick={() => toggle(task.id)}>
							<span class="caret">{expanded ? "▾" : "▸"}</span>{task.name}
						</button>
						{#each arms as arm (arm)}
							{@const run = trial.runs.find((r) => r.arm === arm)}
							<div class="cell" role="cell" style:--arm="var(--{arm})">
								{#if run}
									<span class="grade" class:pass={run.verdict?.pass} class:fail={run.verdict?.pass === false}>
										{#if run === winner}<FontAwesomeIcon icon={faMedal} />{/if}
										{verdictLabel(run)}
									</span>
									<span class="n">{clock(run.wallMs)}</span>
									{#if expanded}
										<span class="n">{[run.costUsd !== null && usd(run.costUsd), found(run)].filter(Boolean).join(" · ")}</span>
										{#if run.verdict?.detail}<p class="why">{run.verdict.detail}</p>{/if}
									{/if}
								{:else}
									<span class="none">–</span>
								{/if}
							</div>
						{/each}
					</div>
					{#if expanded}
						<div class="more" role="row">
							<p class="prompt">{trial.runs[0].prompt}</p>
							<span>{day(trial)}</span>
							<a class="open" href={replay(trial)}><FontAwesomeIcon icon={faPlay} /> Replay</a>
						</div>
					{/if}
				{/each}
			</div>
		</div>
	{:else}
		<p class="empty">No results yet.</p>
	{/if}
</main>

<style>
	main {
		max-width: 1040px;
		margin: 0 auto;
		padding: 32px 16px 64px;
	}
	header {
		margin-bottom: 32px;
	}
	.top {
		display: flex;
		justify-content: space-between;
		align-items: center;
		margin-bottom: 40px;
		font-size: 13px;
		color: var(--ink-3);
	}
	.top a {
		color: inherit;
		text-decoration: none;
	}
	.top a:hover {
		color: var(--ink);
	}
	/* A primary button, like "Replay": the one call to action up here. */
	.top .github {
		display: flex;
		align-items: center;
		gap: 6px;
		padding: 6px 14px;
		border-radius: 8px;
		background: var(--ink);
		color: #f9fafb;
		font-size: 14px;
	}
	.top .github:hover {
		background: #1f2937;
		color: #f9fafb;
	}
	/* The approved lockup, at the 20 px minimum height the logo rules set. */
	.by {
		display: flex;
		align-items: center;
		gap: 8px;
	}
	.by img {
		height: 20px;
	}
	h1 {
		margin: 0;
		font-size: 40px;
		line-height: 48px;
		font-weight: 600;
		letter-spacing: -0.025em;
	}
	.tagline {
		margin: 6px 0 12px;
		font-size: 20px;
		line-height: 28px;
		font-weight: 500;
	}
	header p:not(.tagline) {
		margin: 0;
		max-width: 620px;
		font-size: 16px;
		line-height: 24px;
		color: var(--ink-2);
	}
	.scroll {
		overflow-x: auto;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: white;
	}
	/* Each row is its own grid on the same tracks, so the columns line up. */
	.row,
	.more {
		display: grid;
		grid-template-columns: minmax(200px, 1.4fr) repeat(var(--arms), minmax(150px, 1fr));
		min-width: calc(200px + var(--arms) * 150px);
		border-top: 1px solid var(--line);
	}
	.head {
		border-top: 0;
		color: var(--ink-3);
		font-size: 12px;
	}
	.head > span {
		padding: 12px 16px;
	}
	/* A runner's name after its dot, in its colour, `--arm`. */
	.arm {
		display: flex;
		flex-wrap: wrap;
		align-items: center;
		gap: 0 8px;
		color: var(--ink);
		font-size: 14px;
		font-weight: 600;
	}
	.arm::before {
		content: "";
		width: 8px;
		height: 8px;
		border-radius: 50%;
		background: var(--arm);
	}
	.arm small {
		flex-basis: 100%;
		padding-left: 16px;
		color: var(--ink-3);
		font-size: 12px;
		font-weight: 400;
	}
	/* The whole row opens it: the button's box is stretched over the row. */
	.row {
		position: relative;
	}
	.task::after {
		content: "";
		position: absolute;
		inset: 0;
	}
	.task {
		display: flex;
		align-items: baseline;
		gap: 8px;
		padding: 12px 16px;
		border: 0;
		background: none;
		font: inherit;
		font-weight: 600;
		text-align: left;
		color: var(--ink);
		cursor: pointer;
	}
	.row:not(.head):hover {
		background: rgb(17 24 39 / 0.02);
	}
	.caret {
		color: var(--ink-3);
	}
	.cell {
		display: flex;
		flex-direction: column;
		gap: 2px;
		padding: 12px 16px;
		font-variant-numeric: tabular-nums;
	}
	.grade {
		display: flex;
		align-items: baseline;
		gap: 6px;
		color: var(--ink-3);
		font-weight: 500;
	}
	.grade.pass {
		color: var(--pass);
	}
	.grade.fail {
		color: var(--fail);
	}
	.grade :global(svg) {
		color: var(--arm);
	}
	.n,
	.none {
		color: var(--ink-3);
		font-size: 13px;
	}
	.why {
		margin: 6px 0 0;
		color: var(--ink-2);
		font-size: 13px;
		line-height: 18px;
	}
	/* The opened row's prompt, date and replay, under its cells. */
	.more {
		grid-template-columns: 1fr auto auto;
		align-items: center;
		gap: 16px;
		padding: 12px 16px;
		border-top-style: dashed;
		color: var(--ink-3);
		font-size: 13px;
	}
	.prompt {
		margin: 0;
		white-space: pre-wrap;
		color: var(--ink-2);
	}
	.open {
		display: flex;
		align-items: center;
		gap: 8px;
		padding: 6px 14px;
		border-radius: 8px;
		background: var(--ink);
		color: #f9fafb;
		font-size: 14px;
		font-weight: 500;
		text-decoration: none;
		:global(svg) {
			font-size: 11px;
		}
	}
	.open:hover {
		background: #1f2937;
	}
	.empty {
		color: var(--ink-3);
	}
</style>
