/* ascii snow, ported from the festive snow in GymMane (lib/widgets/snow.dart):
   flakes in three depths, a slow wind, snow that settles on top of things
   and that you can sweep off with the cursor. */
(function () {
	const cv = document.getElementById("snow");
	const btn = document.getElementById("snowBtn");
	if (!cv) return;
	if (!window.INLITX_FESTIVE) { cv.remove(); return; }

	const sfx = window.sfx || { whoosh() {}, bells() {}, toggle() {}, unlock() {} };
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	const KEY = "inlitx.snow";
	let on = localStorage.getItem(KEY) !== "0";
	const ctx = cv.getContext("2d");
	const STEP = 2;
	const R = 20;
	let W = 0, H = 0, dpr = 1;
	let t = 0, spawn = 0, lastT = 0, raf = 0;
	const flakes = [];
	const rand = Math.random;

	const GLYPH = [[".", "·", "'"], ["*", "+", "·", "*"], ["*", "✻", "*"]];
	const FONT = [9, 12, 17];
	const ALPHA = [0.35, 0.72, 0.92];

	const wind = (s) => 9 * Math.sin(s * 0.11) + 6 * Math.sin(s * 0.37 + 1.3) + 3 * Math.sin(s * 1.1 + 0.4);

	/* ---------- the things snow lands on ---------- */
	const catchers = [...document.querySelectorAll("[data-snow]")].map((el, k) => ({ el, round: el.dataset.snow === "round", fade: el.closest(".fade"), seed: k * 7 + 3, w: 0, h: [], cap: [], rad: 0, rect: null, alpha: 1 }));

	/* each pile is drawn on a small canvas that lives next to its block, so it scrolls with
	   the page natively. drawing piles on the fixed screen canvas made them lag a frame
	   behind on fast mobile scrolls and jump into the middle of the heatmap */
	const CAP = 26, PADX = 6;
	for (const c of catchers) {
		const host = c.el instanceof SVGElement ? c.el.ownerSVGElement.parentElement : c.el.parentElement;
		if (getComputedStyle(host).position === "static") host.style.position = "relative";
		const pc = document.createElement("canvas");
		pc.className = "snowCap";
		pc.setAttribute("aria-hidden", "true");
		pc.style.cssText = "position:absolute;pointer-events:none;z-index:3;left:0;top:0";
		host.appendChild(pc);
		c.host = host;
		c.pc = pc;
		c.pctx = pc.getContext("2d");
		c.drawn = false;
	}

	/* how visible a catcher is: snow should not float over a block that has not faded in yet */
	const seen = (c) => {
		const r = c.rect;
		if (!r || r.width < 10 || r.height < 1) return 0;
		/* a spinning record can not hold snow */
		if (c.round && document.body.classList.contains("audioOn")) return 0;
		return c.fade ? parseFloat(getComputedStyle(c.fade).opacity) || 0 : 1;
	};

	const seeded = (seed) => {
		let s = seed * 9301 + 49297;
		return () => ((s = (s * 9301 + 49297) % 233280) / 233280);
	};

	const place = (c) => {
		const r = c.rect;
		if (!r || c.w < 10) return;
		const hr = c.host.getBoundingClientRect();
		const cw = c.w + PADX * 2, ch = CAP + Math.ceil(c.rad) + 2;
		c.pc.style.left = (r.left - hr.left - PADX).toFixed(1) + "px";
		c.pc.style.top = (r.top - hr.top - CAP).toFixed(1) + "px";
		c.pc.style.width = cw + "px";
		c.pc.style.height = ch + "px";
		const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
		if (c.pc.width !== pw || c.pc.height !== ph) { c.pc.width = pw; c.pc.height = ph; }
	};

	const shape = (c) => {
		const r = c.el.getBoundingClientRect();
		c.rect = r;
		const w = Math.round(r.width);
		if (w === c.w || w < 10) { place(c); return; }
		const old = c.h, oldW = c.w;
		c.w = w;
		const br = getComputedStyle(c.el).borderTopLeftRadius;
		c.rad = c.round ? Math.min(w, r.height) / 2 : Math.min(w / 2, r.height / 2, br.endsWith("%") ? (parseFloat(br) / 100) * w : parseFloat(br) || 0);
		const n = Math.ceil(w / STEP) + 1;
		const rr = seeded(c.seed);
		const tall = (w < 120 ? 0.75 : 1) * (r.height < 40 ? 0.5 : 1);
		const mounds = [];
		for (let k = 0, m = 7 + ((rr() * 4) | 0); k < m; k++) mounds.push([rr() * w, 10 + rr() * 46, 1.2 + rr() * 3.4]);
		const gaps = [[rr() * w, 8 + rr() * 22], [rr() * w, 8 + rr() * 22]];
		c.cap = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			const x = i * STEP;
			let v = 2.6 + Math.sin(x * 0.21 + c.seed) * 0.35 + Math.sin(x * 0.53 + c.seed * 2) * 0.22;
			for (const [mc, s, a] of mounds) v += a * Math.exp(-Math.pow((x - mc) / s, 2));
			for (const [gc, s] of gaps) v *= 1 - 0.85 * Math.exp(-Math.pow((x - gc) / s, 2));
			c.cap[i] = Math.min(9, Math.max(v, 1.4) * tall) * flat(c, x);
		}
		c.h = new Float32Array(n);
		for (let i = 0; i < n; i++) {
			const from = oldW ? old[Math.min(old.length - 1, Math.round((i * oldW) / w))] || 0 : c.cap[i] * (reduced ? 1 : 0.85);
			c.h[i] = Math.min(from, c.cap[i] * 1.12);
		}
		place(c);
	};

	/* rounded corners: snow thins out and follows the curve */
	const flat = (c, x) => {
		const rad = c.rad;
		if (!rad) return 1;
		const dx = x < rad ? rad - x : x > c.w - rad ? x - (c.w - rad) : 0;
		return Math.max(0, Math.min(1, 1 - dx / (rad * 0.55)));
	};
	const curve = (c, x) => {
		const rad = c.rad;
		if (!rad) return 0;
		const dx = x < rad ? rad - x : x > c.w - rad ? x - (c.w - rad) : 0;
		if (dx >= rad) return rad;
		return rad - Math.sqrt(rad * rad - dx * dx);
	};
	const surface = (c, x) => c.rect.top + curve(c, x);
	const SKIN = 0.6;
	const shown = (v) => (v > SKIN ? v - SKIN : 0);
	const pileTop = (c, i) => surface(c, i * STEP) - shown(c.h[i]);

	const relax = (h, a, b, slope) => {
		a = Math.max(0, a);
		b = Math.min(h.length - 1, b);
		for (let pass = 0; pass < 10; pass++) {
			for (let i = a; i < b; i++) {
				const d = h[i] - h[i + 1];
				if (Math.abs(d) > slope) {
					const move = (Math.abs(d) - slope) * 0.5 * Math.sign(d);
					h[i] -= move;
					h[i + 1] += move;
				}
			}
		}
	};

	/* ---------- flakes ---------- */
	const add = () => {
		const depth = rand() < 0.5 ? 0 : rand() < 0.82 ? 1 : 2;
		const size = depth === 0 ? 1.6 + rand() * 1.4 : depth === 1 ? 2.6 + rand() * 2.6 : 6 + rand() * 4;
		const fall = [26, 44, 78][depth] * (0.8 + rand() * 0.4);
		const g = GLYPH[depth];
		flakes.push({ x: rand() * (W + 80) - 40, y: -12, depth, size, fall, phase: rand() * 6.3, ch: g[(rand() * g.length) | 0], kind: 0, vx: 0, vy: 0, life: 1 });
	};

	const burst = (x, y, amount, dir, clump, push) => {
		if (flakes.length > 320) return;
		if (clump) {
			let left = amount;
			while (left > 0.25 && flakes.length < 320) {
				const piece = Math.min(left, 0.8 + rand() * 2.4);
				left -= piece;
				flakes.push({
					x: x + (rand() - 0.5) * 6, y: y - rand() * 3, depth: 1, size: 2, fall: 0, phase: 0,
					ch: rand() < 0.5 ? "*" : "+", kind: 1, life: 1,
					vx: dir * (50 + rand() * 110) + push * 0.45 + (rand() - 0.5) * 50,
					vy: -(70 + rand() * 150),
				});
			}
		}
		const dust = Math.max(1, Math.min(7, Math.round(amount * (clump ? 2 : 3.2))));
		for (let k = 0; k < dust && flakes.length < 320; k++) {
			flakes.push({
				x: x + (rand() - 0.5) * 8, y: y - rand() * 2, depth: 0, size: 1, fall: 0, phase: 0,
				ch: rand() < 0.5 ? "." : "·", kind: 2, life: 1,
				vx: dir * (30 + rand() * 140) + push * 0.3 + (rand() - 0.5) * 90,
				vy: -(30 + rand() * 130),
			});
		}
	};

	/* ---------- sweeping with the cursor ---------- */
	const plow = (c, px, dx) => {
		const h = c.h, n = h.length;
		const dir = Math.abs(dx) < 0.6 ? 0 : Math.sign(dx);
		const strength = dir === 0 ? 0.5 : Math.max(0.4, Math.min(1, 0.4 + Math.abs(dx) / 9));
		const i0 = Math.max(0, Math.floor((px - R) / STEP));
		const i1 = Math.min(n - 1, Math.ceil((px + R) / STEP));
		if (i0 > i1) return 0;
		const emit = (i, amount, d, clump) => burst(c.rect.left + i * STEP, pileTop(c, i), amount, d, clump, dx * 60);
		let removed = 0;
		for (let i = i0; i <= i1; i++) {
			const x = i * STEP;
			const k = Math.pow(Math.cos(Math.min(1, Math.abs(x - px) / R) * Math.PI / 2), 0.8);
			const take = h[i] * k * strength;
			if (take <= 0) continue;
			h[i] -= take;
			removed += take;
			if (take > 0.3 && rand() < 0.55) emit(i, take * 0.5, dir === 0 ? (x < px ? -1 : 1) : dir, false);
		}
		if (removed < 0.05) return removed;
		const mid = Math.max(0, Math.min(n - 1, Math.round(px / STEP)));
		if (dir === 0) {
			emit(mid, removed * 0.45, -1, true);
			emit(mid, removed * 0.45, 1, true);
		} else {
			const pushed = removed * 0.4;
			const front = px + dir * (R + 1);
			let spilt = 0;
			for (let k = 0; k < 7; k++) {
				const j = Math.round(front / STEP) + dir * k;
				const amt = (pushed * (7 - k)) / 28;
				if (j < 0 || j >= n || flat(c, j * STEP) < 0.35) spilt += amt;
				else {
					h[j] += amt;
					const cap = 9 * flat(c, j * STEP);
					if (h[j] > cap) { spilt += h[j] - cap; h[j] = cap; }
				}
			}
			if (spilt > 0.3) emit(Math.max(0, Math.min(n - 1, Math.round(front / STEP))), spilt, dir, true);
			if (rand() < 0.4) emit(mid, removed * 0.38, dir, true);
		}
		relax(h, i0 - 16, i1 + 16, 0.55);
		return removed;
	};

	const shake = (el) => {
		const c = catchers.find((k) => k.el === el);
		if (!c || !c.h.length || !c.rect) return;
		let any = false;
		for (let i = 0; i < c.h.length; i += 3) {
			const amt = c.h[i] + (c.h[i + 1] || 0) + (c.h[i + 2] || 0);
			if (amt > 1.2) {
				any = true;
				burst(c.rect.left + i * STEP, pileTop(c, i), amt * 0.35, i * STEP < c.w / 2 ? -1 : 1, true, 0);
			}
		}
		c.h.fill(0);
		if (any) { sfx.whoosh(2); wake(); }
	};
	window.snowShake = shake;

	let px = -1, py = -1;
	window.addEventListener("pointermove", (e) => {
		const dx = px < 0 ? 0 : e.clientX - px;
		px = e.clientX;
		py = e.clientY;
		if (!on) return;
		let removed = 0;
		for (const c of catchers) {
			const r = c.rect;
			if (!r || c.alpha < 0.6 || px < r.left - R || px > r.right + R) continue;
			const top = r.top;
			if (py < top - 34 || py > top + 22) continue;
			removed += plow(c, px - r.left, dx);
		}
		if (removed > 0.4) sfx.whoosh(removed);
		if (removed > 0) wake();
	}, { passive: true });

	/* ---------- simulation ---------- */
	const step = (dt) => {
		t += dt;
		if (on && !reduced) {
			spawn += dt * (W / 400) * 7;
			while (spawn >= 1 && flakes.length < 85) {
				spawn -= 1;
				add();
			}
			spawn = Math.min(spawn, 1);
		}
		const w = wind(t);
		for (const c of catchers) { c.rect = c.el.getBoundingClientRect(); c.alpha = seen(c); }
		for (const f of flakes) {
			if (f.kind === 1) {
				f.vy += 980 * dt;
				f.vx *= Math.exp(-0.9 * dt);
				f.x += f.vx * dt;
				f.y += f.vy * dt;
				f.life -= dt * 0.55;
				continue;
			}
			if (f.kind === 2) {
				const drag = Math.exp(-3.6 * dt);
				f.vx = f.vx * drag + w * 0.6 * dt;
				f.vy = f.vy * drag + 70 * dt;
				f.x += f.vx * dt;
				f.y += f.vy * dt;
				f.life -= dt * 0.75;
				continue;
			}
			const k = 0.45 + f.depth * 0.35;
			f.x += (w * k + Math.sin(t * (0.9 + f.size * 0.05) + f.phase) * 9 * k) * dt;
			f.y += f.fall * dt;
			if (f.depth < 1) continue;
			for (const c of catchers) {
				const r = c.rect;
				if (!c.h.length || c.alpha < 0.6 || f.x <= r.left || f.x >= r.right || f.y < r.top - 14 || f.y > r.top + 16) continue;
				const i = Math.max(0, Math.min(c.h.length - 1, Math.round((f.x - r.left) / STEP)));
				if (f.y >= pileTop(c, i) - f.size * 0.3) {
					const amount = Math.min(f.size, 4.2) * 0.95;
					for (let d = -2; d <= 2; d++) {
						const j = i + d;
						if (j < 0 || j >= c.h.length) continue;
						const room = c.cap[j] * 1.12 + 0.15 - c.h[j];
						if (room > 0) c.h[j] += Math.min(room, amount * (d === 0 ? 0.4 : Math.abs(d) === 1 ? 0.2 : 0.1));
					}
					f.life = 0;
					break;
				}
			}
		}
		if (!on) {
			for (const c of catchers) for (let i = 0; i < c.h.length; i++) c.h[i] *= Math.exp(-1.6 * dt);
		}
		for (let i = flakes.length - 1; i >= 0; i--) {
			const f = flakes[i];
			if (f.life <= 0 || f.y > H + 20 || f.x < -60 || f.x > W + 60 || f.y < -400) flakes.splice(i, 1);
		}
	};

	/* ---------- drawing ---------- */
	const drawPile = (c) => {
		const g2 = c.pctx, h = c.h, r = c.rect;
		if (!h.length || !r) return;
		let any = c.alpha > 0.01;
		if (any) {
			any = false;
			for (let i = 0; i < h.length; i++) if (h[i] > SKIN + 0.2) { any = true; break; }
		}
		if (!any) {
			if (c.drawn) { g2.setTransform(1, 0, 0, 1, 0, 0); g2.clearRect(0, 0, c.pc.width, c.pc.height); c.drawn = false; }
			return;
		}
		/* off screen: keep what is there, nobody sees it */
		if (r.bottom < -40 || r.top > H + 40) return;
		g2.setTransform(dpr, 0, 0, dpr, 0, 0);
		g2.clearRect(0, 0, c.pc.width / dpr, c.pc.height / dpr);
		const X = (i) => PADX + i * STEP;
		const base = (i) => CAP + curve(c, i * STEP);
		g2.beginPath();
		g2.moveTo(X(0), base(0));
		for (let i = 0; i < h.length; i++) g2.lineTo(X(i), base(i) - shown(h[i]));
		for (let i = h.length - 1; i >= 0; i--) g2.lineTo(X(i), base(i));
		g2.closePath();
		const g = g2.createLinearGradient(0, CAP - 10, 0, CAP + 2);
		g.addColorStop(0, "#f7faff");
		g.addColorStop(1, "#c9dbf0");
		g2.fillStyle = g;
		/* glow goes up only, so nothing bleeds over the block below */
		g2.shadowColor = "rgba(185,211,238,.3)";
		g2.shadowBlur = 5;
		g2.shadowOffsetY = -2;
		g2.fill();
		g2.shadowBlur = 0;
		g2.shadowOffsetY = 0;
		g2.fillStyle = "rgba(255,255,255,.9)";
		g2.font = "8px monospace";
		for (let i = 3; i < h.length; i += 11) {
			if (shown(h[i]) < 2) continue;
			if (Math.sin(t * 2.3 + i * 1.7) > 0.85) g2.fillText("·", X(i) - 2, base(i) - shown(h[i]) + 2);
		}
		c.drawn = true;
	};

	const draw = () => {
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.clearRect(0, 0, W, H);
		for (const c of catchers) drawPile(c);
		ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
		ctx.textAlign = "center";
		ctx.textBaseline = "middle";
		for (let d = 0; d < 3; d++) {
			ctx.font = FONT[d] + 'px "JetBrains Mono", monospace';
			for (const f of flakes) {
				if (f.depth !== d) continue;
				const a = ALPHA[d] * (f.kind ? Math.max(0, f.life) : 1);
				if (a <= 0.01) continue;
				ctx.fillStyle = "rgba(235,243,255," + a.toFixed(3) + ")";
				ctx.fillText(f.ch, f.x, f.y);
			}
		}
	};

	const resize = () => {
		dpr = Math.min(window.devicePixelRatio || 1, 2);
		W = window.innerWidth;
		H = window.innerHeight;
		cv.width = Math.round(W * dpr);
		cv.height = Math.round(H * dpr);
		catchers.forEach((c) => { c.w = 0; shape(c); });
	};

	const loop = (ms) => {
		let dt = lastT ? (ms - lastT) / 1000 : 0.016;
		if (dt <= 0 || dt > 0.25) dt = 0.016;
		lastT = ms;
		step(Math.min(dt, 0.05));
		draw();
		const idle = !on && !flakes.length && catchers.every((c) => c.h.every((v) => v < 0.05));
		raf = idle || (reduced && !flakes.length) ? 0 : requestAnimationFrame(loop);
		if (!raf) lastT = 0;
	};
	const wake = () => { if (!raf) raf = requestAnimationFrame(loop); };

	resize();
	window.addEventListener("resize", resize);
	/* blocks fade and slide in at first; place the piles again once they have settled */
	[900, 2600, 4500].forEach((ms) => setTimeout(() => catchers.forEach((c) => { c.rect = c.el.getBoundingClientRect(); place(c); }), ms));
	document.addEventListener("visibilitychange", () => { lastT = 0; });
	/* a catcher can change width without the window resizing (fonts, data arriving) */
	if ("ResizeObserver" in window) {
		const ro = new ResizeObserver(() => { catchers.forEach(shape); wake(); });
		catchers.forEach((c) => ro.observe(c.el));
	}

	if (btn) {
		btn.hidden = false;
		const paint = () => {
			btn.classList.toggle("on", on);
			btn.setAttribute("aria-pressed", String(on));
			btn.title = on ? "Snow on" : "Snow off";
		};
		paint();
		btn.addEventListener("click", () => {
			sfx.unlock();
			on = !on;
			localStorage.setItem(KEY, on ? "1" : "0");
			paint();
			if (on) sfx.bells();
			else sfx.toggle(false);
			wake();
		});
	}

	if (!on) catchers.forEach((c) => c.h.fill(0));
	wake();
})();
