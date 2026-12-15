(function () {
	const $ = (id) => document.getElementById(id);
	const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;

	/* ---------- english / spanish: spanish speakers get spanish, everyone else english ---------- */
	const DICT = {
		en: {
			role: "curious student · builds apps",
			bio1: 'Hi, I\'m <b>InlitX</b>. I\'m a passionate person, even if I don\'t always know where that passion is going. I\'ll be honest, I lose more free time than I\'d like, but when an idea really gets to me, I commit to it and keep caring for it long after the first excitement is gone.',
			bio2: 'That is how most of my projects were born: small answers to things I wished existed, <b>private, offline and free of ads</b>. Some of them grew far more than I ever expected, and I still look after every one of them.',
			bio3: 'If you use something I made, thank you, that is the best part of all this. And if you ever need <b>something built for you or your team</b>, or a hand with your own open source project, <a href="mailto:inlitx@proton.me">just write to me</a>.',
			xmr: "copy monero",
			projects: "things i've made",
			d_apps: "home for all my apps",
			d_gym: "offline gym tracker",
			d_streak: "habit tracker, no account",
			d_obs: "dashboards for your vault",
			personal: "personal",
			more: "more",
			d_more: "everything else on github",
			recent: "recent",
			less: "less",
			more2: "more",
			copied: "monero address copied",
			noplay: "could not play the track",
			play: "play something",
			contrib: (n) => n.toLocaleString("en") + (n === 1 ? " contribution" : " contributions"),
			summary: (n, year) => "<b>" + n.toLocaleString("en") + "</b> contributions " + (year ? "in the last year" : "in the last 6 months"),
			opened: "opened", closed: "closed", merged: "merged", replied: "replied on", pr: "pr",
			released: "released", aVersion: "a version", newRepo: "created a new repo",
			ago: (v, u) => v + u + " ago",
		},
		es: {
			role: "estudiante curioso · hago apps",
			bio1: 'Hola, soy <b>InlitX</b>. Soy una persona apasionada, aunque no siempre sepa hacia dónde va esa pasión. Siendo sincero, pierdo más tiempo libre del que me gustaría, pero cuando una idea de verdad me atrapa, me comprometo con ella y la sigo cuidando mucho después de que pase la emoción del principio.',
			bio2: 'Así nacieron casi todos mis proyectos: pequeñas respuestas a cosas que me hubiera gustado que existieran, <b>privadas, sin conexión y sin anuncios</b>. Algunos crecieron mucho más de lo que jamás imaginé, y sigo cuidando de todos ellos.',
			bio3: 'Si usas algo que he hecho, gracias, es lo mejor de todo esto. Y si alguna vez necesitas <b>algo hecho para ti o para tu equipo</b>, o una mano en tu propio proyecto open source, <a href="mailto:inlitx@proton.me">escríbeme sin más</a>.',
			xmr: "copiar monero",
			projects: "cosas que he hecho",
			d_apps: "el hogar de todas mis apps",
			d_gym: "registro de gimnasio sin conexión",
			d_streak: "hábitos, sin cuenta",
			d_obs: "dashboards para tu vault",
			personal: "personal",
			more: "más",
			d_more: "todo lo demás en github",
			recent: "reciente",
			less: "menos",
			more2: "más",
			copied: "dirección de monero copiada",
			noplay: "no se pudo reproducir",
			play: "pon algo",
			contrib: (n) => n.toLocaleString("es") + (n === 1 ? " contribución" : " contribuciones"),
			summary: (n, year) => "<b>" + n.toLocaleString("es") + "</b> contribuciones " + (year ? "en el último año" : "en los últimos 6 meses"),
			opened: "abrí", closed: "cerré", merged: "fusioné", replied: "respondí en", pr: "la pr",
			released: "publiqué", aVersion: "una versión", newRepo: "creé un repo nuevo",
			ago: (v, u) => "hace " + v + u,
		},
	};
	const LANG_KEY = "inlitx.lang";
	/* the system's first language decides: any kind of spanish (es, es-ES, es-419...) gets spanish,
	   every other language gets english. a choice made with the toggle wins after that */
	const systemLang = ((navigator.languages && navigator.languages[0]) || navigator.language || "en").toLowerCase();
	let lang = localStorage.getItem(LANG_KEY);
	if (lang !== "es" && lang !== "en") lang = /^es(-|$)/.test(systemLang) ? "es" : "en";
	const t = (k) => (DICT[lang][k] !== undefined ? DICT[lang][k] : DICT.en[k]);
	const onLang = [];
	const applyLang = () => {
		document.documentElement.lang = lang;
		document.querySelectorAll("[data-i18n]").forEach((el) => { el.innerHTML = t(el.dataset.i18n); });
		const b = document.getElementById("langBtn");
		if (b) { b.textContent = lang === "es" ? "es" : "en"; b.title = lang === "es" ? "Switch to English" : "Cambiar a español"; }
		onLang.forEach((f) => f());
	};

	/* season, same rule as GymMane: all of december and up to january 6 */
	const now = new Date();
	const festive = now.getMonth() === 11 || (now.getMonth() === 0 && now.getDate() <= 6);
	window.INLITX_FESTIVE = festive;

	/* ---------- interface sounds, synthesized, nothing to download ---------- */
	const sfx = (() => {
		const KEY = "inlitx.sfx";
		let on = localStorage.getItem(KEY) !== "0";
		let ctx = null, master = null, noiseBuf = null;
		const last = {};

		const ensure = () => {
			if (ctx) return ctx.state === "running";
			const AC = window.AudioContext || window.webkitAudioContext;
			if (!AC) return false;
			ctx = new AC();
			master = ctx.createGain();
			master.gain.value = 0.55;
			master.connect(ctx.destination);
			noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
			const d = noiseBuf.getChannelData(0);
			for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
			return ctx.state === "running";
		};
		const unlock = () => {
			ensure();
			if (ctx && ctx.state !== "running") ctx.resume();
		};
		["pointerdown", "keydown", "touchstart"].forEach((e) => window.addEventListener(e, unlock, { passive: true }));

		const ok = (name, gap) => {
			if (!on || !ctx || ctx.state !== "running") return false;
			const t = performance.now();
			if (last[name] && t - last[name] < gap) return false;
			last[name] = t;
			return true;
		};
		const tone = (type, f0, f1, dur, vol, delay = 0) => {
			const t = ctx.currentTime + delay;
			const o = ctx.createOscillator();
			const g = ctx.createGain();
			o.type = type;
			o.frequency.setValueAtTime(f0, t);
			o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(vol, t + 0.004);
			g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
			o.connect(g).connect(master);
			o.start(t);
			o.stop(t + dur + 0.02);
		};
		const noise = (freq, q, dur, vol, delay = 0) => {
			const t = ctx.currentTime + delay;
			const s = ctx.createBufferSource();
			s.buffer = noiseBuf;
			const f = ctx.createBiquadFilter();
			f.type = "bandpass";
			f.frequency.value = freq;
			f.Q.value = q;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3);
			g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
			s.connect(f).connect(g).connect(master);
			s.start(t, Math.random() * 0.3);
			s.stop(t + dur + 0.02);
		};
		const PENTA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5];
		/* one soft key: a tiny click on top, a small body underneath */
		const keyTick = (delay, vol) => {
			const t = ctx.currentTime + delay;
			const s = ctx.createBufferSource();
			s.buffer = noiseBuf;
			const f = ctx.createBiquadFilter();
			f.type = "bandpass";
			f.frequency.value = 2600 + Math.random() * 1400;
			f.Q.value = 2.2;
			const g = ctx.createGain();
			g.gain.setValueAtTime(0.0001, t);
			g.gain.exponentialRampToValueAtTime(0.022 * vol, t + 0.002);
			g.gain.exponentialRampToValueAtTime(0.0001, t + 0.028);
			s.connect(f).connect(g).connect(master);
			s.start(t, Math.random() * 0.4);
			s.stop(t + 0.04);
			const o = ctx.createOscillator();
			const og = ctx.createGain();
			o.type = "sine";
			o.frequency.value = 210 + Math.random() * 50;
			og.gain.setValueAtTime(0.0001, t);
			og.gain.exponentialRampToValueAtTime(0.012 * vol, t + 0.003);
			og.gain.exponentialRampToValueAtTime(0.0001, t + 0.045);
			o.connect(og).connect(master);
			o.start(t);
			o.stop(t + 0.06);
		};

		return {
			get on() { return on; },
			set(v) { on = v; localStorage.setItem(KEY, v ? "1" : "0"); },
			unlock,
			hover() { if (ok("hover", 45)) tone("triangle", 2100, 1500, 0.025, 0.018); },
			tap() { if (ok("tap", 30)) { tone("sine", 620, 280, 0.08, 0.09); noise(3800, 1.2, 0.03, 0.02); } },
			note(level) { if (ok("note", 55)) tone("sine", PENTA[Math.min(5, level + 1)], PENTA[Math.min(5, level + 1)], 0.18, 0.02 + level * 0.008); },
			toggle(v) {
				if (!ok("toggle", 60)) return;
				tone("sine", v ? 660 : 990, v ? 660 : 990, 0.07, 0.06);
				tone("sine", v ? 990 : 660, v ? 990 : 660, 0.09, 0.06, 0.07);
			},
			copy() { if (ok("copy", 80)) { tone("sine", 1046, 1046, 0.12, 0.06); tone("sine", 1568, 1568, 0.22, 0.05, 0.08); } },
			scribble(dur = 1) {
				if (!ok("scribble", 400)) return;
				const n = Math.round(9 * dur);
				for (let k = 0; k < n; k++) noise(2600 + Math.random() * 2600, 1.4, 0.05 + Math.random() * 0.06, 0.012 + Math.random() * 0.01, k * (0.1 * dur) + Math.random() * 0.03);
			},
			/* the ascii signature is made of characters, so it sounds like typing:
			   soft, far away terminal keys while you move, a gentle carriage return on click */
			key(vol = 1) {
				if (!ok("key", 45)) return;
				keyTick(0, vol);
			},
			enter() {
				if (!ok("enter", 600)) return;
				keyTick(0, 0.8);
				keyTick(0.07, 0.6);
				const t = ctx.currentTime + 0.16;
				const o = ctx.createOscillator();
				const g = ctx.createGain();
				o.type = "sine";
				o.frequency.setValueAtTime(150, t);
				o.frequency.exponentialRampToValueAtTime(95, t + 0.12);
				g.gain.setValueAtTime(0.0001, t);
				g.gain.exponentialRampToValueAtTime(0.03, t + 0.01);
				g.gain.exponentialRampToValueAtTime(0.0001, t + 0.16);
				o.connect(g).connect(master);
				o.start(t);
				o.stop(t + 0.2);
				noise(1400, 0.8, 0.12, 0.006, 0.17);
			},
			whoosh(amount) { if (ok("whoosh", 90)) noise(1800 + Math.random() * 1600, 0.8, 0.16, Math.min(0.06, 0.015 + amount * 0.01)); },
			bells() {
				if (!ok("bells", 300)) return;
				[1568, 2093, 2637, 2093].forEach((f, k) => {
					tone("sine", f, f, 0.5, 0.025, k * 0.07);
					tone("sine", f * 2.01, f * 2.01, 0.25, 0.008, k * 0.07);
				});
			},
		};
	})();
	window.sfx = sfx;

	/* hover and click sounds on everything you can touch */
	if (fine) {
		let lastEl = null;
		document.addEventListener("pointerover", (e) => {
			const el = e.target.closest("a, button, .face");
			if (el && el !== lastEl && !el.contains(e.relatedTarget)) sfx.hover();
			lastEl = el;
		});
	}
	document.addEventListener("click", (e) => {
		if (e.target.closest("a")) sfx.tap();
	});

	const sfxBtn = $("sfxBtn");
	const paintSfx = () => {
		sfxBtn.classList.toggle("on", sfx.on);
		sfxBtn.setAttribute("aria-pressed", String(sfx.on));
		sfxBtn.title = sfx.on ? "Sounds on" : "Sounds off";
	};
	paintSfx();
	sfxBtn.addEventListener("click", () => {
		sfx.unlock();
		sfx.set(!sfx.on);
		paintSfx();
		sfx.toggle(sfx.on);
	});

	$("langBtn").addEventListener("click", () => {
		lang = lang === "es" ? "en" : "es";
		localStorage.setItem(LANG_KEY, lang);
		sfx.toggle(lang === "es");
		applyLang();
	});
	applyLang();

	/* entrance */
	const fades = [...document.querySelectorAll(".fade")];
	const show = (el) => {
		el.classList.add("in");
		/* after the entrance, drop the transition so later changes (language, hover) never re-animate it */
		el.addEventListener("transitionend", function end(e) {
			if (e.target !== el || e.propertyName !== "opacity") return;
			el.classList.add("done");
			el.removeEventListener("transitionend", end);
		});
	};
	if (reduced || !("IntersectionObserver" in window)) {
		fades.forEach(show);
	} else {
		const io = new IntersectionObserver((entries) => {
			entries.forEach((e) => {
				if (e.isIntersecting) {
					show(e.target);
					io.unobserve(e.target);
				}
			});
		}, { rootMargin: "0px 0px -6% 0px" });
		requestAnimationFrame(() => fades.forEach((el) => io.observe(el)));
	}

	/* clock and christmas */
	const clock = $("clock");
	const pad = (n) => String(n).padStart(2, "0");
	const tick = () => {
		const d = new Date();
		clock.innerHTML = pad(d.getHours()) + "<i>:</i>" + pad(d.getMinutes()) + "<i>:</i>" + pad(d.getSeconds());
	};
	tick();
	setInterval(tick, 1000);
	$("year").textContent = now.getFullYear();
	$("hat").hidden = !festive;


	/* toast */
	const toast = $("toast");
	let toastT = 0;
	const say = (msg) => {
		toast.textContent = msg;
		toast.classList.add("show");
		clearTimeout(toastT);
		toastT = setTimeout(() => toast.classList.remove("show"), 1800);
	};

	/* monero */
	const xmr = $("xmrCopy");
	xmr.addEventListener("click", async () => {
		try {
			await navigator.clipboard.writeText(xmr.dataset.address);
			sfx.copy();
			say(t("copied"));
		} catch (_) {
			say(xmr.dataset.address);
		}
	});

	/* ---------- music: the old record player ---------- */
	const PLAYLIST = [
		["Cloud Watching", "Purrple Cat", "purrple-cat-cloud-watching"],
		["Ultra Deep Field", "Stellardrone", "stellardrone-ultra-deep-field"],
		["Quiet Night", "Purrple Cat", "purrple-cat-quiet-night"],
		["This Pain Is Soft but Here", "Loyalty Freak Music", "loyalty-freak-this-pain-is-soft"],
	];
	const audio = new Audio();
	audio.preload = "none";
	audio.volume = 0.5;
	const vinyl = $("vinyl");
	const stack = $("vinylStack");
	const listBtn = $("vinylListBtn");
	const mini = $("miniList");
	let idx = Math.floor(Math.random() * PLAYLIST.length);
	let loaded = -1;

	const label = () => PLAYLIST[idx][0].toLowerCase() + " · " + PLAYLIST[idx][1].toLowerCase();
	const load = (i) => {
		idx = (i + PLAYLIST.length) % PLAYLIST.length;
		audio.src = "./static/audio/" + PLAYLIST[idx][2] + ".mp3";
		loaded = idx;
		mini.querySelectorAll("button").forEach((b) => b.classList.toggle("current", +b.dataset.i === idx));
	};
	const play = () => {
		if (loaded !== idx) load(idx);
		audio.play().catch(() => say(t("noplay")));
	};
	const sync = () => {
		const on = !audio.paused;
		if (on && window.snowShake) window.snowShake(vinyl.querySelector(".vinylPlate"));
		document.body.classList.toggle("audioOn", on);
		vinyl.setAttribute("aria-pressed", String(on));
		vinyl.setAttribute("aria-label", on ? "Pause music" : "Play music");
		vinyl.dataset.tip = on ? "♪ " + label() : t("play");
	};

	/* covers only load the first time the list is opened */
	mini.innerHTML = PLAYLIST.map((t, i) =>
		'<button type="button" data-i="' + i + '"><i class="th" data-cover="./static/img/covers/' + t[2] + '.webp"></i>' +
		'<span class="t">' + t[0].toLowerCase() + '</span><span class="a">' + t[1].toLowerCase() + "</span></button>"
	).join("");
	mini.addEventListener("click", (e) => {
		const b = e.target.closest("button");
		if (!b) return;
		sfx.tap();
		load(+b.dataset.i);
		play();
	});
	const openList = (v) => {
		if (v) mini.querySelectorAll("[data-cover]").forEach((el) => {
			el.style.backgroundImage = "url(" + el.dataset.cover + ")";
			el.removeAttribute("data-cover");
		});
		stack.classList.toggle("open", v);
		listBtn.setAttribute("aria-expanded", String(v));
	};
	listBtn.addEventListener("click", (e) => {
		e.stopPropagation();
		openList(!stack.classList.contains("open"));
	});
	document.addEventListener("click", (e) => { if (!stack.contains(e.target)) openList(false); });
	document.addEventListener("keydown", (e) => { if (e.key === "Escape") openList(false); });

	vinyl.addEventListener("click", () => {
		sfx.unlock();
		audio.paused ? play() : audio.pause();
	});
	audio.addEventListener("ended", () => { load(idx + 1); play(); });
	audio.addEventListener("play", sync);
	audio.addEventListener("pause", sync);
	onLang.push(sync);
	sync();

	/* ---------- hover the photo: my signature writes itself next to it ---------- */
	(function () {
		const face = $("face");
		const head = $("head");
		let t = 0;
		const hi = () => {
			clearTimeout(t);
			if (head.classList.contains("hi")) return;
			head.classList.add("hi");
			sfx.scribble(1.1);
		};
		const bye = () => {
			clearTimeout(t);
			t = setTimeout(() => head.classList.remove("hi"), 500);
		};
		face.addEventListener("pointerenter", (e) => { if (e.pointerType === "mouse") hi(); });
		face.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") bye(); });
		face.addEventListener("click", () => (head.classList.contains("hi") ? head.classList.remove("hi") : hi()));
	})();

	/* ---------- activity heatmap ---------- */
	const heat = $("heat");
	const heatGrid = $("heatGrid");
	const heatInfo = $("heatInfo");
	const dateFmt = () => new Intl.DateTimeFormat(lang, { weekday: "short", month: "short", day: "numeric" });
	let summary = "";
	let heatSum = -1, heatYear = true;
	const paintSummary = () => {
		if (heatSum < 0) return;
		summary = t("summary")(heatSum, heatYear);
		heatInfo.innerHTML = summary;
	};
	onLang.push(paintSummary);

	fetch(heat.dataset.src)
		.then((r) => r.json())
		.then((data) => {
			let weeks = data.weeks;
			const first = weeks.findIndex((w) => w.some((d) => d[1] > 0));
			if (first > 0) weeks = weeks.slice(first);
			const active = weeks.flat().filter((d) => d[1] > 0).map((d) => d[1]).sort((x, y) => x - y);
			const q = (p) => active[Math.min(active.length - 1, Math.floor(active.length * p))] || 1;
			const cuts = [q(0.25), q(0.55), q(0.85)];
			const level = (n) => (n <= 0 ? 0 : n <= cuts[0] ? 1 : n <= cuts[1] ? 2 : n <= cuts[2] ? 3 : 4);
			const total = weeks.flat().reduce((s, d) => s + d[1], 0);

			let shown = 0;
			const build = () => {
				const n = Math.min(weeks.length, heat.clientWidth < 460 ? 26 : weeks.length);
				if (n === shown) return;
				shown = n;
				const view = weeks.slice(-n);
				const sum = view.flat().reduce((s, d) => s + d[1], 0);
				heat.style.setProperty("--cols", n);
				const frag = document.createDocumentFragment();
				view.forEach((w, wi) => {
					for (let di = 0; di < 7; di++) {
						const cell = document.createElement("i");
						const d = w[di];
						if (!d) cell.className = "empty";
						else {
							cell.dataset.l = level(d[1]);
							cell.dataset.d = d[0];
							cell.dataset.n = d[1];
						}
						cell.style.setProperty("--w", wi);
						frag.appendChild(cell);
					}
				});
				heat.classList.remove("in");
				heatGrid.replaceChildren(frag);
				heatSum = sum;
				heatYear = n === weeks.length;
				paintSummary();
				requestAnimationFrame(() => requestAnimationFrame(() => heat.classList.add("in")));
			};
			build();
			let rt = 0;
			window.addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(build, 150); });
			return total;
		})
		.catch(() => { heat.parentElement.querySelector(".heatFoot").hidden = true; heat.hidden = true; });

	heatGrid.addEventListener("mouseover", (e) => {
		const c = e.target.closest("i[data-d]");
		if (!c) return;
		sfx.note(+c.dataset.l);
		heatInfo.textContent = t("contrib")(+c.dataset.n) + " · " + dateFmt().format(new Date(c.dataset.d + "T00:00:00")).toLowerCase();
	});
	heatGrid.addEventListener("mouseleave", () => { heatInfo.innerHTML = summary; });

	/* ---------- recent activity, straight from github ---------- */
	(function () {
		const feed = $("feed");
		const USER = "InlitX";
		const OWN = /^(InlitX|InlitxApps)\//i;
		const API = "https://api.github.com";
		const OCT = {
			commit: "M11.93 8.5a4.002 4.002 0 0 1-7.86 0H.75a.75.75 0 0 1 0-1.5h3.32a4.002 4.002 0 0 1 7.86 0h3.32a.75.75 0 0 1 0 1.5Zm-1.43-.75a2.5 2.5 0 1 0-5 0 2.5 2.5 0 0 0 5 0Z",
			issue: "M8 9.5a1.5 1.5 0 1 0 0-3 1.5 1.5 0 0 0 0 3ZM8 0a8 8 0 1 1 0 16A8 8 0 0 1 8 0ZM1.5 8a6.5 6.5 0 1 0 13 0 6.5 6.5 0 0 0-13 0Z",
			issueDone: "M11.28 6.78a.75.75 0 0 0-1.06-1.06L7.25 8.69 5.78 7.22a.75.75 0 0 0-1.06 1.06l2 2a.75.75 0 0 0 1.06 0l3.5-3.5ZM16 8A8 8 0 1 1 0 8a8 8 0 0 1 16 0Zm-1.5 0a6.5 6.5 0 1 0-13 0 6.5 6.5 0 0 0 13 0Z",
			pr: "M1.5 3.25a2.25 2.25 0 1 1 3 2.122v5.256a2.251 2.251 0 1 1-1.5 0V5.372A2.25 2.25 0 0 1 1.5 3.25Zm5.677-.177L9.573.677A.25.25 0 0 1 10 .854V2.5h1A2.5 2.5 0 0 1 13.5 5v5.628a2.251 2.251 0 1 1-1.5 0V5a1 1 0 0 0-1-1h-1v1.646a.25.25 0 0 1-.427.177L7.177 3.427a.25.25 0 0 1 0-.354ZM3.75 2.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm0 9.5a.75.75 0 1 0 0 1.5.75.75 0 0 0 0-1.5Zm8.25.75a.75.75 0 1 0 1.5 0 .75.75 0 0 0-1.5 0Z",
			merge: "M5.45 5.154A4.25 4.25 0 0 0 9.25 7.5h1.378a2.251 2.251 0 1 1 0 1.5H9.25A5.734 5.734 0 0 1 5 7.123v3.505a2.25 2.25 0 1 1-1.5 0V5.372a2.25 2.25 0 1 1 1.95-.218ZM4.25 13.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5Zm8.5-4.5a.75.75 0 1 0 0-1.5.75.75 0 0 0 0 1.5ZM5 3.25a.75.75 0 1 0 0 .005V3.25Z",
			comment: "M1 2.75C1 1.784 1.784 1 2.75 1h10.5c.966 0 1.75.784 1.75 1.75v7.5A1.75 1.75 0 0 1 13.25 12H9.06l-2.573 2.573A1.458 1.458 0 0 1 4 13.543V12H2.75A1.75 1.75 0 0 1 1 10.25Zm1.75-.25a.25.25 0 0 0-.25.25v7.5c0 .138.112.25.25.25h2a.75.75 0 0 1 .75.75v2.19l2.72-2.72a.749.749 0 0 1 .53-.22h4.5a.25.25 0 0 0 .25-.25v-7.5a.25.25 0 0 0-.25-.25Z",
			tag: "M1 7.775V2.75C1 1.784 1.784 1 2.75 1h5.025c.464 0 .91.184 1.238.513l6.25 6.25a1.75 1.75 0 0 1 0 2.474l-5.026 5.026a1.75 1.75 0 0 1-2.474 0l-6.25-6.25A1.752 1.752 0 0 1 1 7.775Zm1.5 0c0 .066.026.13.073.177l6.25 6.25a.25.25 0 0 0 .354 0l5.025-5.025a.25.25 0 0 0 0-.354l-6.25-6.25a.25.25 0 0 0-.177-.073H2.75a.25.25 0 0 0-.25.25ZM6 5a1 1 0 1 1 0 2 1 1 0 0 1 0-2Z",
			repo: "M2 2.5A2.5 2.5 0 0 1 4.5 0h8.75a.75.75 0 0 1 .75.75v12.5a.75.75 0 0 1-.75.75h-2.5a.75.75 0 0 1 0-1.5h1.75v-2h-8a1 1 0 0 0-.714 1.7.75.75 0 1 1-1.072 1.05A2.495 2.495 0 0 1 2 11.5Zm10.5-1h-8a1 1 0 0 0-1 1v6.708A2.486 2.486 0 0 1 4.5 9h8ZM5 12.25a.25.25 0 0 1 .25-.25h3.5a.25.25 0 0 1 .25.25v3.25a.25.25 0 0 1-.4.2l-1.45-1.087a.249.249 0 0 0-.3 0L5.4 15.7a.25.25 0 0 1-.4-.2Z",
		};
		const icon = (name, cls) => '<svg class="ev ' + cls + '" viewBox="0 0 16 16" aria-hidden="true"><path d="' + OCT[name] + '"/></svg>';
		const esc = (t) => String(t == null ? "" : t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
		const ago = (iso) => {
			const sec = (Date.now() - new Date(iso)) / 1000;
			if (sec < 3600) return t("ago")(Math.max(1, Math.round(sec / 60)), "m");
			if (sec < 86400) return t("ago")(Math.round(sec / 3600), "h");
			return t("ago")(Math.round(sec / 86400), "d");
		};
		const get = (url) => fetch(url).then((r) => (r.ok ? r.json() : null)).catch(() => null);
		const short = (t, n) => (t && t.length > n ? t.slice(0, n - 1) + "…" : t || "");

		/* turn one event into a row; null when it is noise */
		const plan = (e) => {
			const repo = e.repo.name, name = OWN.test(repo) ? repo.split("/")[1] : repo, p = e.payload || {};
			const gh = "https://github.com/" + repo;
			switch (e.type) {
				case "PushEvent":
					if (!p.head) return null;
					return { key: "push:" + p.head, at: e.created_at, repo: name, url: gh + "/commit/" + p.head, need: API + "/repos/" + repo + "/commits/" + p.head,
						fill: (c) => icon("commit", "commit") + "<span>" + esc(short(c && c.commit ? c.commit.message.split("\n")[0] : "pushed to " + name, 58)) + "</span>" };
				case "IssuesEvent": {
					const i = p.issue;
					if (!i || !["opened", "closed", "reopened"].includes(p.action)) return null;
					const done = p.action === "closed";
					return { key: "issue:" + repo + i.number + p.action, at: e.created_at, repo: name, url: gh + "/issues/" + i.number,
						fill: () => icon(done ? "issueDone" : "issue", done ? "done" : "open") + "<span>" + t(done ? "closed" : "opened") + " <b>#" + i.number + "</b> " + esc(short(i.title, 44)) + "</span>" };
				}
				case "IssueCommentEvent": {
					const i = p.issue;
					if (!i) return null;
					const isPr = !!i.pull_request;
					return { key: "comment:" + repo + i.number, at: e.created_at, repo: name, url: (p.comment && p.comment.html_url) || gh + (isPr ? "/pull/" : "/issues/") + i.number,
						fill: () => icon("comment", "") + "<span>" + t("replied") + " <b>#" + i.number + "</b> " + esc(short(i.title, 42)) + "</span>" };
				}
				case "PullRequestEvent": {
					const pr = p.pull_request || {};
					const n = pr.number || p.number;
					if (!n) return null;
					return { key: "pr:" + repo + n + p.action, at: e.created_at, repo: name, url: gh + "/pull/" + n, need: pr.title ? null : API + "/repos/" + repo + "/pulls/" + n,
						fill: (full) => {
							const x = full || pr;
							const merged = p.action === "merged" || !!(x.merged || x.merged_at);
							const state = p.action === "opened" || p.action === "reopened" ? "opened" : merged ? "merged" : "closed";
							const ic = state === "merged" ? icon("merge", "merged") : icon("pr", state === "opened" ? "open" : "closed");
							return ic + "<span>" + t(state) + " " + t("pr") + " <b>#" + n + "</b> " + esc(short(x.title, 42)) + "</span>";
						} };
				}
				case "ReleaseEvent": {
					const tag = p.release && p.release.tag_name;
					return { key: "rel:" + repo + tag, at: e.created_at, repo: name, url: (p.release && p.release.html_url) || gh + "/releases",
						fill: () => icon("tag", "open") + "<span>" + t("released") + " <b>" + esc(tag || t("aVersion")) + "</b></span>" };
				}
				case "CreateEvent":
					if (p.ref_type !== "repository") return null;
					return { key: "repo:" + repo, at: e.created_at, repo: name, url: gh, fill: () => icon("repo", "open") + "<span>" + t("newRepo") + "</span>" };
				default:
					return null;
			}
		};

		const none = () => { feed.hidden = true; };
		get(API + "/users/" + USER + "/events/public?per_page=100").then(async (events) => {
			if (!Array.isArray(events)) return none();
			events.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
			const rows = [];
			const seen = new Set();
			const kinds = {};
			for (const e of events) {
				const r = plan(e);
				if (!r || seen.has(r.key)) continue;
				const kind = r.key.split(":")[0];
				if ((kinds[kind] || 0) >= 2) continue;
				kinds[kind] = (kinds[kind] || 0) + 1;
				seen.add(r.key);
				rows.push(r);
				if (rows.length === 4) break;
			}
			if (!rows.length) return none();
			const details = await Promise.all(rows.map((r) => (r.need ? get(r.need) : null)));
			const render = () => {
				feed.innerHTML = rows.map((r, k) =>
					"<li>" + r.fill(details[k]) + '<span class="repo">' + esc(r.repo) + "</span><time>" + ago(r.at) + "</time>" +
					'<a href="' + esc(r.url) + '" target="_blank" rel="noopener" aria-label="open on github"></a></li>'
				).join("");
			};
			render();
			onLang.push(render);
			feed.hidden = false;
			const btn = $("feedToggle"), wrap = $("feedWrap");
			btn.hidden = false;
			btn.addEventListener("click", () => {
				const open = btn.getAttribute("aria-expanded") !== "true";
				btn.setAttribute("aria-expanded", String(open));
				wrap.classList.toggle("shut", !open);
			});
		});
	})();

	/* ---------- stars and downloads count up the first time you see them ---------- */
	(function () {
		const stats = [...document.querySelectorAll("#projects [data-stat]")];
		const list = $("projects");
		if (!stats.length || reduced || !("IntersectionObserver" in window)) return;
		const goal = stats.map((el) => {
			const m = el.textContent.trim().match(/^([\d.]+)(k?)$/);
			return m ? { v: parseFloat(m[1]), k: m[2], dec: m[1].includes(".") ? 1 : 0 } : null;
		});
		stats.forEach((el, i) => { if (goal[i]) el.textContent = "0"; });
		const io = new IntersectionObserver((es) => {
			if (!es.some((e) => e.isIntersecting)) return;
			io.disconnect();
			const t0 = performance.now(), dur = 1400;
			const step = (now) => {
				const p = Math.min(1, (now - t0) / dur), e = 1 - Math.pow(1 - p, 3);
				stats.forEach((el, i) => {
					const g = goal[i];
					if (g) el.textContent = (g.v * e).toFixed(p < 1 ? g.dec : g.dec) + g.k;
				});
				if (p < 1) requestAnimationFrame(step);
			};
			requestAnimationFrame(step);
		}, { threshold: 0.3 });
		io.observe(list);
	})();

	/* ---------- project preview that follows the cursor ---------- */
	const peek = $("peek");
	const peekImg = peek.querySelector("img");
	if (fine) {
		let x = 0, y = 0, tx = 0, ty = 0, raf = 0, active = false;
		const loop = () => {
			x += (tx - x) * 0.16;
			y += (ty - y) * 0.16;
			peek.style.transform = "translate(" + x.toFixed(1) + "px," + y.toFixed(1) + "px)";
			if (active || Math.abs(tx - x) > 0.5 || Math.abs(ty - y) > 0.5) raf = requestAnimationFrame(loop);
			else raf = 0;
		};
		const aim = (e) => {
			tx = e.clientX + 24;
			ty = e.clientY - peek.offsetHeight / 2;
			if (tx + peek.offsetWidth > window.innerWidth - 12) tx = e.clientX - peek.offsetWidth - 24;
		};
		document.querySelectorAll(".proj[data-peek]").forEach((el) => {
			el.addEventListener("mouseenter", (e) => {
				peekImg.src = el.dataset.peek;
				aim(e);
				if (!active) { x = tx; y = ty; }
				active = true;
				peek.classList.add("show");
				if (!raf) raf = requestAnimationFrame(loop);
			});
			el.addEventListener("mousemove", aim);
			el.addEventListener("mouseleave", () => {
				active = false;
				peek.classList.remove("show");
			});
		});
	}
})();
