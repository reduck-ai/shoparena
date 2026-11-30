<!--
	Two tabs over the tasks' newest trials (`latest`): Leaderboard, a row per runner, ranked by its
	win rate; Per task, a row per task: its prompt cut to one line (whole on hover), its winner, and
	under each runner the metrics ticked in View. Every column is defined in `COLUMNS`, its meaning
	its heading's hover. A best price, hovered, shows why; returned products, each product.
-->
<script lang="ts">
	import { faArrowDownWideShort, faChevronDown, faChevronUp, faCircleInfo, faPlay, faTableColumns } from "@fortawesome/free-solid-svg-icons";
	import { FontAwesomeIcon } from "@fortawesome/svelte-fontawesome";
	import type { HTMLThAttributes } from "svelte/elements";
	import { clock } from "./chat/Timeline.svelte";
	import { ARM_NAMES, ARM_SITES, armLogo, best, latest, outcome, verdictLabel, type Run, type TaskTrials, type Trial } from "./run.ts";

	let { tasks }: { tasks: TaskTrials[] } = $props();

	const rows = $derived(
		tasks.map((task) => {
			const trial = latest(task);
			return { task, trial, result: outcome(trial.runs) };
		})
	);
	/** The first three places of the leaderboard, by rank. */
	const MEDALS = ["🥇", "🥈", "🥉"];
	/** The runners in a fixed order, those with a run on the page only. */
	const arms = $derived(
		Object.keys(ARM_NAMES).filter((arm) => rows.some((r) => r.trial.runs.some((run) => run.arm === arm)))
	);
	const share = (n: number) => `${Math.round(100 * n)}%`;
	/** A run's best price and the most expensive agent's: none without two prices. */
	const against = (run: Run, runs: Run[]) => {
		const price = best(run);
		const prices = runs.flatMap((r) => best(r) ?? []);
		return price === null || prices.length < 2 ? undefined : { price, max: Math.max(...prices) };
	};
	/** Every column of both tables, defined once: its heading, and what it means when that is not
	 *  obvious, the hover of the heading's ⓘ. A runner's metric has `n`, its number for a run among
	 *  its trial's `runs` (undefined: none). `text` shows a number, one decimal by default; `bold` is which way the best goes: among a row's runs that
	 *  passed on Per task, among the runners on Leaderboard. */
	const COLUMNS: Record<
		string,
		{
			label: string;
			hint?: string;
			n?: (run: Run, runs: Run[]) => number | undefined;
			text?: (n: number) => string;
			bold?: "least" | "most";
		}
	> = {
		prompt: { label: "Prompt" },
		winner: { label: "Winner", hint: "The cheapest agent that passed. On a tie, the fastest. Click it to replay." },
		agent: { label: "Agent" },
		passed: {
			label: "Passed",
			hint: "Runs where every product is real, in stock, as asked and at the price said.",
			text: share,
			bold: "most"
		},
		price: {
			label: "Best price",
			hint: "Its cheapest product that is in stock and fits the ask.",
			n: (run) => best(run) ?? undefined,
			text: (n) => n.toFixed(2),
			bold: "least"
		},
		savings: {
			label: "Savings %",
			hint: "How much cheaper than the most expensive agent, in percent.",
			n: (run, runs) => {
				const p = against(run, runs);
				return p && 1 - p.price / p.max;
			},
			text: share,
			bold: "most"
		},
		saved: {
			label: "Savings",
			hint: "How much cheaper than the most expensive agent, in the task's currency.",
			n: (run, runs) => {
				const p = against(run, runs);
				return p && p.max - p.price;
			},
			text: (n) => n.toFixed(2),
			bold: "most"
		},
		time: { label: "Time", hint: "From the question to the answer.", n: (run) => run.wallMs, text: clock, bold: "least" },
		seen: { label: "Searched products", hint: "Products it looked at.", n: (run) => run.verdict?.seen, bold: "most" },
		relevant: {
			label: "Relevant products",
			hint: "Products it looked at that fit the ask.",
			n: (run) => run.verdict?.relevant,
			bold: "most"
		},
		returned: {
			label: "Returned products",
			hint: "Products in its answer.",
			n: (run) => run.verdict?.products?.length,
			bold: "most"
		}	};
	const METRICS = Object.keys(COLUMNS).filter((key) => COLUMNS[key].n);
	/** The metrics a runner's mean says something of: prices of other products, in other
	 *  currencies, do not add up. */
	const MEANS = METRICS.filter((key) => key !== "price" && key !== "saved");
	const text = (key: string, n: number | undefined) =>
		n === undefined ? "–" : (COLUMNS[key].text ?? ((n) => String(Math.round(10 * n) / 10)))(n);
	/** Whether `n` is the best of the numbers under its column, its `bold` way: none is for no number. */
	const top = (key: string, n: number | undefined, ns: (number | undefined)[]) => {
		const known = ns.filter((m) => m !== undefined);
		if (n === undefined || !COLUMNS[key].bold) return false;
		return n === (COLUMNS[key].bold === "least" ? Math.min(...known) : Math.max(...known));
	};
	const mean = (ns: (number | undefined)[]) => {
		const known = ns.filter((n) => n !== undefined);
		return known.length ? known.reduce((s, n) => s + n, 0) / known.length : undefined;
	};

	/** Each runner over the trials it ran, by its number under each column; ranked as a trial's
	 *  winner is (`outcome`): passed first, then the savings. */
	const board = $derived(
		arms
			.map((arm) => {
				const runs = rows.flatMap((r) => r.trial.runs.filter((run) => run.arm === arm).map((run) => ({ run, runs: r.trial.runs })));
				const n: Record<string, number | undefined> = {
					passed: runs.filter((r) => r.run.verdict?.pass).length / runs.length,
					...Object.fromEntries(MEANS.map((key) => [key, mean(runs.map((r) => COLUMNS[key].n!(r.run, r.runs)))]))
				};
				return { arm, n };
			})
			.sort((a, b) => b.n.passed! - a.n.passed! || (b.n.savings ?? 0) - (a.n.savings ?? 0))
	);
	const TABS = { leaderboard: "Leaderboard", tasks: "Per task" };

	/** The tab, the metrics shown under every runner and the metric Per task is sorted by are the
	 *  address (`?tab=tasks&view=price,time&sort=-savings`, `-` for the most first), the best price
	 *  when absent. The browser keeps it for a visit without one. */
	const query = new URLSearchParams(location.search || (localStorage.getItem("query") ?? ""));
	let tab = $state(query.get("tab") === "tasks" ? "tasks" : "leaderboard");
	let view = $state(query.get("view")?.split(",").filter((key) => METRICS.includes(key)) ?? ["price"]);
	const asked = query.get("sort") ?? "";
	let sort = $state(METRICS.includes(asked.replace(/^-/, "")) ? asked : "");
	$effect(() => {
		const q = `?${new URLSearchParams({ tab, view: view.join(","), ...(sort && { sort }) })}`;
		history.replaceState(null, "", q);
		localStorage.setItem("query", q);
	});
	const by = $derived(sort.replace(/^-/, ""));
	const desc = $derived(sort.startsWith("-"));
	/** A metric's turn of the order, as geo's tables do it: its best first, the other way, then off. */
	const sortBy = (key: string) => {
		const first = COLUMNS[key].bold === "least" ? key : `-${key}`;
		sort = sort === first ? (desc ? key : `-${key}`) : by === key ? "" : first;
	};
	/** Per task's rows by `sort`, each by its bold number, the best among its runs that passed: one
	 *  number a row, however many runners. Those without one last. */
	const sorted = $derived.by(() => {
		const column = COLUMNS[by];
		if (!column) return rows;
		const n = ({ trial }: (typeof rows)[number]) => {
			const ns = trial.runs.filter((r) => r.verdict?.pass).flatMap((r) => column.n!(r, trial.runs) ?? []);
			return ns.length ? (column.bold === "least" ? Math.min(...ns) : Math.max(...ns)) : undefined;
		};
		return rows.toSorted((a, b) => {
			const [x, y] = [n(a), n(b)];
			return x === undefined ? Number(y !== undefined) : y === undefined ? -1 : desc ? y - x : x - y;
		});
	});
	/** A metric ticked or unticked, the others kept, in `COLUMNS`'s order. */
	const tick = (key: string) => (view = METRICS.filter((k) => (k === key) !== view.includes(k)));
	/** The menu open over the table, View's or Sort's. */
	let menu = $state<"View" | "Sort" | null>(null);

	/** The cell whose card is open: a best price shows why, returned products each product. A
	 *  preview while its cell is hovered, pinned once it is clicked, until a click elsewhere or
	 *  Escape. One card for the page, placed on the page by its cell (the table's scroll box would
	 *  clip one inside a cell): under it, or over it when the cell is low on the screen. */
	let card = $state<{ run: Run; key: string; x: number; y: number; low: boolean; pinned: boolean } | null>(null);
	const open = (run: Run, key: string, cell: Element, pinned: boolean) => {
		const r = cell.getBoundingClientRect();
		const low = r.bottom > innerHeight * 0.6;
		card = { run, key, x: r.right + scrollX, y: (low ? r.top - 4 : r.bottom + 4) + scrollY, low, pinned };
	};
	/** A heading's meaning over its ⓘ while hovered or focused, placed on the page as the card is. */
	let tip = $state<{ text: string; x: number; y: number } | null>(null);
	const hint = (text: string, icon: Element) => {
		const r = icon.getBoundingClientRect();
		tip = { text, x: r.left + r.width / 2 + scrollX, y: r.top - 6 + scrollY };
	};
	const page = (url: string) => {
		const u = new URL(url);
		return u.hostname.replace(/^www\./, "") + u.pathname;
	};
	/** A row's runs side by side, from their ends. */
	const replay = (trial: Trial) =>
		`?${trial.runs.map((r) => `run=${encodeURIComponent(r.id)}`).join("&")}&t=end`;
</script>

<!-- The direction of the order, on its metric only. -->
{#snippet arrow(key: string)}
	{#if by === key}{#key desc}<FontAwesomeIcon icon={desc ? faChevronDown : faChevronUp} />{/key}{/if}
{/snippet}

{#snippet th(key: string, attrs: HTMLThAttributes = {}, label = COLUMNS[key].label, sorts = false)}
	{@const text = COLUMNS[key].hint}
	<th {...attrs} aria-sort={sorts && by === key ? (desc ? "descending" : "ascending") : undefined}
		>{#if sorts}<button class="sort" onclick={() => sortBy(key)}
				>{label}{@render arrow(key)}</button
			>{:else}{label}{/if}{#if text}<button
				class="info"
				aria-label={text}
				onmouseenter={(e) => hint(text, e.currentTarget)}
				onfocus={(e) => hint(text, e.currentTarget)}
				onmouseleave={() => (tip = null)}
				onblur={() => (tip = null)}><FontAwesomeIcon icon={faCircleInfo} /></button
			>{/if}</th
	>
{/snippet}

<svelte:window
	onclick={(e) => {
		if (!(e.target as Element).closest(".card")) card = null;
		// The path, not `closest`: a click in a menu may redraw it, and its target with it.
			if (!e.composedPath().some((el) => (el as Element).classList?.contains("view"))) menu = null;
	}}
	onkeydown={(e) => e.key === "Escape" && (card = null)}
/>

<main>
	<header>
		<div class="top">
			<a class="by" href="https://reduck.ai">by <img src="./reduck.png" alt="Reduck" /></a>
			<a class="github" href="https://github.com/reduck-ai/shoparena">
				<!-- GitHub's mark (primer/octicons, mark-github-16). -->
				<svg viewBox="0 0 16 16" width="18" height="18" fill="currentColor" aria-hidden="true">
					<path
						d="M8 0c4.42 0 8 3.58 8 8a8.013 8.013 0 0 1-5.45 7.59c-.4.08-.55-.17-.55-.38 0-.27.01-1.13.01-2.2 0-.75-.25-1.23-.54-1.48 1.78-.2 3.65-.88 3.65-3.95 0-.88-.31-1.59-.82-2.15.08-.2.36-1.02-.08-2.12 0 0-.67-.22-2.2.82-.64-.18-1.32-.27-2-.27-.68 0-1.36.09-2 .27-1.53-1.03-2.2-.82-2.2-.82-.44 1.1-.16 1.92-.08 2.12-.51.56-.82 1.28-.82 2.15 0 3.06 1.86 3.75 3.64 3.95-.23.2-.44.55-.51 1.07-.46.21-1.61.55-2.33-.66-.15-.24-.6-.83-1.23-.82-.67.01-.27.38.01.53.34.19.73.9.82 1.13.16.45.68 1.31 2.69.94 0 .67.01 1.3.01 1.49 0 .21-.15.45-.55.38A7.995 7.995 0 0 1 0 8c0-4.42 3.58-8 8-8Z"
					/>
				</svg>
				GitHub
			</a>
		</div>
		<h1>ShopArena</h1>
		<p>
			Compare how agents are able to find the best prices in the shortest amount of time on real prompts.
		</p>
	</header>

	{#if rows.length}
		<nav>
			{#each Object.entries(TABS) as [key, label] (key)}
				<button class:on={tab === key} onclick={() => (tab = key)}>{label}</button>
			{/each}
			{#if tab === "tasks"}
				<span class="view">
					{#each [["View", faTableColumns], ["Sort", faArrowDownWideShort]] as const as [name, icon] (name)}
						<button
							class:on={menu === name}
							class:sorted={name === "Sort" && by}
							aria-label={name}
							title={name}
							aria-expanded={menu === name}
							onclick={() => (menu = menu === name ? null : name)}><FontAwesomeIcon {icon} /></button
						>
					{/each}
					{#if menu === "View"}
						<div class="menu">
							{#each METRICS as key (key)}
								<label
									><input type="checkbox" checked={view.includes(key)} onchange={() => tick(key)} />{COLUMNS[key].label}</label
								>
							{/each}
						</div>
					{:else if menu === "Sort"}
						<!-- Each metric shown, the order's with its direction. A click is its heading's. -->
						<div class="menu">
							{#each view as key (key)}
								<button class:on={by === key} onclick={() => sortBy(key)}
									>{COLUMNS[key].label}{@render arrow(key)}</button
								>
							{/each}
							{#if by}<button class="reset" onclick={() => (sort = "")}>↺ Reset</button>{/if}
						</div>
					{/if}
				</span>
			{/if}
		</nav>
		<!-- Wider than a phone with several runners: the table scrolls in its own box, not the page. -->
		<div class="scroll">
			{#if tab === "leaderboard"}
				<table>
					<thead>
						<tr>
							{@render th("agent", { style: "width: 160px" })}
							{@render th("passed", { class: "n" })}
							{#each MEANS as key (key)}{@render th(key, { class: "n" }, `Avg ${COLUMNS[key].label.toLowerCase()}`)}{/each}
						</tr>
					</thead>
					<tbody>
						{#each board as r, i (r.arm)}
							<tr>
								<td>
									<a class="arm" href={ARM_SITES[r.arm]?.url} target="_blank" rel="noreferrer" style:--logo={armLogo(r.arm)}
										>{ARM_NAMES[r.arm]}</a
									>{#if MEDALS[i]}<span class="medal" title="{i + 1}{["st", "nd", "rd"][i]} place">{MEDALS[i]}</span>{/if}
								</td>
								{#each ["passed", ...MEANS] as key (key)}
									<td class="n" class:strong={top(key, r.n[key], board.map((b) => b.n[key]))}>{text(key, r.n[key])}</td>
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			{:else}
				<!-- Every column but Prompt has its width: a column added widens the table, which then
				     scrolls in its box once Prompt is at its least. -->
				{@const n = arms.length * view.length}
				<table class="tasks" style:min-width="{320 + 140 + 128 * n}px">
					<colgroup>
						<col />
						<col style:width="140px" />
						{#each { length: n }, i (i)}<col style:width="128px" />{/each}
					</colgroup>
					<thead>
						<tr>
							{@render th("prompt", { rowspan: 2 })}
							{@render th("winner", { rowspan: 2 })}
							{#each view.length ? arms : [] as arm (arm)}
								<th class="group edge" colspan={view.length}
									><a class="arm" href={ARM_SITES[arm]?.url} target="_blank" rel="noreferrer" style:--logo={armLogo(arm)}>{ARM_NAMES[arm]}</a></th
								>
							{/each}
						</tr>
						<tr>
							{#each arms as arm (arm)}
								{#each view as key, i (key)}{@render th(key, { class: ["n", i === 0 && "edge"] }, undefined, true)}{/each}
							{/each}
						</tr>
					</thead>
					<tbody>
						{#each sorted as { task, trial, result } (task.id)}
							<tr>
								<td title={trial.runs[0].prompt}>{trial.runs[0].prompt}</td>
								<td class:muted={!result.winner} title={result.text}>
									<a class="replay" href={replay(trial)}
										><span>{result.winner ? ARM_NAMES[result.winner.arm] : result.text}</span><FontAwesomeIcon
											icon={faPlay}
										/></a
									>
								</td>
								{#each arms as arm (arm)}
									{@const run = trial.runs.find((r) => r.arm === arm)}
									{#each view as key, i (key)}
										{@const n = run && COLUMNS[key].n!(run, trial.runs)}
										{@const value = run && n === undefined && run.verdict?.pass === false ? "Failed" : text(key, n)}
										{@const passed = trial.runs.filter((r) => r.verdict?.pass)}
										<td class="n" class:edge={i === 0} class:fail={value === "Failed"} class:strong={run?.verdict?.pass && top(key, n, passed.map((r) => COLUMNS[key].n!(r, trial.runs)))}>
										{#if run && (key === "price" ? run.verdict?.detail : key === "returned" && run.verdict?.products?.length)}
											<button
												onmouseenter={(e) => !card?.pinned && open(run, key, e.currentTarget, false)}
												onmouseleave={() => !card?.pinned && (card = null)}
												onclick={(e) => {
													e.stopPropagation();
													if (card?.pinned && card.run === run && card.key === key) card = null;
													else open(run, key, e.currentTarget, true);
												}}>{value}</button
											>
										{:else}{value}{/if}
										</td>
									{/each}
								{/each}
							</tr>
						{/each}
					</tbody>
				</table>
			{/if}
		</div>
		{#if tip}<div class="tip" role="tooltip" style:left="{tip.x}px" style:top="{tip.y}px">{tip.text}</div>{/if}
		{#if card}
			{@const { run } = card}
			<aside class="card" class:low={card.low} class:pinned={card.pinned} style:left="{card.x}px" style:top="{card.y}px">
				{#if card.key === "price"}
					<p class="why">{run.verdict?.detail}</p>
				{:else}
					<header>
						<strong class="arm" style:--logo={armLogo(run.arm)}>{ARM_NAMES[run.arm]}</strong>
						<span>{verdictLabel(run)}</span>
					</header>
					{#each run.verdict?.products ?? [] as p (p.url)}
						<a class="product" class:off={!p.ok} href={p.url} target="_blank" rel="noreferrer">
							<span>{p.ok ? "✓" : "✗"}</span>
							<span class="url">{page(p.url)}</span>
							<span>{p.price?.toFixed(2) ?? "–"}</span>
						</a>
						{#if p.note}<p class="why">{p.note}</p>{/if}
					{/each}
				{/if}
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
	header p {
		margin: 12px 0 0;
		max-width: 620px;
		font-size: 18px;
		line-height: 28px;
		color: var(--ink);
	}
	nav,
	.view {
		display: flex;
		gap: 4px;
	}
	nav {
		margin-bottom: 12px;
	}
	/* What the cells show is theirs, so its control sits at the right, over them. */
	.view {
		position: relative;
		margin-left: auto;
	}
	/* A checkbox per metric. */
	.menu {
		position: absolute;
		top: calc(100% + 4px);
		right: 0;
		z-index: 4;
		display: grid;
		gap: 2px;
		min-width: 200px;
		padding: 8px 12px;
		border-radius: 10px;
		background: white;
		box-shadow: 0 0 0 1px var(--line), 0 8px 24px rgb(17 24 39 / 0.12);
		font-size: 13px;
	}
	.menu label {
		display: flex;
		gap: 8px;
		padding: 2px 0;
		color: var(--ink-2);
		cursor: pointer;
	}
	.menu input {
		margin: 0;
		accent-color: var(--brand);
	}
	.menu > button {
		display: flex;
		justify-content: space-between;
		align-items: center;
		padding: 4px 6px;
		color: var(--ink-3);
		&:hover {
			background: rgb(17 24 39 / 0.05);
		}
		&.on {
			color: var(--ink);
		}
		:global(svg) {
			font-size: 10px;
		}
		&.reset {
			margin-top: 4px;
			border-top: 1px solid var(--line);
			border-radius: 0;
			color: var(--brand);
		}
	}
	nav .sorted {
		color: var(--brand);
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
	/* A heading wraps rather than end in "…": its column's width is the cells'. */
	th {
		white-space: normal;
		vertical-align: top;
		color: var(--ink-3);
		font-size: 12px;
		font-weight: 500;
	}
	td {
		border-top: 1px solid var(--line);
	}
	/* The winner opens the replay: its ▶ at the cell's right edge, the same on every row, the name
	   cut before it; quiet until its row is hovered. */
	.replay {
		display: flex;
		align-items: center;
		gap: 8px;
		color: inherit;
		text-decoration: none;
		span {
			flex: 1;
			overflow: hidden;
			text-overflow: ellipsis;
		}
		:global(svg) {
			flex-shrink: 0;
			font-size: 10px;
			color: var(--ink-3);
		}
	}
	tr:hover .replay :global(svg) {
		color: var(--ink);
	}
	/* A runner's name over its columns, a line at the left of each runner's first. */
	.tasks th,
	.tasks td.n {
		text-align: center;
	}
	.tasks .group {
		padding-bottom: 0;
		color: var(--ink);
	}
	.tasks .edge {
		border-left: 1px solid var(--line);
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
	.fail {
		color: var(--fail);
	}
	/* A runner's name after its logo, `--logo`; a link to its site. */
	.arm::before {
		content: "";
		display: inline-block;
		width: 16px;
		height: 16px;
		margin-right: 8px;
		border-radius: 4px;
		background: var(--logo) center / contain no-repeat;
		vertical-align: -3px;
	}
	a.arm {
		color: inherit;
		text-decoration: none;
	}
	a.arm:hover {
		text-decoration: underline;
	}
	td:has(> a.arm) {
		font-weight: 600;
	}
	.medal {
		margin-left: 8px;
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
	/* A heading that sorts: its arrow while it does. */
	.sort {
		padding: 0;
		border: 0;
		background: none;
		font: inherit;
		color: inherit;
		cursor: pointer;
		&:hover {
			color: var(--ink);
		}
		:global(svg) {
			margin-left: 4px;
		}
	}
	/* A heading's ⓘ, quiet until it is pointed at. */
	.info {
		margin-left: 6px;
		padding: 0;
		border: 0;
		background: none;
		color: var(--ink-3);
		font-size: 11px;
		opacity: 0.7;
		cursor: help;
		&:hover,
		&:focus-visible {
			opacity: 1;
			color: var(--ink);
		}
	}
	/* Centred over its ⓘ, as claude.ai draws one: a raised surface, a ring and a soft shadow. */
	.tip {
		position: absolute;
		z-index: 5;
		width: max-content;
		max-width: 240px;
		padding: 6px 8px;
		border-radius: 6px;
		background: white;
		box-shadow: 0 0 0 1px var(--line), 0 2px 8px rgb(17 24 39 / 0.12);
		color: var(--ink);
		font-size: 13px;
		line-height: 18px;
		transform: translate(-50%, -100%);
		pointer-events: none;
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
	.card > .why:only-child {
		margin: 0;
	}
	.empty {
		color: var(--ink-3);
	}
</style>
