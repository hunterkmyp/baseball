/* 야구 감독 — 소리와 해설 (voice)
 * v0.34: 3D 중계 화면 안에 있던 소리 · 캐스터 · 해설위원을 따로 빼서 2D 중계판과 함께 씀.
 * window.BBCast.create(E, ctx) → { snd, cmt }.  ctx = { cap: 자막 칸, speed(): 관전 빠르기, env(): "day"|"night"|"rain", pitch(): { name, kmh } }
 */
(function () {
"use strict";
// ===== 웹용 AI 음성: Supertonic 을 이 브라우저 안에서 돌림 (서버 · 열쇠 없음) =====
//   모델: Supertone Inc., BigScience Open RAIL-M 사용권 (사람이 아니라 기계가 만든 음성임을 화면에 밝힘). 코드 예제: MIT.
//   사용자가 「받기」를 눌러야만 내려받고, 받은 파일은 이 브라우저(IndexedDB)에 두고 다시 씀. 본 프로그램 안에서는 쓰지 않음.
window.BBVoiceAI = window.BBVoiceAI || (() => {
    const HF = "https://huggingface.co/supertone-oss-archive/", ORT = "https://cdn.jsdelivr.net/npm/onnxruntime-web@1.23.2/dist/";
    const PACK = { full: { name: "Supertonic 3", mb: 400, base: HF + "supertonic-3/resolve/aafc6e32416a594460b32413efc49d7fe4ce6d46/", big: { duration_predictor: 3700147, text_encoder: 36416150, vector_estimator: 256534781, vocoder: 101424195 } },
        lite: { name: "Supertonic 2", mb: 270, base: HF + "supertonic-2/resolve/7edbcd0bba8cd579100a353a9e0b2b49cad7c875/", big: { duration_predictor: 1521526, text_encoder: 27431318, vector_estimator: 132471364, vocoder: 101405066 } } };
    const VOICES = ["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"], KEY = "game.baseball.aivoice";
    let st = "none", msg = "", prog = 0, pack = "", worker = null, seq = 0, wait = new Map(), queue = [], busy = false, rtf = 0, engine = "", abort = null; const cbs = [];
    const allowed = !window.totalLocal && typeof Worker !== "undefined" && typeof WebAssembly !== "undefined" && !!window.indexedDB;
    const tell = (s, m) => { st = s; if (m !== undefined) msg = m; cbs.forEach((f) => { try { f(); } catch (e) { } }); };
    const db = () => new Promise((ok, no) => { const r = indexedDB.open("bb-aivoice", 1); r.onupgradeneeded = () => r.result.createObjectStore("f"); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
    const tx = async (mode, f) => { const d = await db(); try { return await new Promise((ok, no) => { const t = d.transaction("f", mode), q = f(t.objectStore("f")); t.oncomplete = () => ok(q && q.result); t.onerror = t.onabort = () => no(t.error || new Error("저장 실패")); }); } finally { d.close(); } };
    // 파일 하나: 저장해 둔 것이 있으면 그것을, 없으면 받아서 저장
    async function file(key, url, size, on) {
        let b = await tx("readonly", (s) => s.get(key)).catch(() => null); if (b && (!size || b.size === size)) { on(b.size); return b; }
        const r = await fetch(url, { signal: abort.signal, credentials: "omit", referrerPolicy: "no-referrer" }); if (!r.ok) throw new Error("내려받기 실패 (" + r.status + ")");
        const rd = r.body.getReader(), parts = []; let n = 0; for (;;) { const x = await rd.read(); if (x.done) break; parts.push(x.value); n += x.value.length; on(x.value.length); }
        if (size && n !== size) throw new Error("받은 파일의 크기가 맞지 않습니다"); b = new Blob(parts); await tx("readwrite", (s) => s.put(b, key)).catch(() => { }); return b;
    }
    // 일꾼(worker): 화면이 끊기지 않게 음성은 따로 만듦
    const WORK = function () {
        let S = null, cfg, ix, sty = {}, step = 5; const T = (d, k) => new ort.Tensor("float32", d, k);
        const U = (b, type) => URL.createObjectURL(new Blob([b], { type }));      // 주소는 일꾼 안에서 만듦 (파일로 바로 연 페이지에서도 되게)
        const bytes = async (b) => new Uint8Array(await b.arrayBuffer());
        async function make(d) {
            S = null; const ep = d.gpu ? ["webgpu"] : ["wasm"], o = {}; ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1; ort.env.wasm.wasmPaths = { mjs: U(d.mjs, "text/javascript"), wasm: U(d.wasm, "application/wasm") }; step = d.gpu ? 8 : 5;
            for (const k of Object.keys(d.big)) { o[k] = await ort.InferenceSession.create(await bytes(d.big[k]), { executionProviders: ep, graphOptimizationLevel: "all" }); postMessage({ t: "load", k }); }
            cfg = JSON.parse(await d.cfg.text()); ix = JSON.parse(await d.ix.text()); for (const v in d.sty) { const j = JSON.parse(await d.sty[v].text()); sty[v] = [j.style_ttl, j.style_dp].map((x) => T(Float32Array.from(x.data.flat(Infinity)), x.dims)); } S = o;
        }
        async function say(text, v, speed) {
            let x = text.normalize("NFKD").replace(/[–—‑]/g, "-").replace(/[_|/#\[\]→←·]/g, " ").replace(/\s+/g, " ").trim(); if (!/[.!?,]$/.test(x)) x += "."; x = "<ko>" + x + "</ko>"; const n = x.length, st = sty[v] || sty.F4;
            const ids = new ort.Tensor("int64", BigInt64Array.from({ length: n }, (_, i) => { const c = x.charCodeAt(i); return BigInt(c < ix.length ? ix[c] : -1); }), [1, n]), tm = T(new Float32Array(n).fill(1), [1, 1, n]);
            const dur = (await S.duration_predictor.run({ text_ids: ids, style_dp: st[1], text_mask: tm })).duration.data[0] / speed, emb = (await S.text_encoder.run({ text_ids: ids, style_ttl: st[0], text_mask: tm })).text_emb;
            const sr = cfg.ae.sample_rate, ch = cfg.ae.base_chunk_size * cfg.ttl.chunk_compress_factor, D = cfg.ttl.latent_dim * cfg.ttl.chunk_compress_factor, len = Math.ceil(dur * sr / ch), z = new Float32Array(D * len);
            for (let i = 0; i < z.length; i++) z[i] = Math.sqrt(-2 * Math.log(Math.max(1e-4, Math.random()))) * Math.cos(2 * Math.PI * Math.random());
            const lm = T(new Float32Array(len).fill(1), [1, 1, len]); let q = T(z, [1, D, len]);
            for (let i = 0; i < step; i++) q = (await S.vector_estimator.run({ noisy_latent: q, text_emb: emb, style_ttl: st[0], latent_mask: lm, text_mask: tm, current_step: T(new Float32Array([i]), [1]), total_step: T(new Float32Array([step]), [1]) })).denoised_latent;
            const w = (await S.vocoder.run({ latent: q })).wav_tts.data, N = Math.min(w.length, Math.floor(dur * sr)); let pk = 0; for (let i = 0; i < N; i++) { const a = Math.abs(w[i]); if (!(a < 50)) throw new Error("소리 값이 이상함"); if (a > pk) pk = a; } if (pk < 0.02) throw new Error("소리가 비어 있음");
            const g = Math.min(2.5, 0.7 / pk), b = new ArrayBuffer(44 + N * 2), d = new DataView(b), W = (o, s) => { for (let i = 0; i < s.length; i++) d.setUint8(o + i, s.charCodeAt(i)); };      // 목소리마다 크기를 고르게
            W(0, "RIFF"); d.setUint32(4, 36 + N * 2, true); W(8, "WAVEfmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true); d.setUint32(24, sr, true); d.setUint32(28, sr * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true); W(36, "data"); d.setUint32(40, N * 2, true);
            for (let i = 0; i < N; i++) d.setInt16(44 + i * 2, Math.max(-1, Math.min(1, w[i] * g)) * 32767, true); return { wav: b, sec: N / sr };
        }
        onmessage = async (e) => { const d = e.data; try { if (d.t === "make") { const j = U(d.js, "text/javascript"); importScripts(j); URL.revokeObjectURL(j); await make(d); postMessage({ t: "ok", id: d.id }); } else { const r = await say(d.text, d.v, d.speed); postMessage({ t: "ok", id: d.id, wav: r.wav, sec: r.sec }, [r.wav]); } } catch (x) { postMessage({ t: "no", id: d.id, m: String((x && x.message) || x) }); } };
    };
    function kill() { if (worker) worker.terminate(); worker = null; for (const w of wait.values()) w.no(new Error("멈춤")); wait.clear(); for (const q of queue.splice(0)) q.ok({ dropped: true }); busy = false; }
    const call = (m, ms) => new Promise((ok, no) => { const id = ++seq, to = setTimeout(() => { wait.delete(id); no(new Error("응답이 없음")); }, ms); wait.set(id, { ok: (r) => { clearTimeout(to); ok(r); }, no: (e) => { clearTimeout(to); no(e); } }); worker.postMessage(Object.assign({ id }, m)); });
    function spawn() { kill(); const u = URL.createObjectURL(new Blob(["(" + WORK + ")()"], { type: "text/javascript" })); worker = new Worker(u); setTimeout(() => URL.revokeObjectURL(u), 5000); worker.onmessage = (e) => { const d = e.data; if (d.t === "load") { tell("load", "음성 모델을 여는 중…"); return; } const w = wait.get(d.id); if (!w) return; wait.delete(d.id); d.t === "ok" ? w.ok(d) : w.no(new Error(d.m)); }; worker.onerror = (e) => { for (const w of wait.values()) w.no(new Error(e.message || "일꾼 오류")); wait.clear(); }; }
    async function start(which) {
        if (!allowed || st === "get" || st === "load") return; const K = PACK[which] || PACK.full; pack = PACK[which] ? which : "full"; abort = new AbortController(); prog = 0; tell("get", "준비 중…");
        try {
            try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => { }); } catch (e) { }
            let gpu = false; try { gpu = !!(navigator.gpu && localStorage.getItem(KEY + ".nogpu") !== "1" && await Promise.race([navigator.gpu.requestAdapter(), new Promise((r) => setTimeout(r, 3000))])); } catch (e) { }
            const tot = Object.values(K.big).reduce((a, b) => a + b, 0) + 30e6; let got = 0, last = 0; const on = (n) => { got += n; prog = Math.min(0.99, got / tot); const now = performance.now(); if (now - last > 250) { last = now; tell("get", `받는 중… ${Math.round(got / 1e6)}MB / 약 ${Math.round(tot / 1e6)}MB`); } };
            const big = {}, sty = {}; for (const k in K.big) big[k] = await file(pack + "/" + k, K.base + "onnx/" + k + ".onnx", K.big[k], on);
            const cfg = await file(pack + "/cfg", K.base + "onnx/tts.json", 0, on), ix = await file(pack + "/ix", K.base + "onnx/unicode_indexer.json", 0, on); for (const v of VOICES) sty[v] = await file(pack + "/" + v, K.base + "voice_styles/" + v + ".json", 0, on);
            const open = async (g) => {
                const nm = g ? ["ort.webgpu.min.js", "ort-wasm-simd-threaded.asyncify"] : ["ort.wasm.min.js", "ort-wasm-simd-threaded"], get = (n) => file("ort1232/" + n, ORT + n, 0, on);
                const js = await get(nm[0]), mjs = await get(nm[1] + ".mjs"), wasm = await get(nm[1] + ".wasm");
                tell("load", "음성 모델을 여는 중… (수십 초 걸릴 수 있습니다)"); spawn(); await call({ t: "make", js, mjs, wasm, big, cfg, ix, sty, gpu: g }, 180000); await call({ t: "say", text: "경기 시작합니다.", v: "F4", speed: 1.1 }, 60000); const t0 = performance.now(), r = await call({ t: "say", text: "안녕하십니까. 오늘 경기를 중계합니다.", v: "F4", speed: 1.1 }, 60000); rtf = (performance.now() - t0) / 1000 / r.sec; engine = g ? "그래픽카드" : "프로세서";
            };
            if (gpu) { try { await open(true); } catch (e) { console.warn("AI 음성: 그래픽카드로 안 되어 프로세서로 바꿈 —", e.message); try { localStorage.setItem(KEY + ".nogpu", "1"); } catch (x) { } await open(false); } } else await open(false);
            try { localStorage.setItem(KEY, pack); } catch (e) { } prog = 1; tell("ready", "");
        } catch (e) { kill(); if (abort && abort.signal.aborted) tell("none", "받기를 멈췄습니다. 받은 파일까지는 남아 있어 이어서 받을 수 있습니다."); else tell("fail", "AI 음성을 준비하지 못했습니다: " + e.message); }
    }
    function pump() { if (busy || !queue.length || !worker) return; const q = queue.shift(); busy = true; call({ t: "say", text: q.text, v: q.voice, speed: q.speed }, 30000).then((r) => q.ok({ success: true, wav: r.wav }), () => q.ok({ success: false })).then(() => { busy = false; pump(); }); }
    const api = {
        allowed, PACK, VOICES, get state() { return st; }, get msg() { return msg; }, get prog() { return prog; }, get ready() { return st === "ready"; }, get rtf() { return rtf; }, get engine() { return engine; }, get pack() { return pack; },
        saved() { try { return localStorage.getItem(KEY) || ""; } catch (e) { return ""; } }, onChange(f) { cbs.push(f); }, start, stop() { if (abort) abort.abort(); },
        // 전에 받아 둔 적이 있으면 조용히 다시 엶
        resume() { if (allowed && st === "none" && api.saved()) start(api.saved()); },
        async remove() { kill(); try { localStorage.removeItem(KEY); localStorage.removeItem(KEY + ".nogpu"); } catch (e) { } await tx("readwrite", (s) => s.clear()).catch(() => { }); prog = 0; tell("none", "지웠습니다."); },
        say(cmd, o) { if (cmd !== "say" || st !== "ready") return Promise.resolve({ success: false }); return new Promise((ok) => { queue.push({ text: o.text, voice: o.voice, speed: o.speed || 1.1, ok }); pump(); }); },
        drop() { for (const q of queue.splice(0)) q.ok({ dropped: true }); },
    };
    return api;
})();

window.BBCast = { create(E, ctx) {
    // ---------- 소리: 파일 없이 브라우저에서 바로 만들어 냄 (관중 = 걸러 낸 잡음, 타구 · 포구 = 짧은 잡음 + 음, 심판 콜 = 윈도우에 깔린 한국어 음성) ----------
    const snd = (() => {
        let ac = null, master = null, bed = null, crowd = null, crowdHi = null, noise = null, on = true, base = 0.05;
        try { on = localStorage.getItem("game.baseball.snd") !== "0"; } catch (e) { }
        function init() {
            if (ac) { if (ac.state === "suspended") ac.resume().catch(() => { }); return; }
            const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
            try {
                ac = new AC(); master = ac.createGain(); master.gain.value = on ? 0.9 : 0; master.connect(ac.destination); bed = ac.createGain(); bed.connect(master);      // bed: 관중 소리만 지나는 길 (해설 중에 낮춤)
                noise = ac.createBuffer(1, ac.sampleRate * 5, ac.sampleRate); const d = noise.getChannelData(0); let b0 = 0, b1 = 0, b2 = 0;
                for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; b0 = 0.99765 * b0 + w * 0.099046; b1 = 0.963 * b1 + w * 0.2965164; b2 = 0.57 * b2 + w * 1.0526913; d[i] = (b0 + b1 + b2 + w * 0.1848) * 0.2; }
                const layer = (type, f, q, rate) => { const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; s.playbackRate.value = rate; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; fl.Q.value = q; const g = ac.createGain(); g.gain.value = 0; s.connect(fl); fl.connect(g); g.connect(bed); s.start(0, Math.random() * 4); return g; };
                crowd = layer("bandpass", 620, 0.5, 0.82); crowdHi = layer("highpass", 2400, 0.3, 1.13);
                const lfo = ac.createOscillator(), lg = ac.createGain(); lfo.frequency.value = 0.11; lg.gain.value = 0.014; lfo.connect(lg); lg.connect(crowd.gain); lfo.start();
                crowd.gain.setTargetAtTime(base, ac.currentTime, 1.2); crowdHi.gain.setTargetAtTime(base * 0.12, ac.currentTime, 1.2);
            } catch (e) { ac = null; }
        }
        function hitN(type, f, dur, vol, tone, tone2) {       // 짧은 잡음(+ 음 하나)
            if (!ac || !on) return; const t = ac.currentTime, s = ac.createBufferSource(); s.buffer = noise; const fl = ac.createBiquadFilter(); fl.type = type; fl.frequency.value = f; const g = ac.createGain();
            g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur); s.connect(fl); fl.connect(g); g.connect(master); s.start(t, Math.random() * 3, dur + 0.05);
            if (tone) { const o = ac.createOscillator(), og = ac.createGain(); o.type = "triangle"; o.frequency.setValueAtTime(tone, t); o.frequency.exponentialRampToValueAtTime(tone2 || tone * 0.4, t + dur); og.gain.setValueAtTime(vol * 0.7, t); og.gain.exponentialRampToValueAtTime(0.001, t + dur); o.connect(og); og.connect(master); o.start(t); o.stop(t + dur + 0.02); }
        }
        function swell(level, dur) { if (!ac) return; const t = ac.currentTime, top = base + level * 0.5; for (const [g, k] of [[crowd, 1], [crowdHi, 0.5]]) { g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(top * k, t, 0.18); g.gain.setTargetAtTime(base * (k === 1 ? 1 : 0.12), t + Math.max(0.6, dur * 0.55), dur * 0.35); } }
        function say(txt) { if (!on || !window.speechSynthesis || (typeof cmt !== "undefined" && cmt.on)) return; try { const vs = speechSynthesis.getVoices().filter((x) => /^ko/i.test(x.lang)); if (!vs.length) return; const u = new SpeechSynthesisUtterance(txt); u.voice = vs[0]; u.lang = "ko-KR"; u.rate = 1.25; u.pitch = 0.7; u.volume = 0.75; speechSynthesis.cancel(); speechSynthesis.speak(u); } catch (e) { } }
        return {
            duck(b) { if (ac && bed) bed.gain.setTargetAtTime(b ? 0.5 : 1, ac.currentTime, b ? 0.12 : 0.5); },
            init, say, swell, get on() { return on; }, get ready() { return !!ac; },
            // 해설 음성: WAV 바이트를 풀어 재생. 말하는 동안 관중 소리를 조금 낮춤. 끝나면 done()
            decode(bytes) { if (!ac) return Promise.reject(new Error("no audio")); const u = bytes instanceof ArrayBuffer ? new Uint8Array(bytes) : new Uint8Array(bytes.buffer ? bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) : bytes); return ac.decodeAudioData(u.buffer.slice(0)); },
            voice(buf, vol, done) { if (!ac || !on) { if (done) setTimeout(done, 0); return null; } const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = buf; g.gain.value = vol; s.connect(g); g.connect(master); s.onended = () => { if (done) done(); }; s.start(); return s; },
            set(b) { on = b; try { localStorage.setItem("game.baseball.snd", b ? "1" : "0"); } catch (e) { } if (ac) master.gain.setTargetAtTime(b ? 0.9 : 0, ac.currentTime, 0.05); if (!b && window.speechSynthesis) speechSynthesis.cancel(); },
            bat(big) { hitN("highpass", 1400, 0.07, big ? 1.0 : 0.8, big ? 1150 : 950, 260); }, bunt() { hitN("bandpass", 900, 0.05, 0.35, 420, 200); },
            glove() { hitN("lowpass", 1100, 0.08, 0.55, 170, 70); }, slide() { hitN("bandpass", 2600, 0.55, 0.16); }, step() { hitN("lowpass", 500, 0.05, 0.12); },
            sleep(b) { if (!ac) return; if (b && ac.state === "running") ac.suspend().catch(() => { }); if (!b && ac.state === "suspended") ac.resume().catch(() => { }); },
            close() { try { if (window.speechSynthesis) speechSynthesis.cancel(); if (ac) ac.close(); } catch (e) { } ac = null; },
        };
    })();
    // ---------- 경기 해설: 상황에 맞는 문장을 만들어 자막으로 띄우고, 본 프로그램(Total Local Tool) 안에서는 AI 음성 Supertonic 으로 읽음 ----------
    //   캐스터 = 여성 4 (F4), 해설위원 = 남성 1 (M1). 본 프로그램 밖(웹)에서는 받아 둔 Supertonic → 브라우저 음성 → 자막 순서
    const cmt = (() => {
        let on = true; try { on = localStorage.getItem("game.baseball.cmt") !== "0"; } catch (e) { }
        const VOICE = { get C() { return (window.BBVoice && window.BBVoice.opt.aiC) || "F4"; }, get A() { return (window.BBVoice && window.BBVoice.opt.aiA) || "M1"; } }, SPEED = { C: 1.12, A: 1.04 }, NAME = { C: "캐스터", A: "해설" };
        const AI = window.BBVoiceAI, api = () => (window.totalLocal && typeof window.totalLocal.voiceChat === "function" ? window.totalLocal.voiceChat : AI && AI.ready ? AI.say : null);      // 본 프로그램 음성, 웹이면 브라우저 안 Supertonic
        // v0.29 음성: 본 프로그램 AI 음성 → 안 되면 브라우저 음성(BBVoice) → 그것도 없으면 자막
        const BV = window.BBVoice || null, vmode = () => (BV ? BV.opt.mode : "auto"), appOn = () => !!api() && vmode() === "auto" && fails < 4, webOn = () => !appOn() && vmode() !== "cap" && !!BV && BV.ok;
        let queue = [], cur = null, gen = 0, capT = 0, lastIntro = "", warmed = false, fails = 0;
        const pick = (a) => a[Math.floor(Math.random() * a.length)], chance = (p) => Math.random() < p;
        // 받침에 따라 조사 고르기: jo("김철수", "이/가")
        const jo = (w, pair) => { const [a, b] = pair.split("/"), ch = w.charCodeAt(w.length - 1); const has = ch >= 0xac00 && ch <= 0xd7a3 ? (ch - 0xac00) % 28 !== 0 : /[0-9]$/.test(w) ? /[013678]$/.test(w) : /[lmnr]$/i.test(w); return w + (has ? a : b); };
        // 숫자를 읽는 말로 (음성용): 12 → 십이, 타율 .312 → 3할 1푼 2리
        const SINO = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
        const num = (n) => { n = Math.round(n); if (n < 10) return SINO[n]; if (n < 100) return (n >= 20 ? SINO[Math.floor(n / 10)] : "") + "십" + (n % 10 ? SINO[n % 10] : ""); return (n >= 200 ? SINO[Math.floor(n / 100)] : "") + "백" + (n % 100 ? num(n % 100) : ""); };
        const avgSay = (s) => { const m = /\.(\d)(\d)(\d)/.exec(String(s)); if (!m) return ""; return (+m[1] ? SINO[+m[1]] + "할 " : "") + (+m[2] ? SINO[+m[2]] + "푼 " : "") + (+m[3] ? SINO[+m[3]] + "리" : "").trim(); };
        const spoken = (t) => t.replace(/(\d), (\d)루/g, (m, a, b) => SINO[+a] + ", " + SINO[+b] + "루").replace(/(\d+)타수 0안타/g, (m, a) => num(+a) + "타수 무안타").replace(/(\d+)km\/h/g, (m, a) => "시속 " + num(+a) + "킬로미터").replace(/(\d+)\s*대\s*(\d+)/g, (m, a, b) => num(+a) + " 대 " + num(+b)).replace(/(\d+)회/g, (m, a) => num(+a) + "회").replace(/(\d+)호/g, (m, a) => num(+a) + "호").replace(/(\d+)번/g, (m, a) => num(+a) + "번").replace(/(\d+)구/g, (m, a) => num(+a) + "구").replace(/(\d+)점/g, (m, a) => num(+a) + "점").replace(/(\d+)타수/g, (m, a) => num(+a) + "타수").replace(/(\d+)안타/g, (m, a) => num(+a) + "안타").replace(/(\d+)루/g, (m, a) => num(+a) + "루").replace(/\.(\d\d\d)/g, (m) => avgSay(m)).replace(/[·]/g, ", ");
        const OUTS = ["노아웃", "원아웃", "투아웃"], HRK = ["", "솔로", "투런", "스리런", "만루"];
        const basesKo = (b) => { const s = (b[0] ? 1 : 0) + (b[1] ? 2 : 0) + (b[2] ? 4 : 0); return ["주자 없음", "주자 1루", "주자 2루", "주자 1, 2루", "주자 3루", "주자 1, 3루", "주자 2, 3루", "만루"][s]; };
        const L = (who, cap) => ({ who, cap, say: spoken(cap) });
        // ---- 제미나이가 쓴 해설 묶음 (lines.js → BB_LINES.L). 끼움말을 채우지 못하는 줄은 건너뜀 ----
        const LB = (b) => { const R = window.BB_LINES; return (R && R.L && R.L[b]) || null; };
        const recent = [];      // 최근에 쓴 문장 40개는 다시 쓰지 않음
        const fillT = (t, V) => { let miss = false; const r = t.replace(/\{([^}|]+)(?:\|([^}]+))?\}/g, (m, k, pair) => { const v = V[k]; if (v === undefined || v === null || v === "") { miss = true; return ""; } return pair ? (pair.indexOf("/") < 0 ? v + pair : jo(String(v), pair)) : String(v); }); return miss ? null : r; };
        function gl(b, V, prefer, avoid) {
            const a = LB(b); if (!a || !a.length) return null;
            for (let i = 0; i < 12; i++) { const t = a[Math.floor(Math.random() * a.length)]; if (recent.includes(t) || (avoid && avoid.test(t)) || (curMax && t.length > curMax)) continue; if (prefer && i < 8 && t.indexOf(prefer) < 0) continue; const f = fillT(t, V); if (f) { recent.push(t); if (recent.length > 40) recent.shift(); return f; } }
            return null;
        }
        // 장면과 어긋나는 말을 찾는 식: 잡지 않은 수비 위치, 반대 방향, 삼진 모양, 던지지 않은 구종
        const POSW = { SS: "유격수", "2B": "2루수", "3B": "3루수|3루 ?쪽|3루 ?선상|3루 방면|3루 라인", "1B": "1루수|1루 ?쪽|1루 ?선상|1루 방면|1루 라인", P: "투수 ?(앞|땅볼|정면|쪽)|투수가 (직접 )?잡", C: "포수 ?(파울|앞|땅볼|플라이)",
            LF: "좌익수|좌측|왼쪽|좌월|좌전|좌선|레프트", CF: "중견수|가운데 ?(담장|펜스|방면|쪽|를 가르|로 날아|로 뻗)|센터 ?(방면|쪽|필드)|중앙 ?(담장|펜스|방면)|중월|중전|백스크린", RF: "우익수|우측|오른쪽|우월|우전|우선|라이트" };
        const FASTW = "직구|속구|패스트볼|포심|빠른 공|빠른 볼", BRKW = { 슬라이더: "슬라이더", 커터: "커터", 싱커: "싱커|투심", 체인지업: "체인지업", 포크: "포크|스플리터", 커브: "커브" };
        function sceneAvoid(ev, pre, pit) {
            const bad = []; pre = pre || {};
            const ok = pre.fld ? [pre.fld] : pre.side || null;
            if (ok && /^(GO|FO|E|BUNT|HR|1B|2B|3B)$/.test(ev)) {
                for (const k in POSW) if (!ok.includes(k)) bad.push(POSW[k]);
                if (!ok.includes("LF") && !ok.includes("CF")) bad.push("좌중간"); if (!ok.includes("RF") && !ok.includes("CF")) bad.push("우중간");
                const inf = /^(SS|2B|3B|1B|P|C)$/.test(ok[0]);
                if (ev === "FO") bad.push(inf ? "외야|워닝|담장|펜스|깊숙|멀리" : "내야 ?(뜬공|플라이|높이)|내야를 벗어나지");
                if (ev === "FO" && !inf) bad.push(pre.deep ? "얕은|짧은 ?(뜬공|타구|플라이)" : "워닝|담장 (앞|바로)|펜스 (앞|바로)|깊숙");
            }
            if (ev === "K") bad.push(pre.swing ? "루킹|서서|바라만|지켜만|꼼짝|얼어붙|방망이를 내지|배트를 내지" : "헛스윙|헛돌|허공|헛친|헛방");
            if (pit && pit.name && /^(K|GO|FO|1B|2B|3B|HR|BB)$/.test(ev)) {
                if (pit.name === "직구") bad.push(Object.values(BRKW).join("|") + "|변화구|떨어지는 공|꺾이는|낙차");
                else { bad.push(FASTW + "|강속구|광속구|불같은"); for (const k in BRKW) if (k !== pit.name) bad.push(BRKW[k]); }
            }
            return bad.length ? new RegExp(bad.join("|")) : null;
        }
        // 캐스터 · 해설 대화 한 묶음 ("캐: … / 해: …")
        function talk(b, V) { const t = gl(b, V); if (!t) return []; return t.split(/\s*\/\s*/).map((x) => { const m = /^(캐|해)\s*[:：]\s*(.+)$/.exec(x.trim()); return m ? L(m[1] === "캐" ? "C" : "A", m[2]) : null; }).filter(Boolean); }
        // 끼움말 값 만들기
        function vars(g, b, p, extra) {
            const bs = g.top ? 0 : 1, sd = g.side[bs], bx = b ? g.box[b.id] || {} : {}, pc = p && g.pbox[p.id] ? g.pbox[p.id].pc : 0;
            return Object.assign({
                타자: b && b.name, 투수: p && p.name, 팀: E.T(bs ? g.h : g.a).short, 수비팀: E.T(bs ? g.a : g.h).short,
                회: `${g.inn}회${g.top ? "초" : "말"}`, 점수: `${g.sc[0]} 대 ${g.sc[1]}`, 아웃: OUTS[Math.min(2, g.outs)], 주자상황: basesKo(g.bases), 타순: `${(sd.bi % 9) + 1}번`,
                타수안타: bx.ab ? `${bx.ab}타수 ${bx.h}안타` : null, 타율: b && b.st && b.st.pa >= 30 ? E.avg(b) : null, 홈런수: b && b.st && b.st.pa >= 30 ? `${b.st.hr}개` : null,
                투구수: pc ? `${pc}구` : null, 투타: p ? (p.thr === "L" ? "좌완" : "우완") : null,
            }, extra || {});
        }
        // ---- v0.29 오늘 경기 기록에서 뽑은 말: 모두 실제 기록(g.pas · pbox · box)이 맞을 때만 나옴. [누가, 문장] ----
        const NAT = ["", "한", "두", "세", "네", "다섯", "여섯", "일곱", "여덟", "아홉", "열", "열한", "열두", "열세", "열네", "열다섯"], nat = (n) => NAT[n] || String(n);
        const LASTKO = { K: "삼진으로 물러났습니다", BB: "볼넷으로 걸어 나갔습니다", IBB: "고의사구로 나갔습니다", HR: "홈런을 쳤습니다", "1B": "안타를 쳤습니다", "2B": "2루타를 쳤습니다", "3B": "3루타를 쳤습니다", GO: "땅볼을 쳤습니다", FO: "뜬공으로 물러났습니다", E: "상대 실책으로 나갔습니다" };
        let bank = [], saidF = [], saidG = -1;      // saidF: 이 경기에서 이미 말한 내용의 열쇠
        function facts(g, b, p) {
            if (!b || !p) return []; if (g.__sf === undefined && saidG !== g.h * 1000 + g.a * 10 + (E.S ? E.S.dn : 0) * 1e5) { saidG = g.h * 1000 + g.a * 10 + (E.S ? E.S.dn : 0) * 1e5; saidF = []; } const o = [], bs = g.top ? 0 : 1, bx = g.box[b.id] || {}, pb = g.pbox[p.id] || {}, ps = (g.pas || {})[b.id] || [], last = ps[ps.length - 1], tm = E.T(bs ? g.h : g.a).short, r1 = g.bases[0] && !g.bases[1] ? E.P(g.bases[0]) : null, add = (w, t, v) => o.push([w, t, v || 1, `${(v || 1)}|${o.length < 0 ? "" : t.includes("도루") || t.includes("신경 쓰") ? "steal" + (r1 && r1.id) : t.includes("삼진만") || t.includes("벌써 삼진") ? "k" + p.id + (pb.k >> 1) : t.includes("연속") ? "row" + p.id + (pb.row >> 2) : t.includes("홈런을 친") || t.includes("담장을 넘긴") ? "hr" + b.id + bx.hr : t.includes("흔들") || t.includes("제구가 안") ? "shk" + p.id + g.inn : t.includes("안타가 없") || t.includes("하나도 내주지") ? "noh" + bs + g.inn : /앞선 타석|앞 타석/.test(t) ? "last" + b.id + ps.length : t}`]);
            if (last) add("C", pick([`${b.name}, 앞선 타석에서는 ${LASTKO[last]}.`, `앞 타석 결과를 보면, ${b.name} 선수는 ${LASTKO[last]}.`]), 3);
            if (ps.length >= 2 && ps.every((x) => x === "K")) add("A", `오늘 ${nat(ps.length)} 타석 모두 삼진입니다. 공을 끝까지 봐야 해요.`, 5);
            if (bx.hr) add("A", pick([`오늘 홈런을 친 타자입니다. 실투 하나면 또 넘어갑니다.`, `오늘 이미 담장을 넘긴 타자예요. 쉽게 승부하면 안 됩니다.`]), 5);
            if (bx.h >= 3) add("C", `${b.name}, 오늘만 안타 ${nat(bx.h)} 개째를 쳤습니다. 타격감이 뜨겁습니다.`, 5);
            if ((pb.row || 0) >= 5) add("C", pick([`${p.name} 투수, ${nat(pb.row)} 타자를 연속으로 잡았습니다.`, `${p.name}, ${nat(pb.row)} 타자 연속 범타 행진입니다.`]), 4);
            if (pb.k >= 5) add("A", pick([`${p.name} 투수, 오늘 삼진만 ${nat(pb.k)} 개입니다.`, `벌써 삼진 ${nat(pb.k)} 개를 잡아냈어요. 공에 힘이 있습니다.`]), 3);
            if (!pb.h && pb.outs >= 12) add("A", `${p.name} 투수가 아직 안타를 하나도 내주지 않았습니다.`, 6);
            else if (!g.hits[bs] && g.inn >= 5) add("C", `${tm} 타선, 아직 안타가 없습니다.`, 5);
            if ((pb.shk || 0) >= 2) add("A", pick(["투수가 흔들리는 모습입니다. 한 번 끊어 갈 만해요.", "제구가 안 잡히고 있어요. 포수가 템포를 늦춰야 합니다."]), 5);
            if (!pb.er && pb.outs >= 15) add("C", `${p.name}, ${nat(Math.floor(pb.outs / 3))} 이닝 동안 자책점이 없습니다.`, 4);
            if (r1 && r1.spd >= 66) add("A", pick([`1루 주자 ${jo(r1.name, "이/가")} 빠릅니다. 도루를 조심해야 해요.`, `발 빠른 ${jo(r1.name, "이/가")} 1루에 있습니다. 투수가 신경 쓰이겠어요.`]), 3);
            if (b.eye >= 66) add("A", `${b.name}, 공을 잘 고르는 타자입니다. 유인구에 쉽게 안 따라 나와요.`); if (b.pow >= 68) add("A", `${b.name}, 힘이 좋은 타자죠. 높은 공은 위험합니다.`); if (b.con >= 68) add("A", `${b.name}, 맞히는 재주가 뛰어난 타자입니다.`);
            if (p.ctl >= 68) add("A", `${p.name} 투수는 제구가 장점입니다. 구석을 잘 찌르죠.`); if (p.stf >= 68) add("A", `${p.name} 투수는 구위로 누르는 유형이에요.`);
            return o.filter((x) => !saidF.includes(x[3]));
        }
        function takeFact(who) { const c = bank.filter((x) => (!who || x[0] === who) && !saidF.includes(x[3])); if (!c.length) return null; let r = Math.random() * c.reduce((t, x) => t + x[2], 0); const f = c.find((x) => (r -= x[2]) <= 0) || c[0]; bank = bank.filter((x) => x !== f); saidF.push(f[3]); return L(f[0], f[1]); }
        // ---- v0.29 공 하나하나 ----
        const BKO = ["노볼", "원볼", "투볼", "쓰리볼"], SKO = ["노스트라이크", "원스트라이크", "투스트라이크"], cntKo = (b, s) => (b === 3 && s === 2 ? "풀카운트" : `${BKO[b]} ${SKO[s]}`);
        let lastP = "";
        function pitchTalk(kind, b, s, side) {
            const n = b + s, first = n === 1 && !(kind === "F" && s === 2), pn = ctx.pitch() ? ctx.pitch().name : "직구", v = ctx.pitch() ? ctx.pitch().kmh : 0, full = b === 3 && s === 2, out = [];
            const P0 = { B: [`${side ? side + ", " : ""}빠졌습니다. 볼.`, `볼입니다.`, `${pn}, 존을 벗어났습니다.`, `타자가 잘 참았습니다. 볼.`, `${side || "바깥으로"} 빠지는 볼.`], S: [`${pn}, 스트라이크!`, `지켜봅니다. 스트라이크.`, `존에 꽂힙니다. 스트라이크!`, `구석에 걸쳤습니다. 스트라이크.`, v ? `${v}km/h ${pn}, 스트라이크.` : "스트라이크."], W: [`헛스윙!`, `방망이가 헛돕니다. 스트라이크!`, `${pn}에 헛스윙!`, `타이밍을 뺏겼습니다. 헛스윙.`], F: [`파울입니다.`, `방망이에 맞았습니다. 파울.`, `걷어 냅니다. 파울.`, `빗맞았습니다. 파울.`] }[kind] || [];
            const c = P0.filter((t) => t !== lastP); if (!first && !full && !chance(0.8)) return takeA();
            let t = pick(c); lastP = t; if (first) t = "초구, " + t; else if (full) t += " 풀카운트입니다!"; else if (chance(0.65)) t += ` ${cntKo(b, s)}.`;
            if (kind === "F" && s === 2 && !first && chance(0.3)) t = pick(["계속 걷어 냅니다. 파울.", "끈질깁니다. 또 파울.", "투스트라이크에서 파울로 버팁니다."]).replace("또 ", "");
            out.push(L("C", t)); if (chance(first ? 0.25 : 0.38)) out.push(...takeA()); return out;
            function takeA() {
                const o = []; if (b === 3 && s === 0) o.push("쓰리볼입니다. 타자는 하나 기다려도 됩니다."); if (b === 3 && s === 1) o.push("타자가 유리한 볼카운트예요. 노리는 공 하나만 치면 됩니다."); if (b === 2 && s === 0) o.push("투수는 여기서 스트라이크를 넣어야 합니다."); if (b === 0 && s === 2) o.push("투수가 앞서 있습니다. 유인구를 하나 던져 볼 만해요."); if (b === 1 && s === 2) o.push("타자는 이제 비슷하면 방망이가 나가야 합니다."); if (full) o.push("풀카운트, 여기서는 배짱 싸움입니다."); if (b === 2 && s === 1) o.push("타자가 직구 타이밍에 맞춰 나올 볼카운트죠.");
                const f = chance(0.6) ? takeFact() : null; if (f) return [f]; const x = o.filter((q) => q !== lastA); if (x.length) { lastA = pick(x); return [L("A", lastA)]; } const g2 = takeFact(); return g2 ? [g2] : [];
            }
        }
        const EVENTS = {
            over: { C: ["판독 결과, 원심이 번복됩니다!", "번복입니다! 벤치의 판단이 맞았습니다."], A: ["더그아웃에서 정확히 봤네요.", "흐름이 바뀔 수 있는 판정이었습니다."] },
            stand: { C: ["판독 결과, 원심 그대로입니다."], A: ["아주 짧은 차이였습니다.", "뒤집을 만한 장면은 아니었네요."] },
            fsub: { C: ["수비를 바꿉니다. {전} 대신 {후|이/가} 들어갑니다."], A: ["수비를 단단히 하겠다는 뜻입니다."] },
            pull: { A: ["내야가 당겨 치는 쪽으로 움직였습니다."] }, deep: { A: ["외야수들이 뒤로 물러났습니다. 장타를 막겠다는 거죠."] },
            go: { A: ["주자들이 한 베이스를 더 노릴 것 같습니다."] }, safe: { A: ["무리한 주루는 하지 않겠다는 뜻으로 보입니다."] },
            visit: { C: ["마운드 방문입니다. 잠시 흐름을 끊어 갑니다.", "코치가 마운드로 올라갑니다."], A: ["여기서 한 번 쉬어 가는 게 맞습니다. 제구를 되찾아야 해요.", "투수를 진정시킬 시간이 필요했습니다."] },
            run: { C: ["대주자입니다. {전} 대신 {후|이/가} 들어갑니다.", "{전} 자리에 대주자 {후|이/가} 나옵니다."], A: ["발로 한 점을 만들겠다는 뜻이죠.", "한 베이스를 더 노리겠다는 벤치의 계산입니다."] },
            attack: { A: ["배터리가 존 안으로 적극적으로 승부하려는 것 같습니다.", "빠르게 승부를 걸겠다는 움직임이에요."] }, edge: { A: ["배터리가 유인구 위주로 조심스럽게 가려는 것 같습니다.", "좋은 공은 주지 않겠다는 뜻으로 보입니다."] },
            take: { A: ["타자들이 공을 오래 보려는 것 같습니다. 투구 수를 늘리겠다는 거죠.", "서두르지 않고 기다리는 쪽으로 가는군요."] }, swing: { A: ["타자들이 초구부터 적극적으로 나올 것 같습니다.", "빠른 볼카운트에서 승부를 보려는군요."] },
        };
        // 타석이 시작될 때
        function intro(g) {
            const b = E.P(E.curBatter(g)), p = E.P(E.curPitcher(g)); if (!b || !p) return [];
            const bs = g.top ? 0 : 1, sd = g.side[bs], slot = (sd.bi % 9) + 1, tm = E.T(bs ? g.h : g.a).short, bx = g.box[b.id] || {}, risp = g.bases[1] || g.bases[2], out = [];
            const first = g.outs === 0 && !g.bases[0] && !g.bases[1] && !g.bases[2] && (g.lines[bs][g.lines[bs].length - 1] || 0) === 0 && introInn !== g.inn + (g.top ? "t" : "b");
            const V = vars(g, b, p), diff = Math.abs(g.sc[0] - g.sc[1]), use = chance(0.75);
            if (first && g.inn === 1 && g.top && !g.post && E.rivalOf && E.rivalOf(g.a) === g.h) out.push(L("C", `오늘은 ${jo(E.T(g.a).short, "과/와")} ${E.T(g.h).short}의 라이벌전입니다.`));
            if (first && g.inn === 1 && g.top) { introInn = "1t"; out.push(L("C", gl("C_GAME_START", V) || pick([`안녕하십니까. ${E.T(g.a).short} 대 ${E.T(g.h).short}의 경기, 지금 시작합니다.`, `${E.T(g.h).short} 홈 경기입니다. 상대는 ${E.T(g.a).short}, 경기 시작합니다.`]))); }      // v0.29: 경기 첫머리에는 늘 시작 인사
            else if (first && use) { const gs = g.inn === 1 && g.top ? gl("C_GAME_START", V) : null, is = gs || gl("C_INN_START", V); if (is) { introInn = g.inn + (g.top ? "t" : "b"); out.push(L("C", is)); if (!gs) out.push(L("C", `${V.회}, ${V.팀} 공격. ${V.점수}입니다.`)); } }
            if (first && introInn !== g.inn + (g.top ? "t" : "b")) { introInn = g.inn + (g.top ? "t" : "b"); out.push(L("C", pick([`${g.inn}회${g.top ? "초" : "말"}, ${tm} 공격입니다. 점수는 ${g.sc[0]} 대 ${g.sc[1]}.`, `${g.inn}회${g.top ? "초" : "말"} ${tm}의 공격, ${g.sc[0]} 대 ${g.sc[1]}입니다.`]))); }
            // 대타가 막 들어온 타석: 대타 해설을 먼저
            const pn = g.pinchNew; let pinchNow = false;
            if (pn && pn.id === b.id && !pn.said && ((g.box[b.id] || {}).pa || 0) === pn.pa) { pn.said = true; pinchNow = true; const old = E.P(pn.old);
                const t = gl("C_PINCH", Object.assign({}, V, { 주자: null }), "대타") || gl("C_PINCH", Object.assign({}, V, { 주자: null }), "{타자"); out.push(L("C", t ? (t.indexOf(b.name) < 0 ? `${t} ${b.name}.` : t) : `대타 기용입니다. ${old ? old.name + " 대신 " : ""}${b.name}.`));
                if (old && chance(0.6)) out.push(L("A", `${old.name} 대신 ${jo(b.name, "을/를")} 냈습니다. 벤치의 승부수죠.`)); }
            const sit = `${OUTS[Math.min(2, g.outs)]} ${basesKo(g.bases)}`;
            const n = (g.bases[0] ? 1 : 0) + (g.bases[1] ? 1 : 0) + (g.bases[2] ? 1 : 0), behind = g.sc[0] - g.sc[1];
            const wk = !g.top && g.inn >= 9 && behind >= 0 && behind <= n + 1, late = g.inn >= 8 && diff <= 1;
            const bk = wk ? "C_WALKOFF_CHANCE" : late && chance(0.4) ? "C_LATE_CLOSE" : n === 3 ? "C_BATTER_FULL" : risp ? "C_BATTER_RISP" : n ? "C_BATTER_ON" : "C_BATTER";
            const bl = use && !pinchNow ? gl(bk, V, "{타자") : null;
            if (pinchNow) { }
            else if (bl) { out.push(L("C", bl)); if (bl.indexOf(b.name) < 0) out.push(L("C", pick([`${slot}번 타자 ${b.name}.`, `타석에는 ${b.name}.`]))); }
            else out.push(L("C", pick([`${first ? "" : sit + ". "}타석에는 ${slot}번 타자 ${b.name}.`, `${first ? "" : sit + ", "}${slot}번 ${jo(b.name, "이/가")} 들어섭니다.`, `${first ? "" : sit + ". "}${b.name}, 타석에 섭니다.`])));
            bank = facts(g, b, p); const f0 = !pinchNow && chance(0.45) ? takeFact() : null; if (f0) out.push(f0);      // 오늘 기록에서 뽑은 말을 먼저
            else if (chance(0.4)) {
                const mu = E.matchup ? E.matchup(b, p) : null, pc = g.pbox[p.id] ? g.pbox[p.id].pc : 0, opts = [];
                if (risp) opts.push("득점권입니다. 여기서 한 방이면 흐름이 바뀝니다.", "주자가 득점권에 있어요. 투수는 낮게 던져야 합니다.");
                if (pc >= 85) opts.push(`투구 수가 ${pc}구입니다. 구위가 떨어질 시점이에요.`);
                if (mu && mu.adv > 0) opts.push(`${p.thr === "L" ? "좌투수" : "우투수"} 상대라 ${mu.side === "L" ? "좌타석" : "우타석"}의 ${b.name}에게 유리한 승부죠.`);
                if (mu && mu.adv < 0) opts.push(`같은 손 대결입니다. 바깥쪽 변화구를 조심해야 해요.`);
                if (bx.ab >= 2) opts.push(`오늘 ${bx.ab}타수 ${bx.h}안타를 기록하고 있습니다.`);
                if (b.st && b.st.pa >= 30) opts.push(`올 시즌 타율 ${E.avg(b)}, 홈런 ${b.st.hr}개를 치고 있는 타자입니다.`);
                // 제미나이 해설 묶음 후보 (상황에 맞는 것만)
                const ab = [];
                if (risp) ab.push("A_RISP"); if (mu && mu.adv > 0) ab.push("A_OPP_HAND"); if (mu && mu.adv < 0) ab.push("A_SAME_HAND"); if (pc >= 85) ab.push("A_PITCH_COUNT");
                if (bx.h >= 2) ab.push("A_TODAY_HOT"); if (bx.ab >= 2 && !bx.h) ab.push("A_TODAY_COLD"); if (b.st && b.st.pa >= 30) ab.push("A_SEASON"); if (b.st && b.st.hr >= 15) ab.push("A_SLUGGER");
                if (g.bases[0] && !g.bases[1] && (E.P(g.bases[0]) || {}).spd >= 66) ab.push("A_FAST_RUNNER");      // v0.29: 1루에 발 빠른 주자가 있을 때만 (전에는 타자가 빠르면 주자가 없어도 나왔음)
                 if (late) ab.push("A_LATE_CLOSE"); if (diff >= 5) ab.push("A_BIG_LEAD"); if (pc > 0 && pc <= 6 && g.inn > 1) ab.push("A_NEW_PITCHER");
                const ga = ab.length && chance(0.7) ? gl(pick(ab), V) : null;
                if (ga) { lastA = ga; out.push(L("A", ga)); }
                else { const fresh = opts.filter((o) => o !== lastA); if (fresh.length) { lastA = pick(fresh); out.push(L("A", lastA)); } }      // 같은 말을 연달아 하지 않음
            }
            return out;
        }
        let introInn = "", lastA = "", introT = 0;
        // 타석 결과
        function outcome(info, g, pit) {
            const b0 = info.batId ? E.P(info.batId) : null, nm = b0 ? b0.name : "", ev = info.ev, txt = info.txt, r = info.runs || 0, out = [], pn = pit ? pit.name : "직구", kmh = pit ? pit.kmh : 0;
            const C = (...a) => out.push(L("C", pick(a))), A = (p, ...a) => { if (chance(p)) out.push(L("A", pick(a))); };
            const runsKo = r ? pick([` ${r}점이 들어옵니다!`, ` 주자 홈인, ${r}점!`]) : "";
            // 제미나이 묶음: 결과 → [캐스터 묶음, 해설 묶음, 해설 확률]
            const hk = `${(info.before || {}).inn}${(info.before || {}).top}`; const halfN = g.__hn || (g.__hn = {}); halfN[hk] = (halfN[hk] || 0) + 1;
            const ok = /성공/.test(txt), hrN = b0 && b0.st ? b0.st.hr : 0, B = info.before || {};
            const gV = vars(Object.assign({}, g, { inn: B.inn || g.inn, top: B.top === undefined ? g.top : B.top, outs: B.outs || 0, bases: B.bases || g.bases, sc: (info.after || {}).sc || g.sc }), b0, pit && pit.id ? E.P(pit.id) : E.P(E.curPitcher(g)),
                { 타자: nm || null, 득점: r ? `${r}점` : null, 홈런종류: HRK[Math.min(4, r)] || null, 호: hrN ? `${hrN}호` : null, 구종: pit ? pit.name : null, 구속: kmh ? `${kmh}km/h` : null, 주자: info.runName || null });
            const GM = { K: ["C_K", kmh >= 148 && pit && pit.name === "직구" ? "A_K_FAST" : "A_K", 0.55], BB: [r ? "C_BB_RUN" : "C_BB", "A_BB", 0.5], HR: [r >= 4 ? "C_HR_GRAND" : "C_HR", "A_HR", 0.8],
                "1B": [r && chance(0.5) ? "C_HIT_RUN" : "C_1B", r ? "A_RBI" : "A_HIT", r ? 0.7 : 0.45], "2B": [r && chance(0.5) ? "C_HIT_RUN" : "C_2B", r ? "A_RBI" : "A_XBH", 0.5], "3B": [r && chance(0.5) ? "C_HIT_RUN" : "C_3B", r ? "A_RBI" : "A_XBH", 0.5],
                GO: /병살/.test(txt) ? ["C_DP", "A_DP", 0.5] : ["C_GO", "A_GO", 0.4], FO: /희생/.test(txt) ? ["C_SF", "A_SF", 0.4] : ["C_FO", "A_FO", 0.4], E: ["C_E", "A_E", 0.6], WP: [r ? "C_WP_RUN" : "C_WP", "A_WP", 0.4], PO: ["C_PO", "A_PO", 0.5],
                SB: ok ? ["C_SB_OK", "A_SB_OK", 0.5] : ["C_SB_FAIL", "A_SB_FAIL", 0.5], BUNT: [ok ? "C_BUNT_OK" : "C_BUNT_FAIL", "A_BUNT", 0.5] }[ev];
            const avoid = sceneAvoid(ev, info.pre, pit), X = info.x || {}, tn = X.tag && E.P(X.tag.id) ? E.P(X.tag.id).name : "주자", fn = X.fine && E.P(X.fine.id) ? E.P(X.fine.id).name : "";
            // v0.36 새 상황은 정해진 묶음 대신 그 장면에 맞는 말만 함
            const sp = ev === "HBP" ? [[`몸에 맞았습니다! ${nm}, 1루로 나갑니다.${r ? " 밀어내기 한 점!" : ""}`, `아, 타자를 맞혔습니다. 몸에 맞는 볼입니다.${r ? " 한 점 들어옵니다!" : ""}`], ["몸쪽 공이 너무 깊었어요."]]
                : ev === "KD" ? (X.safe ? [[`헛스윙, 그런데 공이 빠졌습니다! ${nm} 1루로 뜁니다, 세이프!`], ["삼진을 잡고도 주자를 내보냈습니다."]] : [["헛스윙, 공이 빠졌습니다! 포수가 잡아 1루로, 아웃!"], ["포수가 침착하게 처리했습니다."]])
                : /홈 태그아웃/.test(txt) ? [[`${tn}, 홈으로 뜁니다! 홈 송구, 태그, 아웃!${r ? ` 앞 주자는 들어와 ${r}점.` : ""}`, `홈 승부! 아웃입니다! ${tn}, 홈에서 잡힙니다!${r ? ` ${r}점은 인정됩니다.` : ""}`], ["정확한 송구였습니다.", "승부를 걸었는데 송구가 더 빨랐어요."]]
                : /주자도 2루/.test(txt) ? [["헛스윙 삼진, 주자도 2루에서 아웃! 순식간에 아웃 두 개!"], ["치고 달리기가 실패했습니다."]] : /2루 세이프/.test(txt) ? [["삼진, 하지만 뛰던 주자는 2루에서 세이프!"], ["주자가 좋은 출발을 했습니다."]]
                : /스퀴즈/.test(txt) ? [["번트! 3루 주자 홈으로! 세이프! 스퀴즈 성공!", "스퀴즈입니다! 3루 주자가 홈을 밟습니다!"], ["과감한 작전이 그대로 통했습니다."]]
                : /귀루 실패/.test(txt) ? [["뜬공, 잡았습니다! 1루로 송구, 주자도 아웃! 돌아오지 못했습니다!"], ["치고 달리기에서 가장 나쁜 결과입니다."]]
                : X.infh ? [[`내야 깊은 타구, 1루로 던집니다, 세이프! 내야안타!${r ? ` ${r}점!` : ""}`], ["발이 만든 안타입니다."]]
                : ev === "SB" && X.steal ? (ok ? [[/이중/.test(txt) ? "주자 둘이 함께 뜁니다! 모두 세이프! 이중 도루!" : "3루로 뜁니다! 세이프! 3루 도루 성공!"], ["투수의 동작을 완전히 읽었네요."]] : [["3루로 뜁니다! 송구, 태그, 아웃! 3루 도루 실패!"], ["포수가 빨리 던졌습니다."]])
                : X.fine && !/병살|희생/.test(txt) ? (X.fine.k === "dive" ? [[`몸을 날립니다! ${fn}, 잡았습니다! 호수비!`, `다이빙 캐치! ${jo(fn, "이/가")} 막아 냅니다!`], ["안타가 될 타구였습니다. 대단한 수비예요."]] : [[`큽니다! 담장 앞, ${fn}, 잡았습니다!`], ["조금만 더 뻗었으면 넘어갔습니다."]]) : null;
            if (sp) { C(...sp[0]); A(0.6, ...sp[1]); }
            let gc = !sp && GM && chance(0.75) ? gl(GM[0], gV, null, avoid) : null;
            if (gc && ev === "HR" && gc.indexOf(nm) < 0 && nm) gc += ` ${jo(nm, "이/가")} 때렸습니다!`;
            if (gc && r && ev !== "HR" && !/[0-9]점|홈인|들어/.test(gc)) gc += runsKo;
            if (gc) { out.push(L("C", gc)); if (chance(GM[2])) { const ga = gl(GM[1], gV, null, avoid); if (ga) out.push(L("A", ga)); } }
            else if (!sp) {
            if (ev === "K") { C(`${pn}, 삼진입니다!`, `${kmh}km/h ${pn}! 삼진 아웃!`, `삼진! ${jo(nm, "이/가")} 물러납니다.`); A(0.35, `${jo(pn, "이/가")} 정말 좋았습니다. 타자가 손을 쓸 수 없었어요.`, "볼 배합의 승리입니다. 결정구가 완벽했어요."); }
            else if (ev === "BB") { C(`볼넷. ${nm}, 걸어 나갑니다.${r ? " 밀어내기로 한 점!" : ""}`, `볼넷입니다.${r ? " 밀어내기, 한 점 들어옵니다!" : ""}`); A(0.3, "제구가 흔들리고 있어요. 볼넷은 항상 화근이 됩니다.", "선구안이 좋았습니다. 끝까지 공을 봤어요."); }
            else if (ev === "HR") { const k = HRK[Math.min(4, r)] || "", hr = b0 && b0.st ? b0.st.hr : 0; C(`쳤습니다! 큽니다! 넘어갑니다! ${nm}의 ${k} 홈런!${hr ? ` 시즌 ${hr}호!` : ""}`, `잘 맞았습니다! 담장을 넘어갑니다! ${k} 홈런!${hr ? ` 시즌 ${hr}호!` : ""}`); A(0.8, "실투를 놓치지 않았습니다. 완벽한 스윙이었어요.", `${jo(pn, "이/가")} 한가운데로 몰렸어요. 이런 공은 넘어갑니다.`, "맞는 순간 홈런임을 알 수 있었습니다."); }
            else if (ev === "1B" || ev === "2B" || ev === "3B") { const h = ev === "1B" ? "안타" : ev === "2B" ? "2루타" : "3루타"; C(`쳤습니다! ${h}!${runsKo}`, `${nm}, ${h}입니다!${runsKo}`, `받아쳤습니다, ${h}!${runsKo}`); A(r ? 0.6 : 0.25, r ? "주자를 불러들이는 값진 타점입니다." : "타이밍이 정확했어요.", ev === "1B" ? "가볍게 밀어 쳤습니다. 좋은 타격이에요." : "외야를 갈랐습니다. 장타력이 돋보여요."); }
            else if (ev === "GO") { if (/병살/.test(txt)) { C("땅볼, 2루 아웃, 1루도 아웃! 병살타입니다!", "병살타! 순식간에 아웃 카운트 두 개가 올라갑니다."); A(0.5, "내야 수비의 호흡이 좋았습니다.", "투수에게는 가장 반가운 결과죠."); } else { C(`땅볼, 1루 송구 아웃.${runsKo}`, `내야 땅볼, 아웃입니다.${runsKo}`); A(0.15, "낮은 공을 건드려 땅볼이 됐습니다."); } }
            else if (ev === "FO") { if (/희생/.test(txt)) { C("뜬공, 잡았습니다. 3루 주자 태그업, 홈인! 희생플라이!", "희생플라이! 한 점 들어옵니다."); A(0.4, "팀을 위한 타격이었습니다."); } else { C("높이 뜬 공, 잡았습니다. 아웃.", `뜬공 아웃. ${jo(nm, "이/가")} 물러납니다.`, /^(LF|CF|RF)$/.test((info.pre || {}).fld || "") ? "외야 뜬공, 아웃입니다." : "내야에 높이 뜬 공, 아웃입니다."); A(0.15, "타이밍이 조금 빨랐어요."); } }
            else if (ev === "E") { C(`아, 놓쳤습니다! 수비 실책!${runsKo}`, `공을 흘렸습니다! 실책으로 출루합니다.${runsKo}`); A(0.6, "이런 실수 하나가 경기를 바꾸곤 합니다.", "서두르다가 공을 놓쳤어요."); }
            else if (ev === "WP") { C(`공이 빠졌습니다! 폭투, 주자 진루!${r ? " 홈까지 들어옵니다!" : ""}`, `폭투입니다! 주자가 한 베이스씩 갑니다.${r ? ` ${r}점!` : ""}`); A(0.4, "포수가 막기 어려운 공이었습니다."); }
            else if (ev === "PO") { C("견제! 아웃입니다! 견제사!", "1루 견제, 주자가 걸렸습니다! 아웃!"); A(0.5, "리드가 너무 길었어요.", "투수의 견제 동작이 빨랐습니다."); }
            else if (ev === "SB") { if (/성공/.test(txt)) { C("주자 뜁니다! 2루 세이프! 도루 성공!", "도루! 세이프입니다!"); A(0.35, "스타트가 완벽했습니다."); } else { C("주자 뜁니다! 2루 송구, 태그 아웃! 도루 실패!", "도루 시도, 아웃입니다!"); A(0.35, "포수의 송구가 정확했어요."); } }
            else if (ev === "BUNT") { if (/성공/.test(txt)) { C("번트, 잘 댔습니다. 희생번트 성공.", "희생번트, 주자를 보냅니다."); A(0.2, "작전을 정확히 수행했습니다."); } else { C("번트, 선행 주자가 아웃됩니다. 번트 실패.", "번트 실패입니다."); A(0.3, "번트가 너무 강했어요."); } }
            }
            const a = info.after, b = info.before, lead0 = Math.sign(b.sc[0] - b.sc[1]), lead1 = Math.sign(a.sc[0] - a.sc[1]);
            if (ev === "HR" && b0 && E.carTot) { const n = E.carTot(b0, "hr"); if (n >= 100 && n % 50 === 0) out.push(L("C", `${nm}, 통산 ${n}호 홈런입니다!`)); }
            const sV = Object.assign({}, gV, { 점수: `${a.sc[0]} 대 ${a.sc[1]}`, 이긴팀: a.sc[0] === a.sc[1] ? null : E.T(a.sc[0] > a.sc[1] ? g.a : g.h).short });
            if (r && lead0 !== lead1) { const k = lead1 === 0 ? "C_TIE" : lead0 === 0 ? "C_LEAD" : "C_FLIP", t = chance(0.75) ? gl(k, sV) : null;
                out.push(L("C", t ? (t.indexOf(sV.점수) < 0 ? `${t} ${sV.점수}!` : t) : lead1 === 0 ? `동점입니다! ${a.sc[0]} 대 ${a.sc[1]}!` : lead0 === 0 ? `균형이 깨집니다! ${a.sc[0]} 대 ${a.sc[1]}!` : `경기가 뒤집혔습니다! ${a.sc[0]} 대 ${a.sc[1]}!`));
                if (k === "C_FLIP" && chance(0.4)) { const t2 = gl("A_FLIP", sV); if (t2) out.push(L("A", t2)); } }
            if (info.done) { const w = sV.이긴팀, wo = w && !b.top && a.sc[1] > a.sc[0] && b.inn >= 9, t = chance(0.75) ? gl(!w ? "C_GAME_TIE" : wo ? "C_WALKOFF" : "C_GAME_END", sV) : null;
                if (t) { out.push(L("C", t)); out.push(L("C", w ? `${jo(w, "이/가")} 이깁니다. 최종 점수 ${sV.점수}.` : `최종 점수 ${sV.점수}, 무승부입니다.`)); if (w && chance(0.5)) { const t2 = gl("A_GAME_END", sV); if (t2) out.push(L("A", t2)); } }
                else out.push(L("C", w ? `경기 종료! ${w}의 승리입니다. 최종 점수 ${a.sc[0]} 대 ${a.sc[1]}.` : `경기 종료, ${a.sc[0]} 대 ${a.sc[1]} 무승부입니다.`)); }
            else if (a.inn !== b.inn || a.top !== b.top) {
                const half = g.lines[b.top ? 0 : 1][b.inn - 1] || 0, perfect = !half && halfN[hk] === 3;      // 삼자범퇴 = 세 타자로 끝
                const t = chance(0.75) ? gl(perfect ? "C_INN_END_ZERO" : "C_INN_END", Object.assign({}, sV, { 회: `${b.inn}회${b.top ? "초" : "말"}` }), null, half ? /막아|무실점|실점 없이|실점을 허용하지/ : /점수를|득점|추가점/) : null;
                out.push(L("C", t ? (t.indexOf(sV.점수) < 0 ? `${t} ${sV.점수}.` : t) : pick([`쓰리아웃, 공수 교대입니다. ${a.sc[0]} 대 ${a.sc[1]}.`, `${b.inn}회${b.top ? "초가" : "말이"} 끝났습니다. ${a.sc[0]} 대 ${a.sc[1]}.`])));
                // 이닝 사이 가끔 캐스터 · 해설 대화
                if (chance(spdNow() < 1.5 ? 0.35 : 0.15)) { const tot = a.sc[0] + a.sc[1], ts = ["T_BASEBALL", "T_CROWD", ctx.env() === "rain" ? "T_RAIN" : ctx.env() === "day" ? "T_DAY" : "T_NIGHT"];
                    if (b.inn >= 5 && tot <= 2) ts.push("T_PITCHERS_DUEL", "T_PITCHERS_DUEL"); if (tot >= 12) ts.push("T_SLUGFEST", "T_SLUGFEST"); if (b.inn >= 4 && b.inn <= 6) ts.push("T_MID"); if (b.inn >= 7) ts.push("T_LATE");
                    out.push(...talk(pick(ts), sV)); }
            }
            return out;
        }
        // 음성 만들기는 미리 시작해 두고(줄마다), 차례가 오면 재생. 2.5초 안에 준비되지 않으면 그 줄은 자막만
        // ---- 해설 길이 맞추기: 실제 음성 길이로 "1초에 몇 글자"를 배워(cps), 장면 길이(관전 속도)에 맞는 문장만 씀 ----
        let cps = 7.0, cpsW = 6.6, curMax = 0, aMiss = 0; try { const w = +localStorage.getItem("game.baseball.cpsw"); if (w > 3 && w < 14) cpsW = w;  const v = +localStorage.getItem("game.baseball.cps"); if (v > 3 && v < 14) cps = v; } catch (e) { }
        const cpsNow = () => (webOn() ? cpsW : cps), estSec = (l) => l.say.length / cpsNow() + 0.3;
        function fitLines(fn, budget) {
            curMax = Math.max(12, Math.round((budget - 0.3) * cpsNow() * 0.7)); let ls; try { ls = fn(); } finally { curMax = 0; }
            let tot = ls.reduce((t, l) => t + estSec(l), 0);
            const hadA = ls.some((l) => l.who === "A");
            if (spdNow() < 1.5) budget *= 1.8;      // 1 · 2배속: 다음 투구 화면까지 말이 이어져도 됨 (실제 중계처럼) — 전에는 한 문장만 들어가서 해설위원 말이 늘 빠졌음
            const keepA = aMiss >= 2;      // 해설위원이 두 번 연속 빠졌으면 이번엔 길어도 남김
            for (let i = ls.length - 1; i > 0 && tot > budget; i--) if (ls[i].who === "A" && !(keepA && ls.filter((l) => l.who === "A").length === 1)) { tot -= estSec(ls[i]); ls.splice(i, 1); }      // 넘치면 해설위원 말을 뺌
            if (hadA) aMiss = ls.some((l) => l.who === "A") ? 0 : aMiss + 1;
            while (tot > budget && ls.length > 2) { const i = ls.findIndex((l, j) => j > 0 && j < ls.length - 1 && l.who === "C"); if (i < 0) break; tot -= estSec(ls[i]); ls.splice(i, 1); }      // 그래도 넘치면 캐스터 가운데 말을 뺌      // 그래도 넘치면 가운데 말을 뺌 (처음 말과 마지막 점수 · 이닝 끝 말은 남김)
            return ls;
        }
        const spdNow = () => ctx.speed() || 1;
        const vcache = new Map();      // 같은 문장 · 같은 목소리는 한 번 만든 소리를 다시 씀 (최근 150개)
        function synth(l) {
            if (l.audio || l.mute) return; const V = api(); if (!(V && appOn() && on && snd.on && snd.ready)) return;
            const k = VOICE[l.who] + "|" + l.say; if (vcache.has(k)) { l.audio = vcache.get(k); vcache.delete(k); vcache.set(k, l.audio); return; }
            l.audio = V("say", { text: l.say, voice: VOICE[l.who], speed: SPEED[l.who] }).then((r) => { if (r && r.dropped) { vcache.delete(k); return null; } if (!r || !r.success || !r.wav) { fails++; vcache.delete(k); return null; } fails = 0; return snd.decode(r.wav); }).catch(() => { fails++; vcache.delete(k); return null; });
            vcache.set(k, l.audio); if (vcache.size > 150) vcache.delete(vcache.keys().next().value);
        }
        function prep(lines, first) { for (const l of lines) l.gen = gen; if (first && lines[0]) synth(lines[0]); return lines; }      // 미리 만드는 것은 첫 문장만
        function showCap(l, ms) { ctx.cap.innerHTML = `<span style="color:${l.who === "C" ? "#f6e05e" : "#90cdf4"};font-size:.8em;margin-right:.6em">${NAME[l.who]}</span>${l.cap}`; ctx.cap.style.opacity = 1; clearTimeout(capT); capT = setTimeout(() => (ctx.cap.style.opacity = 0), ms); }
        function next() {
            if (cur || !queue.length) return; const l = queue.shift(); if (l.gen !== gen && l.skippable) return next(); cur = l; synth(l); if (queue[0]) synth(queue[0]);
            const fin = () => { if (cur === l) { cur = null; snd.duck(false); setTimeout(next, 180); } }, textMs = 1100 + l.cap.length * 95;
            if (!l.audio && !l.mute && snd.on && webOn()) {      // 브라우저 음성으로 읽기 (웹)
                const rate = spdNow() < 1.2 ? 1 : spdNow() < 1.5 ? 1.1 : 1.25; showCap(l, estSec(l) * 1000 + 2500); snd.duck(true);
                const h = BV.speak(l.say, l.who, { rate, big: l.big, done(ok, sec) { if (ok && sec > 0.4 && l.say.length > 4) { cpsW = cpsW * 0.85 + (l.say.length / sec) * 0.15; try { localStorage.setItem("game.baseball.cpsw", cpsW.toFixed(2)); } catch (e) { } } if (ok) { showCap(l, 500); fin(); } else { snd.duck(false); showCap(l, textMs); setTimeout(fin, textMs); } } });
                l.src = { stop() { h.stop(); fin(); } }; return;
            }
            if (!l.audio) { showCap(l, textMs); setTimeout(fin, textMs); return; }
            let done = false; const to = setTimeout(() => { if (!done) { done = true; showCap(l, textMs); setTimeout(fin, textMs); } }, window.totalLocal ? 2500 : 5000);
            l.audio.then((buf) => { if (done) return; done = true; clearTimeout(to); if (!buf || l.gen !== gen && l.skippable) { showCap(l, textMs); setTimeout(fin, buf ? 0 : textMs); return; } if (buf.duration > 0.4 && l.say.length > 4) { cps = cps * 0.85 + (l.say.length / buf.duration) * 0.15; try { localStorage.setItem("game.baseball.cps", cps.toFixed(2)); } catch (e) { } } showCap(l, buf.duration * 1000 + 500); snd.duck(true); l.src = snd.voice(buf, BV ? BV.opt.vol : 1.0, fin); if (!l.src) setTimeout(fin, textMs); });
        }
        return {
            get busy() { return !!cur || queue.length > 0; }, retry() { fails = 0; warmed = false; }, get on() { return on; }, get voice() { return appOn() || webOn(); }, get kind() { return appOn() ? (window.totalLocal ? "app" : "ai") : webOn() ? "web" : "cap"; },
            // v0.29 공 하나하나 중계 (경기 전체 보기). 앞말이 아직 이어지면 끼어들지 않음
            pitch(kind, b, st, side, last) { if (!on || spdNow() >= 1.8) return; if (cur || queue.length) return; let ls = pitchTalk(kind, b, st, side); if (last) ls = ls.filter((l) => l.who === "C" || l.say.length <= 16); if (!ls.length) return;      /* 곧 결과가 나올 공 뒤에는 긴 해설을 넣지 않음 (말이 끊기지 않게) */ ls.forEach((l) => { l.skippable = true; }); prep(ls, true); queue.push(...ls); next(); },
            // 감독 지시를 중계석이 알아차림
            event(k, V) { if (!on) return; const e = EVENTS[k]; if (!e) return; const ls = [], f = (t) => fillT(t, V || {}); if (e.C) ls.push(L("C", f(pick(e.C)))); if (e.A) ls.push(L("A", f(pick(e.A)))); ls.forEach((l, i) => (l.skippable = i > 0)); prep(ls, true); queue.push(...ls); next(); },
            _facts: (g) => facts(g, E.P(E.curBatter(g)), E.P(E.curPitcher(g))), _pitch: (...a) => pitchTalk(...a), _bank: (b) => { bank = b; },
            set(b) { on = b; try { localStorage.setItem("game.baseball.cmt", b ? "1" : "0"); } catch (e) { } if (!b) this.stop(); },
            stop() { gen++; queue = []; if (AI) AI.drop(); clearTimeout(introT); if (cur && cur.src) { try { cur.src.stop(); } catch (e) { } } cur = null; ctx.cap.style.opacity = 0; },
            warm() { const V = appOn() && api(); if (V && !warmed) { warmed = true; try { V("warm"); } catch (e) { } } },
            // 새 타석 화면이 맞춰졌을 때: 앞 타석의 남은 말(해설위원 한마디 등)은 버리고 타자 소개
            intro(g) { if (!on || g.done) return; const k = [g.inn, g.top, g.outs, E.curBatter(g), g.bases.join()].join("|"); if (k === lastIntro) return; lastIntro = k; gen++; queue = queue.filter((l) => !l.skippable);
                clearTimeout(introT); introT = setTimeout(() => { if (lastIntro !== k) return; const open1 = g.inn === 1 && g.top && !g.outs && !g.bases.some((x) => x) && !(g.box[E.curBatter(g)] || {}).pa && !g.sc[0], ls = fitLines(() => intro(g), (open1 ? 9 : 4.5) / spdNow() + 1.2); ls.forEach((l) => { l.skippable = true; if (spdNow() >= 1.8) l.mute = true; }); prep(ls, true); queue.push(...ls); next(); }, spdNow() >= 1.8 ? 120 : 280); },      // 타석을 빠르게 넘길 때는 마지막 것만 말함
            // 타석이 시작될 때 결과 문장을 미리 만들어 음성 합성을 걸어 둠 → fire() 에서 재생
            ready(info, g, pit) {
                if (!on) { this.pending = null; return; }
                const big = info.ev === "HR" || (info.runs || 0) > 0 || info.done || (info.before && info.after && (info.after.top !== info.before.top || info.after.inn !== info.before.inn));      // 홈런 · 득점 · 경기 끝 · 이닝 끝
                const ls0 = fitLines(() => outcome(info, g, pit), (info.ev === "HR" ? 12 : info.done ? 10 : 6.5) / spdNow() + 1), ls = ls0; if (info.ev === "HR" || (info.runs || 0) > 0 || info.done) ls.forEach((l) => { if (l.who === "C") l.big = true; });
                if (spdNow() >= 1.8 && !big) ls.forEach((l) => (l.mute = true));      // 3 · 4배속: 평범한 타석은 자막만
                this.pending = prep(ls, true);
            },
            fire() { const ls = this.pending; this.pending = null; if (!ls || !ls.length) return; queue = queue.filter((l) => !l.skippable); if (cur && cur.skippable && cur.src) { try { cur.src.stop(); } catch (e) { } } ls.forEach((l, i) => (l.skippable = i > 0 && l.who === "A" && spdNow() >= 1.8)); queue.push(...ls); next(); },
            note(who, cap) { if (!on) return; const ls = prep([L(who, cap)], true); queue.push(...ls); next(); },
            line(b, V) { return gl(b, V); }, _avoid: sceneAvoid,
            _lines: { intro, outcome }, _fit: (fn, b) => fitLines(fn, b), _cps: () => cps,
        };
    })();
    return { snd, cmt };
} };
})();
