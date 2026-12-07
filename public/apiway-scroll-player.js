// Apiway scroll player. Open source, MIT (owner, 2026-12-07: the player engine is an open-source lead magnet and the
// base of the scroll website template). The scenes it plays are made by Apiway Product Scroll; how a video is cut into
// a scene (lib/scroll-scenes/recipe.json and its cutter) stays on Apiway's server.
//
// Apiway scroll scene player — the engine. Minified into embed.js; the site only places
//   <div data-apiway-scene data-src="<scene folder URL>" data-speed="slow|normal|fast|<px per second>"
//        data-part="1,3-5" data-transition="dissolve|dark|wipe|card|zoom (one, or a list per join)"
//        data-stops="0:0.7,0.125:2.1,1:1.1"></div>
//   data-stops: places where the video STANDS while the page scrolls on — "<frame fraction 0..1>:<seconds of scroll>",
//   optionally "<step n>/<fraction>:<seconds>" (n counts the played steps from 1; without it, the first step). A site
//   puts its own layer over the video (cards, titles) and reads where the video is from el.apiwayScene.state
//   ({ p, step, f, stop, k }) on every frame and el.apiwayScene.stopAt(n) ({ top, len } in px of the page).
//   <script src="<…>/embed.js" async></script>
// A scene folder holds scene.json (steps with their frame counts and motion curves, the timeline of steps and
// transitions) and frames/<step key>/NNNN.webp. Everything about how it plays lives here, not on the site.
(function () {
  const SPEED = { slow: 900, normal: 600, fast: 350 };
  const LENIS = "https://unpkg.com/lenis@1.1.13/dist/lenis.min.js";
  let lenis = null;
  const scenes = [];

  const ease = (t) => t * t * (3 - 2 * t);
  // Softer at both ends than ease: no visible start or stop of the motion.
  const ease2 = (t) => t * t * t * (t * (6 * t - 15) + 10);
  const ok = (im) => im && (im.width && !("complete" in im) ? true : im.complete && im.naturalWidth);
  const W = (im) => im.naturalWidth || im.width, H = (im) => im.naturalHeight || im.height;

  function mount(el) {
    if (el.__apiwayScene) return;
    el.__apiwayScene = true;
    let src = el.getAttribute("data-src") || "";
    if (src && !src.endsWith("/")) src += "/";
    const sp = el.getAttribute("data-speed") || "normal";
    const partAttr = el.getAttribute("data-part") || "";
    const trAttr = el.getAttribute("data-transition") || "";
    const stopAttr = el.getAttribute("data-stops") || "";
    const s = { el, src, px: SPEED[sp] || Number(sp) || 600, data: null, imgs: [], total: 0, fit: el.getAttribute("data-fit") };
    el.style.position = "relative";
    el.innerHTML = '<div style="position:sticky;top:0;height:100vh;height:100svh;overflow:hidden;background:#0b0b0c"><canvas style="position:absolute;inset:0;width:100%;height:100%"></canvas></div>';
    s.cv = el.querySelector("canvas");
    s.ctx = s.cv.getContext("2d");
    s.setSpeed = (v) => { s.px = SPEED[v] || Number(v) || s.px; layout(s); };
    s.stopAt = (n) => (s.data && s.data.timeline ? stopAt(s, n) : null);
    // A smooth jump that goes through the page's one soft scroll when it runs.
    s.scrollTo = (y) => (lenis ? lenis.scrollTo(y) : scrollTo({ top: y, behavior: "smooth" }));
    el.apiwayScene = s;
    loader.pending++;
    fetch(src + "scene.json")
      .then((r) => r.json())
      .then((d) => {
        // The phone version of a published scene: a tall screen (or data-version="mobile") plays it.
        const ver = el.getAttribute("data-version");
        if (d.mobile && (ver === "mobile" || (ver !== "desktop" && innerHeight > innerWidth))) Object.assign(d, d.mobile);
        // Over the owner's views and nothing to pay them with: the first frame only, no scroll.
        if (d.poster) {
          const im = new Image();
          im.onload = () => { s.data = { fit: d.fit }; s.total = 0; el.style.height = "100vh"; const r = devicePixelRatio || 1; s.cv.width = Math.round(s.cv.clientWidth * r); s.cv.height = Math.round(s.cv.clientHeight * r); paint(s, im); };
          im.src = d.poster;
          return;
        }
        // Frame packs may live elsewhere (public storage); scene.json says where.
        if (d.base) s.fsrc = d.base.endsWith("/") ? d.base : d.base + "/";
        s.data = d;
        d.timeline = withStops(d, timelineOf(d, parts(partAttr, d.places.length)), stopAttr);
        // One kind for every transition when the site asks for it; a portal needs its window, so it stays only when kept.
        // data-transition: one effect for every join, or a list, one per join in order ("dissolve,zoom,,dark"; an empty
        // item keeps the scene's own). A portal needs the scene's window, so it is taken only where the scene has one.
        const trList = trAttr.split(",").map((x) => x.trim());
        let tn = 0;
        d.timeline.forEach((x) => {
          if (x.type !== "transition") return;
          const k = trList.length === 1 ? trList[0] : trList[tn];
          tn++;
          if (DRAW[k] && (k !== "portal" || x.rect)) x.kind = k;
        });
        const used = new Set(d.timeline.filter((x) => x.type !== "transition").map((x) => x.i));
        s.imgs = d.steps.map((st, i) => !used.has(i) || st.pack ? [] :
          Array.from({ length: st.frames }, () => {
            const im = new Image();
            im.decoding = "async";
            return im;
          }),
        );
        // Loading (owner, 2026-11-04: «скорость загрузки… мягкость скролла»). A pack is 40-60 MB of frames. They come in
        // byte ranges, LANES at a time: first a SKELETON of each step — every 8th frame, one small request each, so
        // the whole video scrolls within seconds — then the frames in between, in runs. A frame that has not come
        // yet shows the nearest one that has. The preloader waits only for the first skeleton frames of the first step.
        const first = d.timeline.find((x) => x.type === "step")?.i;
        // From far away every request waits 0.6-1.7 s before the first byte (Bali → Cloudflare, measured 2026-11-06), so
        // video comes in runs of GOPS_PER_REQ gops (~64 frames, ~1 MB) over LANES requests at once: 16-frame requests
        // over 6 lanes gave ~75 frames a second, fewer than a scroll asks for, and the picture stood, then jumped.
        const SKIP = 8, LANES = 10, GOPS_PER_REQ = 4;
        s.blobs = d.steps.map((st, i) => (used.has(i) ? new Array(st.frames).fill(null) : []));
        s.bmp = d.steps.map((st, i) => (used.has(i) ? new Array(st.frames).fill(null) : []));
        // The page opens on the very first frame; it comes alone, before the lanes split the line six ways.
        s.wantGate = first == null ? 0 : 1;
        if (first != null) loader.want += s.wantGate;
        s.first = first;
        const order = [...used].sort((a, b) => (a === first ? -1 : b === first ? 1 : a - b));
        const jobs = [];
        // The video pack (trial): one H.264 stream per step, a gop of frames per request, decoded in the browser.
        // Any step without it, a browser without VideoDecoder or data-format="frames" plays the webp frames.
        const canVideo = typeof VideoDecoder === "function" && el.getAttribute("data-format") !== "frames";
        s.video = d.steps.map((st) => !!(canVideo && st.vpack && st.codec && st.gop));
        s.gops = d.steps.map((st, i) => (s.video[i] ? new Array(Math.ceil(st.frames / st.gop)).fill(null) : []));
        // The preloader waits for the video of the first two parts (owner, 2026-11-06: «экран загрузки на пару
        // секунд»): scrolling before the pieces arrive stalled the picture. Capped by the preloader's own timeout.
        // Only the first PRE_SECONDS of each of those videos (owner, 2026-11-27, Living By Design: «3, 2, 1 — бум, старт»):
        // a whole tour in one 60 s video kept the countdown on «1» for its full 8 s and then opened on a still picture.
        const PRE_SECONDS = 6;
        const preGops = (i) => Math.min(s.gops[i].length, Math.ceil((d.steps[i].frames * Math.min(1, PRE_SECONDS / (d.steps[i].secs || PRE_SECONDS))) / d.steps[i].gop));
        s.pre = new Set();
        for (const i of order.filter((i) => s.video[i]).slice(0, 2)) for (let u = 0; u < preGops(i); u++) s.pre.add(i + ":" + u);
        loader.want += s.pre.size;
        // The countdown never waits for video (owner, 2026-11-27: «по умолчанию 3 секунды подождать и потом чтобы
        // включалось»): it runs its 3 s and the page opens; the video keeps loading while the person scrolls.
        const firstVideo = order.find((i) => s.video[i]);
        s.firstVideo = firstVideo;
        for (const i of order) {
          const st = d.steps[i];
          if (s.video[i]) {
            for (let u = 0; u < s.gops[i].length; u += GOPS_PER_REQ) {
              const n = Math.min(GOPS_PER_REQ, s.gops[i].length - u);
              jobs.push({ i, a: u * st.gop, b: Math.min(st.frames, (u + n) * st.gop), gop: u, n });
            }
            continue;
          }
          if (!st.pack) {
            // Old scene folders: one file per frame.
            s.imgs[i].forEach((im, k) => {
              const gate = i === first && k % SKIP === 0 && k / SKIP < s.wantGate;
              im.onload = () => { s.dirty = true; if (gate) loader.got(); };
              if (gate) im.onerror = loader.got;
              im.src = (s.fsrc || src) + "frames/" + st.key + "/" + String(k + 1).padStart(4, "0") + ".webp";
            });
            continue;
          }
          for (let k = 0; k < st.frames; k += SKIP) jobs.push({ i, a: k, b: k + 1 });
        }
        for (const i of order) {
          const st = d.steps[i];
          if (!st.pack) continue;
          if (s.video[i]) continue;
          for (let k = 0; k < st.frames; k += SKIP) if (k + 1 < Math.min(st.frames, k + SKIP)) jobs.push({ i, a: k + 1, b: Math.min(st.frames, k + SKIP) });
        }
        // The job nearest to the reader goes first: the step on screen, then the next ones; its skeleton before its
        // in-between frames; steps already passed last.
        const rank = new Map(order.map((i, n) => [i, n]));
        // Downloading never stops until the whole scene is in (owner, 2026-11-06: «мы не должны останавливаться,
        // пока не скачаем всё; вопрос — что качать когда»). Only the ORDER is decided, again for every piece: the
        // part on screen, then the parts ahead nearest first, then the parts already passed.
        // Each piece by when the reader will need it: seconds of scroll from the reader to the piece. Ahead counts as
        // is, behind three times over (a reader goes back less often), so the start of the next video is in before the
        // transition even while the current one is still loading its far end.
        const startOf = new Map();
        { let t = 0; d.timeline.forEach((x) => { if (x.type !== "transition" && !startOf.has(x.i)) startOf.set(x.i, t); t += len(x); }); }
        const next = () => {
          if (!jobs.length) return null;
          const here = s.pos ?? 0;
          let best = -1, bestScore = Infinity;
          for (let n = 0; n < jobs.length; n++) {
            const j = jobs[n], st = d.steps[j.i];
            const dist = (startOf.get(j.i) ?? 0) + (j.a / st.frames) * st.secs - here;
            const score = (dist >= -0.3 ? dist : -dist * 3) + (j.b - j.a === 1 || j.gop != null ? 0 : 0.5);
            if (score < bestScore) { bestScore = score; best = n; }
          }
          return best < 0 ? null : jobs.splice(best, 1)[0];
        };
        let active = 0;
        s.kick = () => { for (let n = active; n < LANES; n++) lane(); };
        // The video pack failed (no range, an unsupported stream): this step plays its webp frames instead.
        const toFrames = (i) => {
          if (!s.video[i]) return;
          s.video[i] = false;
          // Keep the frames already decoded on screen until the webp ones come (wiping them left a black screen).
          s.bmp[i].forEach((x, k) => { if (x === "…") s.bmp[i][k] = null; });
          const st = d.steps[i];
          for (let n = jobs.length - 1; n >= 0; n--) if (jobs[n].i === i) jobs.splice(n, 1);
          for (let k = 0; k < st.frames; k += SKIP) jobs.push({ i, a: k, b: k + 1 });
          for (let k = 0; k < st.frames; k += SKIP) if (k + 1 < Math.min(st.frames, k + SKIP)) jobs.push({ i, a: k + 1, b: Math.min(st.frames, k + SKIP) });
          for (let n = 0; n < LANES; n++) lane();
        };
        s.toFrames = toFrames;
        const laneOne = () => lane(1);
        const lane = async (only) => {
          active++;
          try { await laneRun(only); } finally { active--; }
        };
        const laneRun = async (only) => {
          for (let job, n = 0; (only ? n++ < only : true) && (job = next()); ) {
            const st = d.steps[job.i];
            if (job.gop != null) {
              try {
                const r = await fetch((s.fsrc || src) + "frames/" + st.key + ".h264", { headers: { Range: "bytes=" + st.vpack[job.a] + "-" + (st.vpack[job.b] - 1) } });
                if (r.status !== 206) throw new Error(String(r.status));
                const buf = new Uint8Array(await r.arrayBuffer()), base = st.vpack[job.a];
                for (let t = 0; t < (job.n || 1); t++) {
                  const u = job.gop + t, a = u * st.gop, b = Math.min(st.frames, (u + 1) * st.gop);
                  s.gops[job.i][u] = buf.slice(st.vpack[a] - base, st.vpack[b] - base);
                  if (s.pre.delete(job.i + ":" + u)) { if (job.i === s.firstVideo) loader.firstLeft--; loader.got(); }
                }
                s.dirty = true;
                if (job.i === first) warm(s, first, s.at || 0);
              } catch {
                // A dropped request (Wi-Fi, a timeout) is asked again; only a pack that keeps failing falls back to frames
                // (2026-11-30, Living By Design went black: one failed request switched the whole tour to frames).
                if ((job.tries = (job.tries || 0) + 1) < 4) { await new Promise((r) => setTimeout(r, 500 * job.tries)); jobs.push(job); continue; }
                for (let t = 0; t < (job.n || 1); t++) if (s.pre.delete(job.i + ":" + (job.gop + t))) { if (job.i === s.firstVideo) loader.firstLeft--; loader.got(); }
                toFrames(job.i);
              }
              continue;
            }
            if (s.blobs[job.i][job.a]) continue;
            try {
              const r = await fetch((s.fsrc || src) + "frames/" + st.key + ".bin", { headers: { Range: "bytes=" + st.pack[job.a] + "-" + (st.pack[job.b] - 1) } });
              if (!r.ok) throw new Error(String(r.status));
              // A server that ignores the range on a huge pack would send the whole of it to every request: refuse.
              if (r.status === 200 && Number(r.headers.get("content-length")) > 64e6) { r.body?.cancel(); throw new Error("no range"); }
              const buf = await r.arrayBuffer();
              // A server without ranges sends the whole pack: every frame of the step at once.
              const all = r.status === 200;
              const base = all ? 0 : st.pack[job.a];
              for (let k = all ? 0 : job.a; k < (all ? st.frames : job.b); k++)
                if (!s.blobs[job.i][k]) s.blobs[job.i][k] = new Blob([buf.slice(st.pack[k] - base, st.pack[k + 1] - base)], { type: "image/webp" });
              s.dirty = true;
              if (job.i === first) warm(s, first, s.at || 0);

            } catch {
              if (job.i === first && job.a % SKIP === 0 && job.a / SKIP < s.wantGate) loader.got();
            }
          }
        };
        (async () => {
          if (jobs[0] && jobs[0].i === first && jobs[0].a === 0) await (async () => { const j0 = jobs.splice(0, 1); jobs.unshift(...j0); await laneOne(); })();
          for (let n = 0; n < LANES; n++) lane();
        })();
        s.total = d.timeline.reduce((a, x) => a + len(x), 0);
        layout(s);
        // The first frame as one small picture (scene.json `cover`): the page opens on it at once and the preloader
        // does not wait for the first video piece; the real frame replaces it when decoded.
        if (d.cover) loader.cover(d.cover);
        if (d.cover) {
          const im = new Image();
          im.onload = () => {
            if (!s.shown?.size) paint(s, im);
            if (!s.gated?.[0]) { (s.gated ||= {})[0] = 1; loader.got(); }
          };
          im.src = d.cover;
        }
        el.dispatchEvent(new CustomEvent("apiway-scene-ready"));
      })
      .finally(() => {
        loader.pending--;
        if (!loader.pending && loader.have >= loader.want) loader.finish();
      });
    scenes.push(s);
  }

  // One page-wide preloader: the page waits for every frame, then scrolls smoothly (owner, 2026-11-03: «2-3 секунды
  // сайт должен грузиться и потом всё прогружается»). A safety timeout never leaves the page locked.
  let LOADER_MS = 3000, LOADER_MAX_MS = 8000;
  const INTROS = ["cover", "dark", "none"];
  const loader = {
    want: 0, have: 0, pending: 0, el: null, bar: null, num: null, done: false, firstLeft: 0,
    // The intro — a few seconds the video uses to load (owner, 2026-11-06: «разные трюки загрузки, чтобы получить
    // пару секунд»). Set on the first scene block; new tricks join INTROS:
    //   data-intro="cover" (default: the first frame blurred + 3-2-1, then the title) | "dark" (plain dark loader) | "none"
    //   data-intro-seconds="3"   data-title="…" (shown after the countdown)
    show() {
      if (loader.el) return;
      const host = document.querySelector("[data-apiway-scene]");
      const want = host?.getAttribute("data-intro") || "cover";
      const intro = INTROS.includes(want) ? want : "cover";
      const secs = Math.min(10, Math.max(1, Number(host?.getAttribute("data-intro-seconds")) || 3));
      LOADER_MS = secs * 1000;
      LOADER_MAX_MS = Math.max(LOADER_MS + 5000, 8000);
      loader.title = host?.getAttribute("data-title") || "";
      if (intro === "none") return;
      const o = document.createElement("div");
      o.style.cssText = "position:fixed;inset:0;z-index:2147483647;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:14px;background:#0b0b0c;color:#f2efe6;font:500 13px/1 system-ui,sans-serif;letter-spacing:.08em;transition:opacity .6s;overflow:hidden";
      o.innerHTML = '<div data-cv style="position:absolute;inset:-40px;background:center/cover no-repeat;filter:blur(18px) brightness(.7);transform:scale(1.08);opacity:0;transition:opacity .6s"></div>' +
        '<div data-n style="position:relative;font-size:' + (intro === "cover" ? "64px" : "28px") + ';font-weight:600;letter-spacing:0;transition:opacity .4s">' + secs + '</div>' +
        '<div data-bw style="position:relative;width:160px;height:2px;background:rgba(255,255,255,.2);overflow:hidden;transition:opacity .4s"><div data-b style="height:100%;width:0;background:#f2efe6"></div></div>' +
        // Said in words (owner, 2026-11-07: «3, „загружаю", бум — пошло»): the wait reads as loading, never as a freeze.
        '<div data-l style="position:relative;font-size:13px;letter-spacing:.12em;text-transform:uppercase;opacity:.75;transition:opacity .4s">' + (/^ru/i.test(document.documentElement.lang || navigator.language || "") ? "Загружаю" : "Loading") + '</div>' +
        '<div data-t style="position:absolute;left:24px;right:24px;text-align:center;font:600 clamp(28px,5vw,64px)/1.1 system-ui,sans-serif;letter-spacing:-.01em;opacity:0;transform:translateY(12px);transition:opacity .7s,transform .7s"></div>';
      document.body.appendChild(o);
      document.documentElement.style.overflow = "hidden";
      loader.el = o; loader.bar = o.querySelector("[data-b]"); loader.num = o.querySelector("[data-n]"); loader.cv = intro === "cover" ? o.querySelector("[data-cv]") : null;
      loader.t0 = performance.now();
      loader.bar.style.transition = "width " + secs + "s linear";
      requestAnimationFrame(() => requestAnimationFrame(() => { loader.bar.style.width = "100%"; }));
      for (let n = 1; n < secs; n++) setTimeout(() => { if (!loader.done) loader.num.textContent = String(secs - n); }, n * 1000);
      setTimeout(loader.finish, LOADER_MS);
      setTimeout(() => loader.finish(true), LOADER_MAX_MS);
    },
    // The first frame behind the countdown, blurred (scene.json `cover`).
    cover(url) {
      if (!loader.cv || loader.done) return;
      const im = new Image();
      im.onload = () => { loader.cv.style.backgroundImage = 'url("' + url + '")'; loader.cv.style.opacity = "1"; };
      im.src = url;
    },
    paint() {},
    got() {
      loader.have++;
      if (loader.want) loader.paint(loader.have / loader.want);
      if (!loader.pending && loader.have >= loader.want) loader.finish();
    },
    finish(force) {
      if (loader.done || !loader.el) return;
      if (performance.now() - loader.t0 < LOADER_MS - 20) return;
      // The first video still loading: look again shortly (the countdown stays on «1»).
      if (!force && loader.firstLeft > 0) { setTimeout(loader.finish, 150); return; }
      loader.done = true;
      const open = () => {
        document.documentElement.style.overflow = "";
        scrollTo(0, 0);
        loader.el.style.opacity = "0";
        setTimeout(() => loader.el.remove(), 650);
      };
      // The title, when set: the countdown gives way to it, it stays a moment, then the page opens.
      const t = loader.el.querySelector("[data-t]");
      if (loader.title && t) {
        t.textContent = loader.title;
        loader.num.style.opacity = "0";
        loader.el.querySelector("[data-bw]").style.opacity = "0";
        loader.el.querySelector("[data-l]").style.opacity = "0";
        requestAnimationFrame(() => { t.style.opacity = "1"; t.style.transform = "none"; });
        setTimeout(open, 1400);
      } else open();
    },
  };

  // "2" | "3-4" | "1,3" → place indexes (0-based); empty → all.
  function parts(attr, n) {
    const out = [];
    String(attr).split(",").forEach((bit) => {
      const m = bit.trim().match(/^(\d+)(?:-(\d+))?$/);
      if (!m) return;
      for (let k = +m[1]; k <= +(m[2] || m[1]); k++) if (k >= 1 && k <= n && !out.includes(k - 1)) out.push(k - 1);
    });
    // In the order given ("3,1,5" plays 3, then 1, then 5): a site may reorder the places.
    return out.length ? out : Array.from({ length: n }, (_, k) => k);
  }
  // Steps of the chosen places in order; between two neighbouring places their own transition, between places
  // that are not neighbours a plain dissolve.
  function timelineOf(d, chosen) {
    const tl = [];
    chosen.forEach((pi, n) => {
      if (n) {
        const prev = chosen[n - 1];
        const t = pi === prev + 1 && d.transitions[prev] ? d.transitions[prev] : { kind: "dissolve", seconds: 1.6 };
        tl.push({ type: "transition", kind: t.kind, rect: t.rect || null, seconds: t.seconds || 1.6 });
      }
      d.places[pi].steps.forEach((i) => tl.push({ type: "step", i, secs: d.steps[i].secs }));
    });
    return tl;
  }

  const len = (x) => (x.type === "step" ? x.secs : x.seconds);

  // Stops (data-stops): a step is cut into pieces at each stop, and between them a "hold" — the frame stands while the
  // page scrolls on. The pieces keep the step's motion curve: a piece covers [u0, u1] of it and takes its share of
  // the step's scroll, so the speed between stops is the recipe's, not the site's.
  function withStops(d, tl, attr) {
    const list = attr.split(",").map((x) => x.trim()).filter(Boolean).map((x, n) => {
      const m = /^(?:(\d+)\/)?([\d.]+):([\d.]+)$/.exec(x);
      return m ? { step: m[1] ? Number(m[1]) - 1 : 0, f: Math.min(1, Math.max(0, Number(m[2]))), sec: Number(m[3]), n } : null;
    }).filter(Boolean);
    if (!list.length) return tl;
    const out = [];
    let sn = -1;
    for (const x of tl) {
      if (x.type !== "step") { out.push(x); continue; }
      sn++;
      const mine = list.filter((t) => t.step === sn).sort((a, b) => a.f - b.f);
      if (!mine.length) { out.push(x); continue; }
      const st = d.steps[x.i], uOf = (f) => st.curve[Math.round(f * (st.frames - 1))] ?? f;
      let u0 = 0;
      for (const t of mine) {
        const u = uOf(t.f);
        if (u > u0) out.push({ type: "step", i: x.i, secs: x.secs * (u - u0), u0, u1: u, full: x.secs });
        if (t.sec > 0) out.push({ type: "hold", i: x.i, u, seconds: t.sec, stop: t.n });
        u0 = u;
      }
      if (u0 < 1) out.push({ type: "step", i: x.i, secs: x.secs * (1 - u0), u0, u1: 1, full: x.secs });
    }
    return out;
  }
  // The scroll place of stop n (as listed in data-stops), in px from the top of the page.
  function stopAt(s, n) {
    let t = 0;
    for (const x of s.data.timeline) {
      if (x.type === "hold" && x.stop === n) {
        const top = s.el.getBoundingClientRect().top + scrollY;
        return { top: top + t * s.px, len: x.seconds * s.px };
      }
      t += len(x);
    }
    return null;
  }

  // Decoded frames around where the reader is (owner: «мягкость скролла»): a frame drawn straight from a compressed
  // file is decoded in the middle of the scroll and the picture stalls. Bitmaps are made ahead of the reader, the far
  // ones are closed so a long scene does not eat the memory.
  const AHEAD = 30, BEHIND = 10;
  // pre: a look-ahead for a part not on screen yet — it only ADDS frames. Two calls for one part at different places
  // (the look-ahead at the start, the drawing at the frame on screen) used to evict each other's frames every animation
  // frame: decoded, thrown away, the picture jumping to whatever was left (2026-11-06, «ужасные прыжки на переходах»).
  function warm(s, i, k0, pre) {
    if (s.video && s.video[i]) return warmVideo(s, i, k0, pre);
    const blobs = s.blobs && s.blobs[i];
    if (!blobs || !blobs.length) return;
    const bm = s.bmp[i];
    for (let k = 0; k < blobs.length; k++) {
      const near = k >= k0 - BEHIND && k <= k0 + AHEAD;
      if (near && blobs[k] && !bm[k]) {
        bm[k] = "…";
        createImageBitmap(blobs[k]).then((b) => {
          const gate = i === s.first && k % 8 === 0 && k / 8 < s.wantGate;
          if (!s.maxW) { s.maxW = b.width; layout(s); }
          if (bm[k] !== "…") { b.close(); return; }
          bm[k] = b;
          s.dirty = true;
          if (gate && !s.gated?.[k]) { (s.gated ||= {})[k] = 1; loader.got(); }
        }, () => { bm[k] = null; });
      } else if (!near && bm[k] && bm[k] !== "…" && !s.shown?.has(bm[k])) {
        bm[k].close();
        bm[k] = null;
      } else if (!near && bm[k] === "…") bm[k] = null;
    }
    // The skeleton frames of the first step stay decoded: the gate counts them.
    if (i === s.first) for (let k = 0; k < Math.min(blobs.length, s.wantGate * 8); k += 8) if (blobs[k] && !bm[k]) { bm[k] = "…"; const kk = k; createImageBitmap(blobs[kk]).then((b) => { if (bm[kk] !== "…") return b.close(); bm[kk] = b; s.dirty = true; if (!s.gated?.[kk]) { (s.gated ||= {})[kk] = 1; loader.got(); } }); }
  }
  // Video steps: decode the gops around the reader (a gop is a key frame and its followers, decoded in order), keep
  // bitmaps in the same window as the webp frames. One decoder per step, its gops one after another.
  // Video steps (2026-11-05, an 8 GB laptop fell twice): ONE decoder for the whole scene, its gops decoded one after
  // another in one queue — hardware decoders are few, and one per step left the extra ones hung. A decoded 1080p frame
  // is 8 MB, so only a narrow window of frames around the reader is kept, drawn at the canvas size, and a gop's frames
  // outside the window are dropped as soon as they come out. Queued work for a part the reader left is skipped.
  // The window looks the way the reader scrolls (2026-11-06: 12 frames ahead was less than one wheel notch, the
  // picture caught on every notch): 28 frames that way, 6 the other, about 270 MB of 1080p frames.
  const V_AHEAD = 28, V_BEHIND = 6;
  function warmVideo(s, i, k0, pre) {
    const st = s.data.steps[i], bm = s.bmp[i], g = st.gop;
    s.lastK ||= [];
    if (!pre && s.lastK[i] != null && k0 !== s.lastK[i]) (s.dirK ||= [])[i] = k0 > s.lastK[i] ? 1 : -1;
    if (!pre) s.lastK[i] = k0;
    const back = !pre && (s.dirK && s.dirK[i]) === -1;
    const lo = k0 - (back ? V_AHEAD : V_BEHIND), hi = k0 + (back ? V_BEHIND : V_AHEAD);
    const near = (k) => k >= lo && k <= hi;
    for (let k = 0; !pre && k < bm.length; k++) {
      if (!near(k) && bm[k] && bm[k] !== "…" && !s.shown?.has(bm[k])) { bm[k].close(); bm[k] = null; }
      else if (!near(k) && bm[k] === "…") bm[k] = null;
    }
    // Nearest gop first, so the frame on screen is decoded before the ones further on.
    const gops = [];
    for (let u = Math.max(0, Math.floor(lo / g)); u <= Math.min(s.gops[i].length - 1, Math.floor(hi / g)); u++) gops.push(u);
    gops.sort((x, y) => Math.abs(x * g + g / 2 - k0) - Math.abs(y * g + g / 2 - k0));
    for (const u of gops) {
      const a = u * g, b = Math.min(st.frames, a + g);
      const want = [];
      for (let k = a; k < b; k++) if (near(k) && !bm[k]) want.push(k);
      if (!s.gops[i][u] || !want.length) continue;
      for (const k of want) bm[k] = "…";
      const bytes = s.gops[i][u];
      const job = async () => {
        if (!want.some((k) => bm[k] === "…")) return;
        const dec = decoderOf(s, st.codec);
        // Timestamps carry the step and the frame: i * 1e9 + k * 1000 microseconds.
        for (let k = a; k < b; k++)
          dec.decode(new EncodedVideoChunk({ type: k === a ? "key" : "delta", timestamp: i * 1e9 + k * 1000, data: bytes.subarray(st.vpack[k] - st.vpack[a], st.vpack[k + 1] - st.vpack[a]) }));
        // A decoder that never answers must not stall the scene for good: after 3 s it is replaced and the frames are
        // asked for again.
        let timer;
        const hung = await Promise.race([dec.flush().then(() => false, () => true), new Promise((r) => (timer = setTimeout(() => r(true), 3000)))]);
        clearTimeout(timer);
        if (hung) { closeDec(s); for (const k of want) if (bm[k] === "…") bm[k] = null; s.dirty = true; }
      };
      s.decQ = (s.decQ || Promise.resolve()).then(job).catch(() => { closeDec(s); for (const k of want) if (bm[k] === "…") bm[k] = null; });
    }
  }
  function decoderOf(s, codec) {
    if (s.dec && s.dec.state === "configured" && s.decCodec === codec) return s.dec;
    closeDec(s);
    s.decCodec = codec;
    s.dec = new VideoDecoder({
      output: (f) => {
        const i = Math.floor(f.timestamp / 1e9), k = Math.round((f.timestamp % 1e9) / 1000), bm = s.bmp[i];
        if (!s.maxW) { s.maxW = f.displayWidth; layout(s); }
        // A COPY of the frame at the canvas size, and the frame released at once: a bitmap made straight from a
        // VideoFrame keeps the decoder's own buffer, and after a dozen of them the decoder has nowhere to write.
        let copy = null;
        if (bm && bm[k] === "…") {
          try {
            const w = Math.min(f.displayWidth, s.cv.width || f.displayWidth), h = Math.round((f.displayHeight * w) / f.displayWidth);
            const oc = new OffscreenCanvas(w, h);
            oc.getContext("2d").drawImage(f, 0, 0, w, h);
            copy = oc.transferToImageBitmap();
          } catch {}
        }
        f.close();
        if (!copy) return;
        if (bm[k] !== "…") return copy.close();
        bm[k] = copy;
        s.dirty = true;
        if (i === s.first && k === 0 && !s.gated?.[0]) { (s.gated ||= {})[0] = 1; loader.got(); }
      },
      error: () => closeDec(s),
    });
    s.dec.configure({ codec, optimizeForLatency: true });
    return s.dec;
  }
  function closeDec(s) {
    const d = s.dec;
    s.dec = null;
    try { if (d && d.state !== "closed") d.close(); } catch {}
  }

  // The picture for frame k of step i: its bitmap, else the nearest ready one (an Image for old folders).
  function pic(s, i, k) {
    const bm = s.bmp && s.bmp[i];
    // Bitmaps only for packed steps; an old folder (one file per frame) plays its Images.
    if (bm && bm.length && s.data.steps[i].pack) {
      const good = (x) => x && x !== "…";
      for (let d = 0; d < bm.length; d++) {
        if (good(bm[k - d])) return bm[k - d];
        if (good(bm[k + d])) return bm[k + d];
      }
      return null;
    }
    const list = s.imgs[i];
    while (k > 0 && !ok(list[k])) k--;
    return list[k];
  }

  function layout(s) {
    if (!s.total) return;
    s.el.style.height = Math.round(s.px * s.total) + innerHeight + "px";
    // Never larger than the frames themselves: a bigger canvas only costs time on every draw (2026-11-06: a canvas at
    // the full retina size made scrolling stall).
    const r = Math.min(devicePixelRatio || 1, s.maxW ? Math.max(1, s.maxW / s.cv.clientWidth) : 4);
    s.cv.width = Math.round(s.cv.clientWidth * r);
    s.cv.height = Math.round(s.cv.clientHeight * r);
    s.dirty = true;
  }

  // Cover-fit; z zooms with (cx, cy) of the picture at the screen centre.
  function paint(s, im, o) {
    if (!ok(im)) return;
    (s.shownNow ||= new Set()).add(im);
    o = o || {};
    const c = s.cv, z = o.z || 1, cx = o.cx == null ? 0.5 : o.cx, cy = o.cy == null ? 0.5 : o.cy;
    // "contain" (a whole figure must stay in sight, e.g. clothes) — the rest is the scene's own background.
    // data-fit on the block wins over the scene's own (a portrait frame on a site wants "cover").
    const fit = (s.fit || s.data.fit) === "contain" ? Math.min : Math.max;
    const sc = fit(c.width / W(im), c.height / H(im)) * z;
    const w = W(im) * sc, h = H(im) * sc;
    s.ctx.save();
    s.ctx.imageSmoothingEnabled = true;
    s.ctx.imageSmoothingQuality = "high";
    if (o.clipW != null && o.clipW < 1) { s.ctx.beginPath(); s.ctx.rect(0, 0, c.width * o.clipW, c.height); s.ctx.clip(); }
    s.ctx.globalAlpha = o.a == null ? 1 : o.a;
    // Keep the picture covering the screen while it zooms toward a point near its edge (no black band).
    const pan = (view, size, at) => (size <= view ? (view - size) / 2 : Math.min(0, Math.max(view - size, view / 2 - at * size)));
    const x = pan(c.width, w, cx);
    const y = pan(c.height, h, cy) + (o.dy || 0);
    s.ctx.drawImage(im, x, y, w, h);
    s.ctx.restore();
  }

  // A step at progress u along its motion curve: the nearest frame, drawn alone. Blending two neighbours put a
  // double image on every moving edge (a turning figure, hair) and read as a blurred video.
  // The frame of step i at progress u along its motion curve.
  function frameAt(s, i, u) {
    const curve = s.data.steps[i].curve;
    let k = 0;
    while (k < curve.length - 2 && curve[k + 1] <= u) k++;
    if (curve[k + 1] > curve[k] && (u - curve[k]) / (curve[k + 1] - curve[k]) > 0.5) k++;
    return k;
  }

  // Transitions overlap the videos (owner, 2026-11-06: «на стыке оно стопорится, как ступень»): a transition used to
  // blend the last frame of one video with the first of the next, both still, and the camera stood for the whole
  // fade. Now the last part of the outgoing video keeps playing while it fades out and the first part of the next
  // already plays while it fades in — the same total scroll, motion never stops. Up to 40% of a video overlaps.
  const ov = (tr, secs) => (tr && tr.type === "transition" ? Math.min(tr.seconds, secs * 0.4) / secs : 0);
  // Progress along the video of step segment j, `at` seconds into the segment.
  function stepU(tl, j, at) {
    const seg = tl[j], full = seg.full || seg.secs, a = ov(tl[j - 1], full), b = ov(tl[j + 1], full);
    const u0 = seg.u0 ? seg.u0 : a, u1 = seg.u1 != null && seg.u1 < 1 ? seg.u1 : 1 - b;
    return u0 + Math.min(1, at / seg.secs) * (u1 - u0);
  }

  function stepAt(s, i, u, o) {
    const k = frameAt(s, i, u);
    if (i === s.first) s.at = k;
    warm(s, i, k);
    paint(s, pic(s, i, k), o);
  }

  const DRAW = {
    dissolve: (s, A, B, t) => { A(); B({ a: ease(t) }); },
    dark: (s, A, B, t) => (t < 0.5 ? A({ a: 1 - ease(t * 2) }) : B({ a: ease((t - 0.5) * 2) })),
    wipe: (s, A, B, t) => { A(); B({ clipW: ease(t) }); },
    card: (s, A, B, t) => { B(); A({ dy: -ease(t) * s.cv.height }); },
    zoom: (s, A, B, t) => {
      const k = ease2(t);
      A({ z: Math.pow(1.35, k), a: 1 - k });
      B({ z: Math.pow(1.12, 1 - k), a: k });
    },
    // Through a real window / opening: the zoom grows evenly to the eye (scale in log space), keeps going while the
    // next place fades in over it, and the next place settles from a slight zoom — no hard cut, no sudden speed-up.
    portal: (s, A, B, t, r) => {
      const cx = (r[0] + r[2]) / 2, cy = (r[1] + r[3]) / 2, fill = Math.min(1 / (r[2] - r[0]), 1 / (r[3] - r[1]));
      const k = ease2(t), move = ease2(Math.min(1, t / 0.6));
      A({ z: Math.pow(fill * 1.25, k), cx: 0.5 + (cx - 0.5) * move, cy: 0.5 + (cy - 0.5) * move, a: 1 - ease2(Math.max(0, (t - 0.45) / 0.5)) });
      const f = ease2(Math.max(0, (t - 0.4) / 0.6));
      if (f > 0) B({ z: Math.pow(1.18, 1 - f), a: f });
    },
  };

  function frame(s) {
    if (!s.data || !s.total) return;
    const rect = s.el.getBoundingClientRect(), span = rect.height - innerHeight;
    const p = span > 0 ? Math.min(1, Math.max(0, -rect.top / span)) : 0;
    if (rect.bottom < 0 || rect.top > innerHeight) return;
    const tl = s.data.timeline, ctx = s.ctx;
    let at = p * s.total, j = 0;
    s.pos = at;
    while (j < tl.length - 1 && at > len(tl[j])) at -= len(tl[j++]);
    const seg = tl[j];
    const still = seg.type !== "transition";
    const uNow = seg.type === "hold" ? seg.u : seg.type === "step" ? stepU(tl, j, at) : 0;
    // Where the video is, for the site's own layer (cards, titles): read on every animation frame.
    if (still) {
      const st = s.data.steps[seg.i];
      s.state = { p, step: seg.i, f: st.frames > 1 ? frameAt(s, seg.i, uNow) / (st.frames - 1) : 0, stop: seg.type === "hold" ? seg.stop : -1, k: seg.type === "hold" ? Math.min(1, at / seg.seconds) : 0 };
    } else s.state = { ...(s.state || {}), p, stop: -1, k: 0 };
    const was = s.curStep;
    s.curStep = still ? seg.i : tl[j + 1]?.i;
    if (s.curStep !== was && s.kick) s.kick();
    // A part whose frames have not arrived yet keeps the last picture on screen — a black screen reads as broken.
    // Keep decoded only the steps around the reader (this one, the one before, the next): the rest are closed.
    if (s.bmp) {
      const near = new Set([tl[j - 1], seg, tl[j + 1], tl[j + 2]].filter((x) => x && x.type !== "transition").map((x) => x.i));
      s.bmp.forEach((bm, i) => {
        if (near.has(i) || i === s.first && p < 0.02) return;
        bm.forEach((b, k) => { if (b && b !== "…" && !s.shown?.has(b)) { b.close(); bm[k] = null; } else if (b === "…") bm[k] = null; });
      });
      const ahead = [tl[j + 1], tl[j + 2]].find((x) => x && x.type !== "transition" && x.i !== seg.i);
      if (ahead) warm(s, ahead.i, 0, true);
    }
    const has = (i) => (s.bmp && s.bmp[i] && s.bmp[i].some((x) => x && x !== "…")) || (s.imgs[i] && s.imgs[i].some(ok));
    if (still ? !has(seg.i) : !has(tl[j - 1].i) && !has(tl[j + 1].i)) {
      if (still) warm(s, seg.i, frameAt(s, seg.i, uNow));
      return;
    }
    // Never clear the screen for a frame that is not decoded yet: the last picture stays until its replacement is
    // ready (a dark flash between frames read as a broken video — owner, 2026-11-05).
    if (still) {
      const k = frameAt(s, seg.i, uNow);
      warm(s, seg.i, k);
      if (!pic(s, seg.i, k)) return;
    } else {
      const prev = tl[j - 1].i, next = tl[j + 1].i;
      const t = Math.min(1, at / seg.seconds);
      const kA = frameAt(s, prev, 1 - ov(seg, s.data.steps[prev].secs) * (1 - t)), kB = frameAt(s, next, ov(seg, s.data.steps[next].secs) * t);
      warm(s, prev, kA);
      warm(s, next, kB);
      if (!pic(s, prev, kA) && !pic(s, next, kB)) return;
    }
    // Draw only when something changed: the scroll moved, a frame arrived, the size changed.
    const key = p.toFixed(5);
    if (key === s.lastKey && !s.dirty) return;
    s.lastKey = key;
    s.dirty = false;
    s.shownNow = new Set();
    ctx.fillStyle = s.data.bg || "#0b0b0c";
    ctx.fillRect(0, 0, s.cv.width, s.cv.height);
    if (still) stepAt(s, seg.i, uNow);
    else {
      const prev = tl[j - 1].i, next = tl[j + 1].i;
      const hasB = !!pic(s, next, 0), hasA = !!pic(s, prev, s.data.steps[prev].frames - 1);
      const t = Math.min(1, at / seg.seconds), sp = s.data.steps[prev], sn = s.data.steps[next];
      const uA = 1 - ov(seg, sp.secs) * (1 - t), uB = ov(seg, sn.secs) * t;
      if (hasA && hasB) (DRAW[seg.kind] || DRAW.dissolve)(s, (o) => stepAt(s, prev, uA, o), (o) => stepAt(s, next, uB, o), t, seg.rect);
      else stepAt(s, hasA ? prev : next, hasA ? 1 : 0);
    }
    s.shown = s.shownNow;
    s.el.dispatchEvent(new CustomEvent("apiway-scene-progress", { detail: p }));
  }

  function loop(time) {
    if (lenis) lenis.raf(time);
    scenes.forEach(frame);
    requestAnimationFrame(loop);
  }

  function smooth() {
    // One soft scroll for the page (a wheel, a trackpad and a phone feel the same); opt out with data-smooth="0".
    if (document.querySelector("[data-apiway-scene][data-smooth='0']")) return;
    const start = () => { if (!lenis && window.Lenis) lenis = new window.Lenis({ duration: 1.1, easing: (t) => 1 - Math.pow(1 - t, 3) }); };
    if (window.Lenis) return start();
    const sc = document.createElement("script");
    sc.src = LENIS;
    sc.onload = start;
    document.head.appendChild(sc);
  }

  function boot() {
    if (document.querySelector("[data-apiway-scene]")) loader.show();
    document.querySelectorAll("[data-apiway-scene]").forEach(mount);
    if (scenes.length) document.documentElement.style.overscrollBehavior = "none";
    smooth();
    addEventListener("resize", () => scenes.forEach(layout));
    requestAnimationFrame(loop);
  }
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
})();
