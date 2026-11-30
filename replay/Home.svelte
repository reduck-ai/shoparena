<!--
	Two tabs over the tasks' newest trials (`latest`): Leaderboard, a row per runner, ranked by how
	many trials it won; Per task, a row per task: its prompt cut to one line (whole on hover), its
	winner, and each runner's price or time. A runner's cell, hovered, shows its run's card: its
	grade, time, products and why.
-->
<script lang="ts">
	import { faMedal, faPlay } from "@fortawesome/free-solid-svg-icons";
	import { FontAwesomeIcon } from "@fortawesome/svelte-fontawesome";
	import { clock } from "./chat/Timeline.svelte";
	import { ARM_NAMES, best, latest, outcome, verdictLabel, type Run, type TaskTrials, type Trial } from "./run.ts";

	let { tasks }: { tasks: TaskTrials[] } = $props();

	const rows = $derived(
		tasks.map((task) => {
			const trial = latest(task);
			return { task, trial, result: outcome(trial.runs) };
		})
	);
	/** The runners in a fixed order, those with a run on the page only. */
	const arms = $derived(
		Object.keys(ARM_NAMES).filter((arm) => rows.some((r) => r.trial.runs.some((run) => run.arm === arm)))
	);
	/** Each runner over the trials it ran: wins first, then the win rate. */
	const board = $derived(
		arms
			.map((arm) => {
				const runs = rows.flatMap((r) => r.trial.runs.filter((run) => run.arm === arm));
				const wins = rows.filter((r) => r.result.winner?.arm === arm).length;
				return {
					arm,
					trials: runs.length,
					wins,
					passed: runs.filter((r) => r.verdict?.pass).length,
					time: runs.reduce((s, r) => s + r.wallMs, 0) / runs.length
				};
			})
			.sort((a, b) => b.wins - a.wins || b.wins / b.trials - a.wins / a.trials)
	);

	/** What a runner's cell on Per task shows, and what `hint` says of it under the table. `score`
	 *  is what the row's best is the lowest of, null for a run that has none: only a run that
	 *  passed is fastest. */
	const SHOWN: Record<
		string,
		{ label: string; hint: string; value: (run: Run) => string; score: (run: Run) => number | null }
	> = {
		price: {
			label: "Best price",
			hint: "The lowest price among the products that are in stock and fit the ask.",
			value: (run) => best(run)?.toFixed(2) ?? (run.verdict?.pass === false ? "failed" : "–"),
			score: best
		},
		time: {
			label: "Time",
			hint: "From the ask to the answer. In bold, the fastest run that passed.",
			value: (run) => clock(run.wallMs),
			score: (run) => (run.verdict?.pass ? run.wallMs : null)
		},
		products: {
			label: "Products",
			hint: "Seen → relevant → shown: the products the agent read, those that fit the ask, those its answer gives. In bold, the most relevant.",
			value: (run) =>
				run.verdict?.seen === undefined
					? "–"
					: `${run.verdict.seen} → ${run.verdict.relevant ?? "?"} → ${run.verdict.products?.length ?? "?"}`,
			score: (run) => (run.verdict?.relevant === undefined ? null : -run.verdict.relevant)
		},
		calls: {
			label: "Calls",
			hint: "Tool calls, and those that brought nothing new. In bold, the least wasted.",
			value: (run) => (run.verdict?.wasted === undefined ? "–" : `${run.calls ?? "?"} · ${run.verdict.wasted} wasted`),
			score: (run) => (run.verdict?.wasted === undefined || !run.calls ? null : run.verdict.wasted / run.calls)
		}
	};
	const TABS = { leaderboard: "Leaderboard", tasks: "Per task" };

	/** The tab and what cells show are the address (`?tab=tasks&show=time`), each its first choice
	 *  when absent. */
	const param = (key: string, choices: object) => {
		const v = new URLSearchParams(location.search).get(key);
		return v && v in choices ? v : Object.keys(choices)[0];
	};
	let tab = $state(param("tab", TABS));
	let show = $state(param("show", SHOWN));
	$effect(() => history.replaceState(null, "", `?${new URLSearchParams({ tab, show })}`));

	/** The run whose card is open: a preview while its cell is hovered, pinned once it is clicked,
	 *  until a click elsewhere or Escape. One card for the page, placed on the page by its cell
	 *  (the table's scroll box would clip one inside a cell): under it, or over it when the cell is
	 *  low on the screen. */
	let card = $state<{ run: Run; x: number; y: number; low: boolean; pinned: boolean } | null>(null);
	const open = (run: Run, cell: Element, pinned: boolean) => {
		const r = cell.getBoundingClientRect();
		const low = r.bottom > innerHeight * 0.6;
		card = { run, x: r.right + scrollX, y: (low ? r.top - 4 : r.bottom + 4) + scrollY, low, pinned };
	};
	const page = (url: string) => {
		const u = new URL(url);
		return u.hostname.replace(/^www\./, "") + u.pathname;
	};
	/** A row's runs side by side, from their ends. */
	const replay = (trial: Trial) =>
		`?${trial.runs.map((r) => `run=${encodeURIComponent(r.id)}`).join("&")}&t=end`;
	const percent = (n: number, of: number) => `${Math.round((100 * n) / of)}%`;
</script>

<svelte:window
	onclick={(e) => !(e.target as Element).closest(".card") && (card = null)}
	onkeydown={(e) => e.key === "Escape" && (card = null)}
/>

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
		<nav>
			{#each Object.entries(TABS) as [key, label] (key)}
				<button class:on={tab === key} onclick={() => (tab = key)}>{label}</button>
			{/each}
			{#if tab === "tasks"}
				<span role="group" aria-label="Show">
					<small>Show</small>
					{#each Object.entries(SHOWN) as [key, { label }] (key)}
						<button class:on={show === key} onclick={() => (show = key)}>{label}</button>
					{/each}
				</span>
			{/if}
		</nav>
		<!-- Wider than a phone with several runners: the table scrolls in its own box, not the page. -->
		<div class="scroll">
			{#if tab === "leaderboard"}
				<table>
					<thead>
						<tr><th>Agent</th><th class="n">Win rate</th><th class="n">Passed</th><th class="n">Avg time</th></tr>
					</thead>
					<tbody>
						{#each board as r, i (r.arm)}
							<tr>
								<td class="arm" style:--arm="var(--{r.arm})">
									{ARM_NAMES[r.arm]}{#if i === 0 && r.wins}<FontAwesomeIcon icon={faMedal} />{/if}
								</td>
								<td class="n strong">{percent(r.wins, r.trials)}</td>
								<td class="n">{r.passed} of {r.trials}</td>
								<td class="n">{clock(r.time)}</td>
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<table class="tasks">
					<thead>
						<tr>
							<th>Prompt</th>
							<th>Winner</th>
							{#each arms as arm (arm)}
								<th class="n arm" style:--arm="var(--{arm})">{ARM_NAMES[arm]}</th>
							{/each}
							<th class="play">Replay</th>
						</tr>
					</thead>
					<tbody>
						{#each rows as { task, trial, result } (task.id)}
							{@const scores = trial.runs.map(SHOWN[show].score).filter((n) => n !== null)}
							<tr>
								<td title={trial.runs[0].prompt}>{trial.runs[0].prompt}</td>
								<td class:muted={!result.winner} title={result.text}>
									{#if result.winner}
										<span class="arm" style:--arm="var(--{result.winner.arm})">{ARM_NAMES[result.winner.arm]}</span>
									{:else}{result.text}{/if}
								</td>
								{#each arms as arm (arm)}
									{@const run = trial.runs.find((r) => r.arm === arm)}
									<td class="n" class:strong={run && scores.length && SHOWN[show].score(run) === Math.min(...scores)}>
										{#if run}
											<button
												onmouseenter={(e) => !card?.pinned && open(run, e.currentTarget, false)}
												onmouseleave={() => !card?.pinned && (card = null)}
												onclick={(e) => {
													e.stopPropagation();
													if (card?.pinned && card.run === run) card = null;
													else open(run, e.currentTarget, true);
												}}>{SHOWN[show].value(run)}</button
											>
										{:else}–{/if}
									</td>
								{/each}
								<td class="play"><a href={replay(trial)} aria-label="Replay"><FontAwesomeIcon icon={faPlay} /></a></td>
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
		{#if tab === "tasks"}<p class="note">{SHOWN[show].hint} Hover a cell for its products and why.</p>{/if}
		{#if card}
			{@const { run } = card}
			<aside class="card" class:low={card.low} class:pinned={card.pinned} style:left="{card.x}px" style:top="{card.y}px">
				<header>
					<strong class="arm" style:--arm="var(--{run.arm})">{ARM_NAMES[run.arm]}</strong>
					<span>{verdictLabel(run)} · {clock(run.wallMs)}</span>
				</header>
				{#each run.verdict?.products ?? [] as p (p.url)}
					<a class="product" class:off={!p.ok} href={p.url} target="_blank" rel="noreferrer">
						<span>{p.ok ? "✓" : "✗"}</span>
						<span class="url">{page(p.url)}</span>
						<span>{p.price?.toFixed(2) ?? "–"}</span>
					</a>
					{#if p.note}<p class="why">{p.note}</p>{/if}
				{/each}
				{#if run.verdict?.detail}<p class="why">{run.verdict.detail}</p>{/if}
			</aside>
		{/if}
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
	nav,
	nav span {
		display: flex;
		gap: 4px;
	}
	nav {
		margin-bottom: 12px;
	}
	/* What the cells show is theirs, so its control sits at the right, over them. */
	nav span {
		margin-left: auto;
		align-items: center;
		color: var(--ink-3);
		font-size: 13px;
	}
	nav button {
		padding: 6px 12px;
		border: 0;
		border-radius: 8px;
		background: none;
		font: inherit;
		font-weight: 500;
		color: var(--ink-3);
		cursor: pointer;
	}
	nav button:hover {
		color: var(--ink);
	}
	nav .on {
		background: rgb(17 24 39 / 0.06);
		color: var(--ink);
	}
	.scroll {
		overflow-x: auto;
		border: 1px solid var(--line);
		border-radius: 12px;
		background: white;
	}
	/* One line a row: what does not fit ends in "…", and its hover says it whole. */
	table {
		width: 100%;
		min-width: 560px;
		table-layout: fixed;
		border-collapse: collapse;
	}
	th,
	td {
		padding: 10px 16px;
		text-align: left;
		white-space: nowrap;
		overflow: hidden;
		text-overflow: ellipsis;
	}
	th {
		color: var(--ink-3);
		font-size: 12px;
		font-weight: 500;
	}
	td {
		border-top: 1px solid var(--line);
	}
	/* Replay: a narrow last column, its link quiet until its row is hovered. */
	.tasks .play {
		width: 64px;
		padding: 0;
		text-align: center;
	}
	.play a {
		display: block;
		padding: 10px 0;
		color: var(--ink-3);
		font-size: 11px;
	}
	tr:hover .play a,
	.play a:hover {
		color: var(--ink);
	}
	.tasks th:first-child {
		width: 46%;
	}
	.n {
		text-align: right;
		font-variant-numeric: tabular-nums;
		color: var(--ink-2);
	}
	.strong {
		color: var(--ink);
		font-weight: 600;
	}
	.muted {
		color: var(--ink-3);
	}
	/* A runner's name after its dot, in its colour, `--arm`. */
	.arm::before {
		content: "";
		display: inline-block;
		width: 8px;
		height: 8px;
		margin-right: 8px;
		border-radius: 50%;
		background: var(--arm);
		vertical-align: 1px;
	}
	td.arm {
		font-weight: 600;
		:global(svg) {
			margin-left: 8px;
			color: var(--arm);
		}
	}
	tbody tr:hover {
		background: rgb(17 24 39 / 0.02);
	}
	/* A run's card: its grade and time, a line per product, then why. */
	/* The value opens its run's card: hovered, a preview; clicked, pinned. */
	td button {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
	}
	td button:hover {
		text-decoration: underline dotted;
	}
	/* Its right edge on the cell's, under it, or over it when `low`. A preview lets the pointer
	   through; a pinned card is read and clicked. */
	.card {
		position: absolute;
		z-index: 4;
		width: 360px;
		padding: 12px 14px;
		border-radius: 10px;
		background: white;
		box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgb(17 24 39 / 0.12);
		font-size: 13px;
		transform: translateX(-100%);
		pointer-events: none;
	}
	.card.low {
		transform: translate(-100%, -100%);
	}
	.card.pinned {
		pointer-events: auto;
	}
	.card header {
		display: flex;
		justify-content: space-between;
		margin-bottom: 8px;
		color: var(--ink-3);
	}
	.product {
		display: grid;
		grid-template-columns: 16px 1fr auto;
		gap: 6px;
		padding: 2px 4px;
		margin: 0 -4px;
		border-radius: 4px;
		color: var(--ink);
		text-decoration: none;
		font-variant-numeric: tabular-nums;
	}
	.product:hover {
		background: rgb(17 24 39 / 0.05);
	}
	.product.off {
		color: var(--fail);
	}
	.url {
		overflow: hidden;
		white-space: nowrap;
		text-overflow: ellipsis;
	}
	.why {
		margin: 2px 0 6px 22px;
		color: var(--ink-2);
		line-height: 18px;
	}
	.card > .why:last-child {
		margin: 8px 0 0;
	}
	.note {
		margin: 8px 0 0;
		color: var(--ink-3);
		font-size: 13px;
	}
	.empty {
		color: var(--ink-3);
	}
</style>
