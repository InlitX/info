(function () {
	const host = document.getElementById("sig");
	if (!host) return;
	const base = host.querySelector("canvas.sigBase");
	const over = host.querySelector("canvas.sigOver");
	const img = host.querySelector("img");
	if (!base || !over || !img) return;

	const SAMPLE = 4;
	const PAD_COLS = 10;
	const PAD_ROWS = 7;
	const WRITE_MS = 1500;
	const STAR_FPS = 16;
	const STIR_R = 95;
	const GUST_R = 170;
	const SPRING = 0.035;
	const DAMP = 0.88;
	const MAX_D = 9;
	const LEVELS = 32;

	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
	const bctx = base.getContext("2d");
	const octx = over.getContext("2d");

	const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
	const mix = (a, b, t) => a + (b - a) * t;
	const smooth = (e0, e1, x) => {
		const t = clamp((x - e0) / (e1 - e0), 0, 1);
		return t * t * (3 - 2 * t);
	};
	const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
	const blend = (a, b, t) => a.map((v, i) => Math.round(mix(v, b[i], t)));
	const css = (c, a) => "rgba(" + c[0] + "," + c[1] + "," + c[2] + "," + a.toFixed(3) + ")";

	const NIGHT = hex("#0b1d3d");
	const DEEP = hex("#1c3f7a");
	const CLOUD = hex("#c9d8ee");
	const MOON = hex("#eef4ff");
	const GLYPH_LO = hex("#6d83ad");
	const GLYPH_HI = hex("#8ea3c8");
	const WIND = hex("#d6f0ff");
	const STARLIGHT = hex("#fff6d8");

	const INK_TILE = [];
	const INK_GLYPH = [];
	const SKY_TILE = [];
	for (let l = 0; l <= LEVELS; l++) {
		const lit = l / LEVELS;
		const tile = lit < 0.5 ? blend(DEEP, CLOUD, lit / 0.5) : blend(CLOUD, MOON, (lit - 0.5) / 0.5);
		INK_TILE.push(css(tile, 0.35 + lit * 0.65));
		INK_GLYPH.push(css(blend(GLYPH_LO, GLYPH_HI, lit), lit < 0.35 ? 0.9 : 0.85));
		SKY_TILE.push(css(NIGHT, lit * 0.55));
	}
	const WIND_GLYPH = css(WIND, 0.95);

	const glyphFor = (v) => (v < 0.3 ? "." : v < 0.5 ? ":" : v < 0.7 ? "+" : v < 0.86 ? "*" : "#");
	const windGlyph = (vx, vy) => {
		const t = ((((Math.atan2(vy, vx) * 180) / Math.PI) % 180) + 180) % 180;
		if (t < 22.5 || t >= 157.5) return "~";
		if (t < 67.5) return "\\";
		if (t < 112.5) return "|";
		return "/";
	};

	let G = null;
	let start = 0;
	let visible = false;
	let raf = 0;
	let lastStars = 0;
	let writing = false;
	let pointer = null;
	let travel = 0;
	let box = null;

	const hash = (i) => {
		let x = Math.imul(i ^ 0x9e3779b9, 0x85ebca6b);
		x ^= x >>> 13;
		x = Math.imul(x, 0xc2b2ae35);
		x ^= x >>> 16;
		return (x >>> 0) / 4294967296;
	};

	function blur(src, cols, rows, rad) {
		const n = cols * rows;
		const tmp = new Float32Array(n);
		const out = new Float32Array(n);
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				let s = 0;
				for (let k = -rad; k <= rad; k++) s += src[r * cols + clamp(c + k, 0, cols - 1)];
				tmp[r * cols + c] = s / (rad * 2 + 1);
			}
		}
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				let s = 0;
				for (let k = -rad; k <= rad; k++) s += tmp[clamp(r + k, 0, rows - 1) * cols + c];
				out[r * cols + c] = s / (rad * 2 + 1);
			}
		}
		return out;
	}

	function build() {
		const width = host.clientWidth;
		if (width < 10) return false;
		const dpr = Math.min(window.devicePixelRatio || 1, 2);
		const cw = clamp(width / 150, 3.2, 4.6);
		const ch = cw * 1.625;
		const cols = Math.floor(width / cw);
		const innerCols = cols - PAD_COLS * 2;
		const innerRows = Math.round((innerCols * cw * (img.naturalHeight / img.naturalWidth)) / ch);
		const rows = innerRows + PAD_ROWS * 2;
		const ox = (width - cols * cw) / 2;
		const height = Math.ceil(rows * ch);

		[base, over].forEach((cv) => {
			cv.style.width = width + "px";
			cv.style.height = height + "px";
			cv.width = Math.round(width * dpr);
			cv.height = Math.round(height * dpr);
		});

		const off = document.createElement("canvas");
		off.width = cols * SAMPLE;
		off.height = rows * SAMPLE;
		const sctx = off.getContext("2d", { willReadFrequently: true });
		sctx.drawImage(img, PAD_COLS * SAMPLE, PAD_ROWS * SAMPLE, innerCols * SAMPLE, innerRows * SAMPLE);
		const alpha = sctx.getImageData(0, 0, off.width, off.height).data;
		const n = cols * rows;
		const cov = new Float32Array(n);
		const top = new Float32Array(n);
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				let sum = 0, hi = 0;
				for (let y = 0; y < SAMPLE; y++) {
					const row = (r * SAMPLE + y) * off.width;
					for (let x = 0; x < SAMPLE; x++) {
						const a = alpha[(row + c * SAMPLE + x) * 4 + 3];
						sum += a;
						if (a > hi) hi = a;
					}
				}
				cov[r * cols + c] = sum / (SAMPLE * SAMPLE * 255);
				top[r * cols + c] = hi / 255;
			}
		}
		const raw = cov.slice();
		const soft = blur(cov, cols, rows, 1);
		for (let i = 0; i < n; i++) cov[i] = Math.max(cov[i], clamp(soft[i] * 1.6 - 0.05, 0, 1));

		/* thin brush tails come out as a faint single row of cells, like a crossed out line.
		   lift faint ink cells to the brightness of the stroke next to them, without adding new cells */
		const peakNear = new Float32Array(n);
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				let m = 0;
				for (let y = -1; y <= 1; y++) {
					const rr = r + y;
					if (rr < 0 || rr >= rows) continue;
					for (let x = -1; x <= 1; x++) {
						const cc = c + x;
						if (cc >= 0 && cc < cols) m = Math.max(m, raw[rr * cols + cc]);
					}
				}
				peakNear[r * cols + c] = m;
			}
		}
		for (let i = 0; i < n; i++) {
			if (raw[i] >= 0.12 && peakNear[i] > 0.3) cov[i] = Math.max(cov[i], Math.min(raw[i] * 2.2, peakNear[i] * 0.8));
			/* hairlines thinner than a cell land between two rows and each row gets half the ink,
			   so they showed as a dim underline. paint them like a brush tail instead:
			   bright where they leave the stroke, fading and ending a little early */
			if (raw[i] < 0.35 && top[i] > 0.2) {
				const c = i % cols, r = (i - c) / cols;
				const up = r > 0 ? raw[i - cols] : 0, dn = r < rows - 1 ? raw[i + cols] : 0;
				const lf = c > 0 ? raw[i - 1] : 0, rt = c < cols - 1 ? raw[i + 1] : 0;
				const ridge = (raw[i] >= up && raw[i] >= dn) || (raw[i] >= lf && raw[i] >= rt);
				let d = 99;
				for (let k = 1; k <= 8 && d === 99; k++) {
					for (const [dc, dr] of [[k, 0], [-k, 0], [0, k], [0, -k], [k, k], [-k, k], [k, -k], [-k, -k]]) {
						const cc = c + dc, rr = r + dr;
						if (cc >= 0 && cc < cols && rr >= 0 && rr < rows && raw[rr * cols + cc] >= 0.35) { d = k; break; }
					}
				}
				if ((ridge || d <= 2) && d <= 6) cov[i] = Math.max(cov[i], 0.8 - d * 0.085);
				else if (d > 6 && raw[i] < 0.2) cov[i] = Math.min(cov[i], 0.12);
			}
		}

		/* close small dim gaps inside a stroke: faint ink with painted cells on both sides */
		for (let r = 0; r < rows; r++) {
			for (let c = 1; c < cols - 1; c++) {
				const i = r * cols + c;
				if (cov[i] >= 0.5 || top[i] < 0.1) continue;
				let L = false, R = false;
				for (let k = 1; k <= 2 && !L; k++) if (c - k >= 0 && cov[i - k] >= 0.5) L = true;
				for (let k = 1; k <= 2 && !R; k++) if (c + k < cols && cov[i + k] >= 0.5) R = true;
				if (L && R) cov[i] = Math.max(cov[i], 0.55);
			}
		}

		const glow = blur(blur(cov, cols, rows, 5), cols, rows, 4);
		let peak = 0;
		for (let i = 0; i < n; i++) peak = Math.max(peak, glow[i]);

		const kind = new Uint8Array(n);
		const level = new Uint8Array(n);
		const glyph = new Array(n);
		const delay = new Float32Array(n);
		const stars = [];
		for (let r = 0; r < rows; r++) {
			for (let c = 0; c < cols; c++) {
				const i = r * cols + c;
				const ex = (c + 0.5) / cols - 0.5;
				const ey = (r + 0.5) / rows - 0.5;
				const oval = 1 - smooth(0.62, 1, Math.sqrt((ex * ex) / 0.25 + (ey * ey) / 0.25));
				const v = cov[i];
				const g = peak ? Math.sqrt(glow[i] / peak) * oval : 0;
				const h = hash(i);
				if (v >= 0.16) {
					kind[i] = 2;
					level[i] = Math.round(smooth(0.16, 0.9, v) * LEVELS);
					glyph[i] = glyphFor(v);
					delay[i] = (c / cols) * WRITE_MS + h * 140;
				} else if (g > 0.05) {
					kind[i] = 1;
					level[i] = Math.round(g * LEVELS);
					delay[i] = (c / cols) * WRITE_MS * 0.6 + 200;
				}
				if (v < 0.16 && g > 0.12 && h > 0.988) {
					stars.push({ x: ox + c * cw + cw / 2, y: r * ch + ch / 2, g, h, glyph: h > 0.996 ? "+" : "." });
				}
			}
		}

		G = {
			width, height, dpr, cw, ch, cols, rows, ox,
			kind, level, glyph, delay, stars,
			dx: new Float32Array(n),
			dy: new Float32Array(n),
			vx: new Float32Array(n),
			vy: new Float32Array(n),
		};
		box = null;
		return true;
	}

	function setupText(ctx) {
		ctx.setTransform(G.dpr, 0, 0, G.dpr, 0, 0);
		ctx.font = "600 " + (G.ch * 0.9).toFixed(2) + "px mono, ui-monospace, monospace";
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
	}

	function paintCells(c0, r0, c1, r1, t) {
		const { cw, ch, cols, rows, ox, dpr, kind, level, glyph, delay, dx, dy, vx, vy } = G;
		const gap = 0.6;
		const x0 = Math.floor((ox + c0 * cw) * dpr) / dpr;
		const y0 = Math.floor(r0 * ch * dpr) / dpr;
		const x1 = Math.ceil((ox + (c1 + 1) * cw) * dpr) / dpr;
		const y1 = Math.ceil((r1 + 1) * ch * dpr) / dpr;
		bctx.save();
		bctx.beginPath();
		bctx.rect(x0, y0, x1 - x0, y1 - y0);
		bctx.clip();
		bctx.clearRect(x0, y0, x1 - x0, y1 - y0);
		let pending = false;
		for (let r = Math.max(0, r0 - 1); r <= Math.min(rows - 1, r1 + 1); r++) {
			for (let c = Math.max(0, c0 - 1); c <= Math.min(cols - 1, c1 + 1); c++) {
				const i = r * cols + c;
				const sc = Math.round(c - dx[i]);
				const sr = Math.round(r - dy[i]);
				if (sc < 0 || sr < 0 || sc >= cols || sr >= rows) continue;
				const s = sr * cols + sc;
				const k = kind[s];
				if (!k) continue;
				const shown = clamp((t - delay[s]) / 420, 0, 1);
				if (shown < 1) pending = true;
				if (shown <= 0) continue;
				const x = ox + c * cw;
				const y = r * ch;
				bctx.globalAlpha = shown;
				if (k === 2) {
					bctx.fillStyle = INK_TILE[level[s]];
					bctx.fillRect(x + gap, y + gap, cw - gap, ch - gap);
					const speed = Math.abs(vx[i]) + Math.abs(vy[i]);
					if (speed > 0.12) {
						bctx.fillStyle = WIND_GLYPH;
						bctx.fillText(windGlyph(vx[i], vy[i]), x + cw / 2 + gap / 2, y + ch / 2 + gap);
					} else {
						bctx.fillStyle = INK_GLYPH[level[s]];
						bctx.fillText(glyph[s], x + cw / 2 + gap / 2, y + ch / 2 + gap);
					}
				} else {
					bctx.fillStyle = SKY_TILE[level[s]];
					bctx.fillRect(x + gap, y + gap, cw - gap, ch - gap);
				}
			}
		}
		bctx.globalAlpha = 1;
		bctx.restore();
		return pending;
	}

	function paintAll(t) {
		setupText(bctx);
		return paintCells(0, 0, G.cols - 1, G.rows - 1, t);
	}

	function grow(c0, r0, c1, r1) {
		c0 = clamp(c0, 0, G.cols - 1);
		c1 = clamp(c1, 0, G.cols - 1);
		r0 = clamp(r0, 0, G.rows - 1);
		r1 = clamp(r1, 0, G.rows - 1);
		box = box
			? { c0: Math.min(box.c0, c0), r0: Math.min(box.r0, r0), c1: Math.max(box.c1, c1), r1: Math.max(box.r1, r1) }
			: { c0, r0, c1, r1 };
	}

	function push(px, py, radius, force) {
		const { cw, ch, ox, cols, vx, vy } = G;
		const rc = Math.ceil(radius / cw);
		const rr = Math.ceil(radius / ch);
		const pc = Math.floor((px - ox) / cw);
		const pr = Math.floor(py / ch);
		for (let r = Math.max(0, pr - rr); r <= Math.min(G.rows - 1, pr + rr); r++) {
			for (let c = Math.max(0, pc - rc); c <= Math.min(cols - 1, pc + rc); c++) {
				const ddx = ox + (c + 0.5) * cw - px;
				const ddy = (r + 0.5) * ch - py;
				const d = Math.sqrt(ddx * ddx + ddy * ddy);
				if (d > radius) continue;
				const f = (1 - d / radius) ** 2;
				const [fx, fy] = force(ddx, ddy, d);
				const i = r * cols + c;
				vx[i] += fx * f;
				vy[i] += fy * f;
			}
		}
		grow(pc - rc, pr - rr, pc + rc, pr + rr);
	}

	function stepAir() {
		const { cols, dx, dy, vx, vy } = G;
		const { c0, r0, c1, r1 } = box;
		let moving = false;
		let nc0 = Infinity, nr0 = Infinity, nc1 = -1, nr1 = -1;
		for (let r = r0; r <= r1; r++) {
			for (let c = c0; c <= c1; c++) {
				const i = r * cols + c;
				vx[i] = (vx[i] - dx[i] * SPRING) * DAMP;
				vy[i] = (vy[i] - dy[i] * SPRING) * DAMP;
				dx[i] = clamp(dx[i] + vx[i], -MAX_D, MAX_D);
				dy[i] = clamp(dy[i] + vy[i], -MAX_D, MAX_D);
				if (Math.abs(dx[i]) + Math.abs(dy[i]) + Math.abs(vx[i]) + Math.abs(vy[i]) > 0.02) {
					moving = true;
					if (c < nc0) nc0 = c;
					if (c > nc1) nc1 = c;
					if (r < nr0) nr0 = r;
					if (r > nr1) nr1 = r;
				} else {
					dx[i] = dy[i] = vx[i] = vy[i] = 0;
				}
			}
		}
		return moving ? { c0: nc0, r0: nr0, c1: nc1, r1: nr1 } : null;
	}

	function paintStars(now) {
		const { width, height, stars } = G;
		setupText(octx);
		octx.clearRect(0, 0, width, height);
		const t = now - start;
		for (let k = 0; k < stars.length; k++) {
			const s = stars[k];
			const tw = 0.5 + 0.5 * Math.sin(now / (700 + s.h * 1400) + s.h * 60);
			const a = clamp((t - 600) / 800, 0, 1) * (0.2 + tw * 0.8) * clamp(s.g * 2.2, 0.35, 1);
			octx.fillStyle = css(STARLIGHT, a);
			octx.fillText(s.glyph, s.x, s.y);
		}
	}

	function frame(now) {
		raf = 0;
		if (!visible) return;
		const t = now - start;
		if (writing) {
			writing = paintAll(t);
		}
		if (box) {
			const old = box;
			const next = stepAir();
			setupText(bctx);
			const m = 2;
			paintCells(
				Math.max(0, old.c0 - m), Math.max(0, old.r0 - m),
				Math.min(G.cols - 1, old.c1 + m), Math.min(G.rows - 1, old.r1 + m),
				writing ? t : 1e9,
			);
			box = next;
			if (!box && !writing) paintAll(1e9);
		}
		if (now - lastStars >= 1000 / STAR_FPS) {
			lastStars = now;
			paintStars(now);
		}
		raf = requestAnimationFrame(frame);
	}

	function wake() {
		if (!raf && visible && !reduced.matches) raf = requestAnimationFrame(frame);
	}

	function write() {
		if (reduced.matches) {
			start = performance.now() - 1e6;
			paintAll(1e9);
			paintStars(performance.now());
			return;
		}
		start = performance.now();
		writing = true;
		wake();
	}

	const local = (e) => {
		const r = over.getBoundingClientRect();
		return { x: e.clientX - r.left, y: e.clientY - r.top };
	};

	function setup() {
		if (!build()) return;
		host.classList.add("ready");
		let written = false;

		new IntersectionObserver((entries) => {
			entries.forEach((entry) => {
				visible = entry.isIntersecting;
				if (visible && !written) {
					written = true;
					write();
				}
				if (visible) wake();
			});
		}, { threshold: 0.2 }).observe(host);

		host.addEventListener("pointermove", (e) => {
			if (e.pointerType === "touch" || reduced.matches || !G) return;
			const p = local(e);
			if (pointer) {
				const mx = clamp((p.x - pointer.x) / G.cw, -6, 6);
				const my = clamp((p.y - pointer.y) / G.ch, -6, 6);
				if (mx || my) push(p.x, p.y, STIR_R, () => [mx * 0.3, my * 0.3]);
				travel += Math.hypot(p.x - pointer.x, p.y - pointer.y);
				if (travel > 16 && window.sfx) {
					travel = 0;
					window.sfx.key(0.6 + Math.random() * 0.5);
				}
				wake();
			}
			pointer = p;
		}, { passive: true });
		host.addEventListener("pointerleave", () => {
			pointer = null;
		});

		host.addEventListener("pointerdown", (e) => {
			if (reduced.matches || !G) return;
			const p = local(e);
			push(p.x, p.y, GUST_R, (ddx, ddy, d) => {
				const u = 1 / Math.max(d, 1);
				return [ddx * u * 2.6, ddy * u * 1.8];
			});
			if (window.sfx) { window.sfx.unlock(); window.sfx.enter(); }
			wake();
		});

		let width = G.width;
		new ResizeObserver(() => {
			if (host.clientWidth === width) return;
			width = host.clientWidth;
			if (!build()) return;
			paintAll(written ? 1e9 : -1);
			paintStars(performance.now());
		}).observe(host);
	}

	const fontReady = document.fonts ? document.fonts.load("600 10px mono").catch(() => {}) : Promise.resolve();
	const imgReady = img.complete && img.naturalWidth
		? Promise.resolve()
		: new Promise((res) => img.addEventListener("load", res, { once: true }));
	Promise.all([imgReady, fontReady]).then(setup);
})();
