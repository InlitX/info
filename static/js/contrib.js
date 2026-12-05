(function () {
	const host = document.getElementById("contrib");
	const info = document.getElementById("contribInfo");
	if (!host) return;
	const canvas = host.querySelector("canvas");
	const ctx = canvas.getContext("2d");
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

	const REVEAL_MS = 1400;
	const FADE_MS = 420;
	const STEP_MS = 85;
	const SNAKE_LEN = 6;
	const PAUSE_STEPS = 18;
	const NARROW = 560;
	const NARROW_WEEKS = 26;
	const GLYPHS = ["", ":", "+", "*", "#"];
	const BODY = ["@", "O", "o", "o", ".", "."];
	const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

	const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
	const mix = (a, b, t) => a + (b - a) * t;
	const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t)));
	const css = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a.toFixed(3) + ")";

	const NIGHT = hex("#0b1d3d");
	const DEEP = hex("#1c3f7a");
	const CLOUD = hex("#c9d8ee");
	const MOON = hex("#eef4ff");
	const DIM = hex("#6d6d78");
	const WIND = hex("#d6f0ff");
	const STARLIGHT = hex("#fff6d8");

	const TILES = [
		[DEEP, 0.22],
		[blend(DEEP, CLOUD, 0.12), 0.85],
		[blend(DEEP, CLOUD, 0.42), 0.95],
		[CLOUD, 1],
		[MOON, 1],
	];
	const INKS = [css(WIND, 0), css(WIND, 0.6), css(WIND, 0.9), css(NIGHT, 0.65), css(NIGHT, 0.75)];

	const tileFor = (level, lit) => {
		const [c, a] = TILES[level];
		if (lit <= 0.01) return css(c, a);
		return css(blend(c, WIND, lit * 0.6), clamp(a + lit * 0.5, 0, 1));
	};
	const inkFor = (level, lit) => (lit > 0.45 ? css(level >= 3 ? NIGHT : MOON, 0.95) : INKS[level]);

	const hash = (i) => {
		let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
		x ^= x >>> 13;
		x = Math.imul(x, 0xc2b2ae35);
		x ^= x >>> 16;
		return (x >>> 0) / 4294967296;
	};

	const fmtDate = new Intl.DateTimeFormat("en", { month: "short", day: "numeric", year: "numeric" });
	const plural = (n) => n.toLocaleString("en") + (n === 1 ? " contribution" : " contributions");

	let data = null;
	let weeks = [];
	let total = 0;
	let months = [];
	let cells = [];
	let byPos = new Map();
	let route = [];
	let L = null;
	let start = 0;
	let raf = 0;
	let hover = -1;
	let visible = false;
	let lastPaint = 0;

	function pick() {
		const n = host.clientWidth < NARROW ? NARROW_WEEKS : data.weeks.length;
		if (weeks.length === Math.min(n, data.weeks.length) && cells.length) return false;
		weeks = data.weeks.slice(-n);
		total = weeks.flat().reduce((s, d) => s + d[1], 0);
		return true;
	}

	function layout() {
		const width = host.clientWidth;
		if (width < 10) return false;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const size = width / weeks.length;
		const top = Math.round(clamp(size * 1.25, 14, 20));
		const height = Math.ceil(top + size * 7);
		canvas.style.width = width + "px";
		canvas.style.height = height + "px";
		canvas.width = Math.round(width * dpr);
		canvas.height = Math.round(height * dpr);
		L = { width, height, dpr, size, top, gap: Math.max(1.5, size * 0.18), radius: Math.max(1, size * 0.18) };
		return true;
	}

	function build() {
		cells = [];
		byPos = new Map();
		months = [];
		let lastMonth = -1;
		weeks.forEach((week, c) => {
			const m = Number(week[0][0].slice(5, 7)) - 1;
			if (m !== lastMonth) {
				if (c < weeks.length - 2 && (c > 0 || Number(week[0][0].slice(8, 10)) <= 7)) months.push([c, MONTHS[m]]);
				lastMonth = m;
			}
			week.forEach((d, r) => {
				const i = cells.length;
				byPos.set(c + "," + r, i);
				cells.push({
					c, r,
					date: d[0], count: d[1], level: clamp(d[2], 0, 4),
					delay: (c / weeks.length) * REVEAL_MS + hash(i) * 180,
					eatAt: Infinity, lit: 0, target: 0,
				});
			});
		});
		plan();
	}

	function plan() {
		const left = new Set(cells.map((cell, i) => (cell.level > 0 ? i : -1)).filter((i) => i >= 0));
		let c = -1;
		let r = 3;
		route = [];
		for (let k = SNAKE_LEN; k > 0; k--) route.push([-k - 1, r]);
		const walk = (tc, tr) => {
			while (c !== tc || r !== tr) {
				const dc = tc - c;
				const dr = tr - r;
				if (dc !== 0 && (Math.abs(dc) >= Math.abs(dr) || dr === 0)) c += Math.sign(dc);
				else r += Math.sign(dr);
				route.push([c, r]);
				const i = byPos.get(c + "," + r);
				if (i !== undefined && left.has(i)) {
					left.delete(i);
					cells[i].eatAt = route.length - 1;
				}
			}
		};
		while (left.size) {
			let best = -1;
			let bestD = Infinity;
			for (const i of left) {
				const d = Math.abs(cells[i].c - c) + Math.abs(cells[i].r - r) + cells[i].c * 0.001;
				if (d < bestD) {
					bestD = d;
					best = i;
				}
			}
			walk(cells[best].c, cells[best].r);
		}
		walk(weeks.length + SNAKE_LEN, r);
	}

	function tile(x, y, s) {
		const { gap, radius } = L;
		ctx.beginPath();
		if (ctx.roundRect) ctx.roundRect(x + gap / 2, y + gap / 2, s - gap, s - gap, radius);
		else ctx.rect(x + gap / 2, y + gap / 2, s - gap, s - gap);
		ctx.fill();
	}

	function paint(now) {
		const { width, height, dpr, size, top } = L;
		const t = now - start;
		const snakeT = t - REVEAL_MS - FADE_MS;
		const moving = !reduced.matches && snakeT >= 0;
		const step = moving ? Math.floor(snakeT / STEP_MS) : -1;
		const glyphs = size >= 9;

		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, width, height);
		ctx.textBaseline = "middle";

		ctx.font = "500 " + Math.round(clamp(size * 0.78, 10, 11.5)) + "px mono, ui-monospace, monospace";
		ctx.textAlign = "left";
		ctx.globalAlpha = clamp(t / FADE_MS, 0, 1);
		ctx.fillStyle = css(DIM, 1);
		for (const [c, label] of months) ctx.fillText(label, c * size + L.gap / 2, top / 2 - 1);

		ctx.font = "600 " + (size * 0.6).toFixed(2) + "px mono, ui-monospace, monospace";
		ctx.textAlign = "center";

		let busy = moving;
		for (let i = 0; i < cells.length; i++) {
			const cell = cells[i];
			const shown = clamp((t - cell.delay) / FADE_MS, 0, 1);
			if (shown < 1) busy = true;
			if (shown <= 0) continue;
			cell.lit += (cell.target - cell.lit) * 0.18;
			if (Math.abs(cell.target - cell.lit) > 0.01) busy = true;
			else cell.lit = cell.target;
			const level = step >= cell.eatAt ? 0 : cell.level;
			const x = cell.c * size;
			const y = top + cell.r * size;
			ctx.globalAlpha = shown;
			ctx.fillStyle = tileFor(level, cell.lit);
			tile(x, y, size);
			if (glyphs && level) {
				ctx.fillStyle = inkFor(level, cell.lit);
				ctx.fillText(GLYPHS[level], x + size / 2, y + size / 2 + size * 0.04);
			}
		}
		ctx.globalAlpha = 1;

		if (moving) {
			for (let k = SNAKE_LEN - 1; k >= 0; k--) {
				const p = route[step - k];
				if (!p) continue;
				const x = p[0] * size;
				const y = top + p[1] * size;
				const fade = 1 - k / SNAKE_LEN;
				ctx.fillStyle = css(k === 0 ? STARLIGHT : WIND, 0.35 + fade * 0.65);
				tile(x, y, size);
				if (glyphs) {
					ctx.fillStyle = css(NIGHT, 0.9);
					ctx.fillText(BODY[k], x + size / 2, y + size / 2 + size * 0.04);
				}
			}
			if (step > route.length + PAUSE_STEPS) start = now;
		}
		return busy;
	}

	function frame(now) {
		raf = 0;
		if (!visible) return;
		if (now - lastPaint < 30) {
			raf = requestAnimationFrame(frame);
			return;
		}
		lastPaint = now;
		if (paint(now)) raf = requestAnimationFrame(frame);
	}

	function wake() {
		if (!raf && visible) raf = requestAnimationFrame(frame);
	}

	function caption(h) {
		if (!info) return;
		info.textContent = h
			? plural(h.count) + " on " + fmtDate.format(new Date(h.date + "T12:00:00"))
			: plural(total) + (weeks.length < data.weeks.length ? " in the last 6 months" : " in the last year");
	}

	function setHover(i) {
		if (i === hover) return;
		hover = i;
		const h = cells[i];
		for (const cell of cells) {
			if (!h) {
				cell.target = 0;
				continue;
			}
			const d = Math.hypot(cell.c - h.c, cell.r - h.r);
			cell.target = d === 0 ? 1 : d < 2.5 ? 0.35 * (1 - d / 2.5) : 0;
		}
		caption(h);
		if (reduced.matches) {
			for (const cell of cells) cell.lit = cell.target;
			paint(performance.now());
		} else wake();
	}

	function setup(json) {
		data = json;
		pick();
		build();
		if (!layout()) return;
		caption(null);
		host.classList.add("ready");

		let started = false;
		new IntersectionObserver((entries) => {
			entries.forEach((entry) => {
				visible = entry.isIntersecting;
				if (visible && !started) {
					started = true;
					start = reduced.matches ? -1e9 : performance.now();
					if (reduced.matches) paint(performance.now());
				}
				if (visible) wake();
			});
		}, { threshold: 0.15 }).observe(host);

		host.addEventListener("pointermove", (e) => {
			const r = canvas.getBoundingClientRect();
			const c = Math.floor((e.clientX - r.left) / L.size);
			const row = Math.floor((e.clientY - r.top - L.top) / L.size);
			const i = byPos.get(c + "," + row);
			setHover(i === undefined ? -1 : i);
		}, { passive: true });
		host.addEventListener("pointerleave", () => setHover(-1));

		let width = L.width;
		new ResizeObserver(() => {
			if (host.clientWidth === width) return;
			width = host.clientWidth;
			if (pick()) {
				build();
				hover = -1;
				caption(null);
				if (started && !reduced.matches) start = performance.now();
			}
			if (!layout()) return;
			paint(started ? performance.now() : start - 1e9);
		}).observe(host);
	}

	const fontReady = document.fonts ? document.fonts.load("600 10px mono").catch(() => {}) : Promise.resolve();
	const dataReady = fetch(host.dataset.src, { cache: "no-cache" }).then((r) => r.json());
	Promise.all([dataReady, fontReady]).then(([json]) => setup(json)).catch(() => {});
})();
