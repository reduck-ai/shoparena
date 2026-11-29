/**
 * The replay app in `replay/`, with its data read from `runs/` through data.ts: `pnpm serve`
 * answers each request under `/data/` live, and `pnpm build` writes the same files into the site.
 */
import { svelte } from "@sveltejs/vite-plugin-svelte";
import type { ServerResponse } from "node:http";
import { defineConfig, type Plugin } from "vite";
import { index, list, load } from "./data.ts";
import { tasks } from "./task.ts";

function send(res: ServerResponse, status: number, body: unknown) {
	res.statusCode = status;
	res.setHeader("content-type", "application/json");
	res.end(JSON.stringify(body));
}

const data: Plugin = {
	name: "data",
	configureServer(server) {
		server.middlewares.use("/data", (req, res) => {
			const path = decodeURIComponent(new URL(req.url ?? "/", "http://localhost").pathname.slice(1));
			if (path === "tasks.json") return send(res, 200, index(list(), tasks()));
			const id = path.replace(/\.json$/, "");
			const run = load(id);
			if (run) return send(res, 200, run);
			send(res, 404, `no run ${id}`);
		});
	},
	generateBundle() {
		const runs = list();
		const emit = (path: string, value: unknown) =>
			this.emitFile({ type: "asset", fileName: `data/${path}.json`, source: JSON.stringify(value) });
		emit("tasks", index(runs, tasks()));
		for (const { id } of runs) emit(id, load(id));
	}
};

// A relative base: the site is served from a subpath (GitHub Pages, /shopping-arena/).
export default defineConfig({
	root: "replay",
	base: "./",
	plugins: [svelte(), data],
	build: { outDir: "../dist", emptyOutDir: true }
});
