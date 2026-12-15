import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";

const USER = process.argv[2] ?? "InlitX";
const REPOS = {
	obsidian: "Obsidian-Dashboard-Gallery",
	streak: "streak",
	gymmane: "GymMane",
};

const headers = { "User-Agent": "gen-stats", Accept: "application/vnd.github+json" };
if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;

async function api(url) {
	const res = await fetch(`https://api.github.com${url}`, { headers });
	if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
	return res.json();
}

async function all(url) {
	const out = [];
	for (let page = 1; ; page++) {
		const batch = await api(`${url}${url.includes("?") ? "&" : "?"}per_page=100&page=${page}`);
		out.push(...batch);
		if (batch.length < 100) return out;
	}
}

const fmt = (n) => {
	if (n < 1000) return String(n);
	if (n < 100000) return `${Math.floor(n / 100) / 10}k`.replace(".0k", "k");
	return `${Math.floor(n / 1000)}k`;
};

const repos = (await all(`/users/${USER}/repos?type=owner`)).filter((r) => !r.fork);
const downloads = {};
for (const repo of repos) {
	const releases = await all(`/repos/${USER}/${repo.name}/releases`);
	downloads[repo.name] = releases.reduce(
		(sum, rel) => sum + rel.assets.reduce((s, a) => s + a.download_count, 0),
		0,
	);
}
const stars = Object.fromEntries(repos.map((r) => [r.name, r.stargazers_count]));

const values = {
	stars: Object.values(stars).reduce((a, b) => a + b, 0),
	downloads: Object.values(downloads).reduce((a, b) => a + b, 0),
};
for (const [key, name] of Object.entries(REPOS)) {
	values[`stars-${key}`] = stars[name] ?? 0;
	values[`downloads-${key}`] = downloads[name] ?? 0;
}

const file = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "index.html");
let html = fs.readFileSync(file, "utf8");
for (const [key, n] of Object.entries(values)) {
	html = html.replace(new RegExp(`(data-stat="${key}">)[^<]*(<)`, "g"), `$1${fmt(n)}$2`);
}
fs.writeFileSync(file, html);

for (const [key, n] of Object.entries(values)) console.log(`${key.padEnd(20)} ${String(n).padStart(7)}  ${fmt(n)}`);
