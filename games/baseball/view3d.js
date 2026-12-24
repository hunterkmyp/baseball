/* 야구 감독 — 3D 중계 화면 (view3d)
 * three.js(window.R3D_THREE) + Blender 로 만든 구장 · 선수 모델(window.BB3D_ASSETS)을 써서 경기 장면을 그림.
 * 좌표: 구장 좌표 (fx, fy) = 홈플레이트 원점 · fy 중견수 방향 · fx 1루 쪽 (m). three 좌표 = (fx, 높이, -fy).
 */
(function () {
"use strict";
const DEG = Math.PI / 180, D = 27.43 / Math.SQRT2;
const BASES = [[0, 0], [D, D], [0, 2 * D], [-D, D]];                 // 홈 · 1루 · 2루 · 3루
const FPOS = { P: [0, 18.1], C: [0, -1.6], "1B": [16.5, 23.5], "2B": [8.5, 34], SS: [-9, 34], "3B": [-16.5, 23.5], LF: [-38, 76], CF: [0, 93], RF: [38, 76] };
const wallR = (deg) => 100 + 22 * Math.cos(2 * deg * DEG);

function create(E) {
    const { THREE: T, GLTFLoader } = window.R3D_THREE, A = window.BB3D_ASSETS;
    const F = (fx, fy, h) => new T.Vector3(fx, h || 0, -fy);
    const lerp = (a, b, u) => a + (b - a) * u, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    const smooth = (u) => u * u * (3 - 2 * u);
    // 열쇠값 사이 보간: kf(u, [[u0, v0], [u1, v1], ...]) — v 는 숫자 또는 배열
    function kf(u, keys) {
        if (u <= keys[0][0]) return keys[0][1];
        for (let i = 1; i < keys.length; i++) if (u <= keys[i][0]) {
            const [u0, a] = keys[i - 1], [u1, b] = keys[i], w = smooth((u - u0) / (u1 - u0));
            return Array.isArray(a) ? a.map((x, k) => lerp(x, b[k], w)) : lerp(a, b, w);
        }
        return keys[keys.length - 1][1];
    }

    // 소리와 해설은 voice.js (2D 중계판과 함께 씀). 자막 칸은 화면 틀이 만들어진 뒤에 붙음
    const castCtx = { cap: null, speed: () => speed, env: () => envMode, pitch: () => curPitch }, { snd, cmt } = window.BBCast.create(E, castCtx);
    // ---------- 화면 틀 ----------
    const dom = document.createElement("div");
    dom.style.cssText = "position:relative;width:min(100cqw,calc(100cqh*16/9));aspect-ratio:16/9;border-radius:12px;overflow:hidden;background:#05070c";
    const renderer = new T.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    renderer.outputColorSpace = T.SRGBColorSpace; renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFSoftShadowMap;
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    dom.appendChild(renderer.domElement);
    const hud = document.createElement("div"); hud.style.cssText = "position:absolute;inset:0;pointer-events:none;font-family:'Malgun Gothic','Apple SD Gothic Neo',sans-serif;color:#fff";
    hud.innerHTML = `<div data-h="bug" style="position:absolute;left:2.2%;top:3.2%;display:flex;align-items:stretch;font-size:1.25em;font-weight:700;box-shadow:0 .2em .8em #0008;border-radius:.3em;overflow:hidden"></div>
      <div data-h="low" style="position:absolute;left:50%;bottom:5%;transform:translateX(-50%);display:flex;gap:.6em;font-size:1.15em;transition:opacity .4s;opacity:0"></div>
      <div data-h="res" style="position:absolute;left:50%;top:16%;transform:translateX(-50%);font-size:2.3em;font-weight:900;padding:.15em .8em;background:linear-gradient(90deg,#0000,#0b0f15e6 15%,#0b0f15e6 85%,#0000);color:#fff7c2;white-space:nowrap;transition:opacity .25s;opacity:0;text-shadow:0 .08em .2em #000"></div>
      <div data-h="live" style="position:absolute;right:2.2%;top:3.2%;font-size:.95em;font-weight:700;background:#c53030;padding:.1em .6em;border-radius:.25em;letter-spacing:.08em">● LIVE</div>
      <div data-h="snd" title="소리 켜기/끄기" style="position:absolute;right:2.2%;top:9%;font-size:1.25em;background:#0b0f15d0;padding:.12em .5em;border-radius:.3em;cursor:pointer;pointer-events:auto;user-select:none"></div>
      <div data-h="cmt" title="해설 켜기/끄기" style="position:absolute;right:2.2%;top:15%;font-size:1.25em;background:#0b0f15d0;padding:.12em .5em;border-radius:.3em;cursor:pointer;pointer-events:auto;user-select:none"></div>
      <div data-h="cap" style="position:absolute;left:50%;bottom:14%;transform:translateX(-50%);max-width:86%;font-size:1.3em;font-weight:700;background:#0b0f15e6;padding:.3em 1em;border-radius:.3em;text-align:center;transition:opacity .3s;opacity:0;text-shadow:0 .06em .15em #000"></div>
      <div data-h="pit" style="position:absolute;left:2.2%;top:17%;font-size:1.05em;font-weight:700;background:#0b0f15e0;padding:.2em .7em;border-radius:.25em;transition:opacity .3s;opacity:0;white-space:nowrap"></div>
      <div data-h="rep" style="position:absolute;right:2.2%;top:22%;font-size:1.3em;font-weight:900;letter-spacing:.12em;color:#fff;background:#2b6cb0e6;padding:.12em .7em;border-radius:.25em;opacity:0;transition:opacity .2s">REPLAY</div>
      <div data-h="fade" style="position:absolute;inset:0;background:#000;opacity:0;transition:opacity .22s"></div>
      <div data-h="load" style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:1.6em;background:#05070c">구장 불러오는 중…</div>`;
    dom.appendChild(hud);
    const H = {}; hud.querySelectorAll("[data-h]").forEach((e) => (H[e.dataset.h] = e)); castCtx.cap = H.cap;
    const sndBtn = () => { H.snd.textContent = snd.on ? "🔊 소리" : "🔇 소리"; }; sndBtn(); H.snd.addEventListener("click", (e) => { e.stopPropagation(); snd.init(); snd.set(!snd.on); sndBtn(); });
    dom.addEventListener("pointerdown", () => snd.init());
    const cmtBtn = () => { H.cmt.textContent = (cmt.on ? "🎙 해설" : "🚫 해설") + ({ app: "", ai: " (AI 음성)", web: " (웹 음성)", cap: " (자막)" })[cmt.kind]; }; cmtBtn(); H.cmt.addEventListener("click", (e) => { e.stopPropagation(); snd.init(); cmt.set(!cmt.on); cmtBtn(); });

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(30, 16 / 9, 0.5, 900);
    // 하늘: 경기마다 야간 · 낮 · 비 가운데 하나
    const skyC = document.createElement("canvas"); skyC.width = 4; skyC.height = 256; const skyT = new T.CanvasTexture(skyC); skyT.colorSpace = T.SRGBColorSpace; scene.background = skyT;
    function setSky(a, b, c) { const x = skyC.getContext("2d"), g = x.createLinearGradient(0, 0, 0, 256); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, 4, 256); skyT.needsUpdate = true; }
    setSky("#01030a", "#071226", "#1a2c4d");
    // 빛: 조명탑 느낌 (그림자는 한 방향만)
    const hemi = new T.HemisphereLight(0xbfd0ff, 0x24402a, 1.15); scene.add(hemi); const glows = [];
    const sun = new T.DirectionalLight(0xfff4e0, 2.3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
    scene.add(sun); scene.add(sun.target);
    const fill = new T.DirectionalLight(0xdfe8ff, 1.2); fill.position.set(-80, 60, -10); scene.add(fill);
    const fill2 = new T.DirectionalLight(0xdfe8ff, 0.8); fill2.position.set(60, 50, -140); scene.add(fill2);
    const camFill = new T.DirectionalLight(0xfff0e0, 0.55); camFill.position.set(0, 0.6, 1); camera.add(camFill); camFill.target.position.set(0, 0, -1); camera.add(camFill.target); scene.add(camera);      // v0.24: 카메라 쪽에서 비추는 약한 보조광 (중계 카메라 조명처럼 얼굴 앞을 밝힘)
    function focusShadow(p, size) {       // 그림자 범위를 장면 중심으로 옮김
        sun.target.position.copy(p); sun.position.set(p.x + 45, 70, p.z + 35);
        const s = sun.shadow.camera; s.left = -size; s.right = size; s.top = size; s.bottom = -size; s.near = 10; s.far = 200; s.updateProjectionMatrix();
    }

    // ---------- v0.27 환경광: 경기마다 하늘 · 조명탑 · 관중석 · 땅이 있는 작은 장면을 만들어 모든 재질에 비치게 함 ----------
    const pmrem = new T.PMREMGenerator(renderer); let envRT = null;
    function makeEnv(mode) {
        const es = new T.Scene(), geo = new T.BoxGeometry(1, 1, 1), add = (x, y, z, sx, sy, sz, c, k) => { const m = new T.Mesh(geo, new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(k), side: T.DoubleSide })); m.position.set(x, y, z); m.scale.set(sx, sy, sz); es.add(m); };
        const day = mode === "day", night = mode === "night";
        es.background = new T.Color(day ? 0x86b8ea : night ? 0x0a1220 : 0x8d96a2).multiplyScalar(day ? 1.25 : night ? 1 : 1.1);
        add(0, -3, 0, 90, 1, 90, 0x5d6b3c, day ? 0.85 : night ? 0.5 : 0.5); add(0, -2.4, 0, 14, 0.1, 14, 0x8a5f40, day ? 0.9 : night ? 0.6 : 0.5);      // 잔디 · 흙에서 올라오는 빛
        for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(Math.sin(a) * 34, 2, Math.cos(a) * 34, 19, 9, 1, day ? 0x6b7280 : 0x2a3140, day ? 0.7 : 0.55); es.children[es.children.length - 1].rotation.y = a; }      // 관중석 띠
        if (night) for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.4; add(Math.sin(a) * 30, 17, Math.cos(a) * 30, 9, 4.5, 1, 0xfff3dc, 17); es.children[es.children.length - 1].lookAt(0, 0, 0); }      // 조명탑 여섯
        else if (day) add(20, 32, 16, 7, 7, 7, 0xfff2d0, 26); else add(0, 34, 0, 50, 1, 50, 0xdfe6ee, 1.6);
        const rt = pmrem.fromScene(es, 0.02, 0.1, 200); es.traverse((o) => { if (o.material) o.material.dispose(); }); geo.dispose();
        if (envRT) envRT.dispose(); envRT = rt; scene.environment = rt.texture; scene.environmentIntensity = day ? 0.62 : night ? 0.6 : 0.8;
    }
    // ---------- v0.27 후처리: 구석 그늘(AO) · 뒷배경 흐림 · 빛 번짐 · 색 보정 ----------
    const post = (() => {
        const FS = "varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }", cam2 = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1), sc2 = new T.Scene(), quad = new T.Mesh(new T.PlaneGeometry(2, 2)); quad.frustumCulled = false; sc2.add(quad);
        const rt = (o) => new T.WebGLRenderTarget(4, 4, Object.assign({ type: T.HalfFloatType, depthBuffer: false }, o));
        const main = rt({ samples: 4, depthBuffer: true }); main.depthTexture = new T.DepthTexture(4, 4, T.UnsignedIntType);
        const ao = rt(), ao2 = rt(), q1 = rt(), q2 = rt(), b1 = rt(), b2 = rt(), U = (o) => { const u = {}; for (const k in o) u[k] = { value: o[k] }; return u; };
        const mat = (u, f) => new T.ShaderMaterial({ uniforms: U(u), vertexShader: FS, fragmentShader: "varying vec2 vUv;\n" + f, depthTest: false, depthWrite: false });
        const LIN = "uniform sampler2D tDepth; uniform vec2 nf; float lin(vec2 u){ float d = texture2D(tDepth, u).x; return nf.x * nf.y / (nf.y - d * (nf.y - nf.x)); }\n";
        const mAO = mat({ tDepth: main.depthTexture, nf: new T.Vector2(), px: new T.Vector2(), tanH: new T.Vector2(), rad: 0.5 }, LIN + `uniform vec2 px, tanH; uniform float rad;
            vec3 vp(vec2 u){ float z = lin(u); return vec3((u * 2.0 - 1.0) * tanH * z, -z); }
            void main(){ vec3 P = vp(vUv); if (-P.z > nf.y * 0.6) { gl_FragColor = vec4(1.0); return; }
                vec3 r = vp(vUv + vec2(px.x, 0.0)) - P, l = P - vp(vUv - vec2(px.x, 0.0)), t = vp(vUv + vec2(0.0, px.y)) - P, b = P - vp(vUv - vec2(0.0, px.y));
                vec3 N = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(t.z) < abs(b.z) ? t : b));
                vec2 R = clamp(rad / (2.0 * tanH * -P.z), px * 3.0, vec2(0.12)); float a0 = 6.2831 * fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)))), s = 0.0;
                for (int i = 0; i < 14; i++) { float f = (float(i) + 0.5) / 14.0, a = a0 + f * 6.2831 * 4.0; vec3 v = vp(vUv + vec2(cos(a), sin(a)) * R * f) - P; float d2 = dot(v, v); s += max(0.0, dot(v, N) - 0.012 - 0.0004 * -P.z) / (d2 + 0.02) * step(d2, rad * rad * 1.6); }
                gl_FragColor = vec4(clamp(1.0 - s * 0.05, 0.0, 1.0), -P.z, 0.0, 1.0); }`);
        const mBl = mat({ t: null, dir: new T.Vector2() }, "uniform sampler2D t; uniform vec2 dir; void main(){ vec2 c = texture2D(t, vUv).xy; float s = c.x, w = 1.0; for (int i = 1; i < 4; i++) for (int k = -1; k < 2; k += 2) { vec2 v = texture2D(t, vUv + dir * float(i * k)).xy; float q = max(0.0, 1.0 - abs(v.y - c.y) * 4.0); s += v.x * q; w += q; } gl_FragColor = vec4(s / w, c.y, 0.0, 1.0); }");
        const COC = "uniform vec4 foc; float coc(float z){ return smoothstep(foc.x, foc.y, z) * foc.z; }\n";
        const mDn = mat({ t: main.texture, tDepth: main.depthTexture, nf: new T.Vector2(), foc: new T.Vector4(), px: new T.Vector2() }, LIN + COC + "uniform sampler2D t; uniform vec2 px; void main(){ vec4 s = vec4(0.0); for (int i = -1; i < 2; i += 2) for (int j = -1; j < 2; j += 2) { vec2 u = vUv + vec2(float(i), float(j)) * px; float c = coc(lin(u)) + 0.001; s += vec4(min(texture2D(t, u).rgb, vec3(6.0)) * c, c); } gl_FragColor = s * 0.25; }");
        const mBr = mat({ t: main.texture, px: new T.Vector2() }, "uniform sampler2D t; uniform vec2 px; void main(){ vec3 s = vec3(0.0); for (int i = -1; i < 2; i += 2) for (int j = -1; j < 2; j += 2) { vec3 c = min(texture2D(t, vUv + vec2(float(i), float(j)) * px).rgb, vec3(8.0)); float l = max(c.r, max(c.g, c.b)); s += c * smoothstep(1.05, 1.9, l); } gl_FragColor = vec4(s * 0.25, 1.0); }");
        const mGa = mat({ t: null, dir: new T.Vector2() }, "uniform sampler2D t; uniform vec2 dir; void main(){ vec4 s = texture2D(t, vUv) * 0.1964; s += (texture2D(t, vUv + dir * 1.411) + texture2D(t, vUv - dir * 1.411)) * 0.2969; s += (texture2D(t, vUv + dir * 3.294) + texture2D(t, vUv - dir * 3.294)) * 0.0945; s += (texture2D(t, vUv + dir * 5.176) + texture2D(t, vUv - dir * 5.176)) * 0.0104; gl_FragColor = s; }");
        const mOut = mat({ t: main.texture, tq: q1.texture, tb: b1.texture, ta: ao.texture, tDepth: main.depthTexture, nf: new T.Vector2(), foc: new T.Vector4(), aoK: 1, seed: 0, hp: new T.Vector2() }, LIN + COC + `uniform sampler2D t, tq, tb, ta; uniform float aoK, seed; uniform vec2 hp;
            float aoUp(float z){ float s = 0.0, w = 1e-5; for (int i = -1; i < 2; i++) for (int j = -1; j < 2; j++) { vec2 a = texture2D(ta, vUv + vec2(float(i), float(j)) * hp).xy; float q = 1.0 / (0.004 + abs(a.y - z)); q *= q; s += a.x * q; w += q; } return s / w; }
            void main(){ float z = lin(vUv); vec3 c = texture2D(t, vUv).rgb; c *= mix(vec3(1.0), mix(vec3(0.16, 0.13, 0.12), vec3(1.0), aoUp(z)), aoK * (1.0 - smoothstep(130.0, 240.0, z)));
                vec4 q = texture2D(tq, vUv); c = mix(c, q.rgb / max(q.a, 1e-4), coc(z)); c += texture2D(tb, vUv).rgb * 0.10;
                float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = max(vec3(0.0), mix(vec3(l), c, 1.06)); c = pow(c * 1.06, vec3(1.07));
                vec2 v = vUv - 0.5; c *= 1.0 - dot(v, v) * 0.42;
                gl_FragColor = vec4(c, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
                gl_FragColor.rgb += (fract(sin(dot(gl_FragCoord.xy + seed, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) * 0.014; }`);
        mOut.toneMapped = true; const sz = new T.Vector2(); let W = 0, Hh = 0;
        const draw = (m, to) => { quad.material = m; renderer.setRenderTarget(to); renderer.render(sc2, cam2); };
        return { on: true, render(lv) {
            renderer.getDrawingBufferSize(sz); const w = sz.x, h = sz.y;
            if (w !== W || h !== Hh) { W = w; Hh = h; main.setSize(w, h); for (const r of [ao, ao2]) r.setSize(w >> 1, h >> 1); for (const r of [q1, q2]) r.setSize(w >> 2, h >> 2); for (const r of [b1, b2]) r.setSize(w >> 3, h >> 3); }
            renderer.setRenderTarget(main); renderer.render(scene, camera);
            const nf = [camera.near, camera.far], th = Math.tan(camera.fov * Math.PI / 360), fd = camera.position.distanceTo(camT), tele = clamp((14 - camera.fov) / 10, 0, 1), auto = renderer.shadowMap.autoUpdate; renderer.shadowMap.autoUpdate = false;
            for (const m of [mAO, mDn, mOut]) m.uniforms.nf.value.set(nf[0], nf[1]);
            for (const m of [mDn, mOut]) m.uniforms.foc.value.set(fd + lerp(10, 7, tele), fd + lerp(70, 34, tele), lerp(0.12, 0.8, tele), 0);
            if (lv < 1) { mAO.uniforms.px.value.set(2 / w, 2 / h); mAO.uniforms.tanH.value.set(th * camera.aspect, th); draw(mAO, ao); mBl.uniforms.t.value = ao.texture; mBl.uniforms.dir.value.set(2 / w, 0); draw(mBl, ao2); mBl.uniforms.t.value = ao2.texture; mBl.uniforms.dir.value.set(0, 2 / h); draw(mBl, ao); }
            mOut.uniforms.aoK.value = lv < 1 ? 1 : 0; mOut.uniforms.hp.value.set(1.5 / w, 1.5 / h);
            const ga = (a, b, pw, ph, n) => { for (let i = 0; i < n; i++) { mGa.uniforms.t.value = a.texture; mGa.uniforms.dir.value.set(pw, 0); draw(mGa, b); mGa.uniforms.t.value = b.texture; mGa.uniforms.dir.value.set(0, ph); draw(mGa, a); } };
            mDn.uniforms.px.value.set(1 / w, 1 / h); draw(mDn, q1); ga(q1, q2, 4 / w, 4 / h, 1);
            mBr.uniforms.px.value.set(2 / w, 2 / h); draw(mBr, b1); ga(b1, b2, 8 / w, 8 / h, 2);
            mOut.uniforms.seed.value = (mOut.uniforms.seed.value + 7.13) % 97; draw(mOut, null); renderer.shadowMap.autoUpdate = auto;
        }, dispose() { for (const r of [main, ao, ao2, q1, q2, b1, b2]) r.dispose(); } };
    })();
    function draw3() { if (post.on && quality < 2) { try { return post.render(quality); } catch (e) { post.on = false; renderer.setRenderTarget(null); console.warn("후처리 끔: " + e.message); } } renderer.render(scene, camera); }

    // ---------- 그림(캔버스) 재질 ----------
    function canvasTex(w, h, draw, repeat) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 8; if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; } return t; }
    let seed = 7; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    // 관중 (v0.27): 좌석마다 카메라를 보는 판을 한 장씩 세움. 그림 한 장(1024)에 사람 32명 × (앉음 · 일어나 응원). c1 = 이쪽 응원 구단 색, c2 = 다른 구단 색
    function fanAtlas(c1, c2, seed) {
        let st = seed >>> 0; const R = () => ((st = (st * 1664525 + 1013904223) >>> 0) / 4294967296), pick = (a) => a[Math.floor(R() * a.length)];
        const shirts = ["#c9ced6", "#e8e8e4", "#8b929c", "#3a4250", "#262b34", "#6b7686", "#a8896a", "#54606e", "#e9e4d6", "#74434a", "#3f5a78"], skin = ["#d9b08c", "#c99a74", "#e2bd9c", "#b98a64", "#8f623f"], hair = ["#12100f", "#1d1612", "#2c2018", "#46352a", "#0c0c0c", "#7d7064"], pants = ["#1f2530", "#2b3444", "#4a4a4a", "#5d5546", "#151820"];
        const t = canvasTex(1024, 1024, (x) => {
            x.clearRect(0, 0, 1024, 1024); x.lineCap = x.lineJoin = "round";
            for (let n = 0; n < 32; n++) {
                const fan = n % 16 < 9, sh = fan ? c1 : n % 16 === 9 ? c2 : pick(shirts), sk = pick(skin), hr = pick(hair), pt = pick(pants), cap = R() < 0.4, cc = fan ? c1 : pick(["#dedede", "#23272f", c1]), lg = !cap && R() < 0.4, w = 25 + R() * 6, tow = R(), tilt = (R() - 0.5) * 0.12, hold = R();
                for (let pose = 0; pose < 2; pose++) {
                    x.save(); x.beginPath(); x.rect((n % 8) * 128 + 1, (n >> 3) * 128 + pose * 512 + 1, 126, 126); x.clip(); x.translate((n % 8) * 128 + 64, (n >> 3) * 128 + pose * 512);
                    const hy = pose ? 46 : 28, by = hy + 23, el = (a, b, rx, ry) => { x.beginPath(); x.ellipse(a, b, rx, ry, 0, 0, 7); x.fill(); }, arm = (c, lw, pts) => { x.strokeStyle = c; x.lineWidth = lw; x.beginPath(); x.moveTo(pts[0], pts[1]); for (let q = 2; q < pts.length; q += 2) x.lineTo(pts[q], pts[q + 1]); x.stroke(); };
                    if (!pose) { x.fillStyle = pt; el(-15, 116, 14, 15); el(15, 116, 14, 15); x.fillStyle = "#0005"; el(0, 112, 5, 14); }
                    if (lg) { x.fillStyle = hr; x.beginPath(); x.roundRect(-14, hy - 8, 28, 34, 9); x.fill(); }
                    x.fillStyle = sk; x.fillRect(-6, hy + 9, 12, 16);
                    if (pose) { arm(sh, 14, [-w + 3, by + 9, -w - 9, by - 14]); arm(sh, 14, [w - 3, by + 9, w + 9, by - 14]); arm(sk, 8, [-w - 9, by - 14, -w - 4, by - 42]); arm(sk, 8, [w + 9, by - 14, w + 4, by - 42]); }
                    x.fillStyle = sh; x.beginPath(); x.moveTo(-w + 2, 128); x.lineTo(-w, by + 14); x.quadraticCurveTo(-w, by + 1, -9, by - 3); x.quadraticCurveTo(0, by + 5, 9, by - 3); x.quadraticCurveTo(w, by + 1, w, by + 14); x.lineTo(w - 2, 128); x.fill();
                    { const g = x.createLinearGradient(-w, 0, w, 0); g.addColorStop(0, "#0006"); g.addColorStop(0.35, "#0000"); g.addColorStop(0.65, "#0000"); g.addColorStop(1, "#0006"); x.fillStyle = g; x.globalCompositeOperation = "source-atop"; x.fillRect(-w, by - 4, w * 2, 90); const g2 = x.createLinearGradient(0, by + 10, 0, 128); g2.addColorStop(0, "#0000"); g2.addColorStop(1, "#000a"); x.fillStyle = g2; x.fillRect(-60, by + 10, 120, 80); x.globalCompositeOperation = "source-over"; }
                    if (fan) { x.fillStyle = "#ffffffcc"; x.fillRect(-13, by + 20, 26, 6); }
                    if (!pose) { arm(sh, 12, [-w + 3, by + 10, -w - 2, by + 32]); arm(sh, 12, [w - 3, by + 10, w + 2, by + 32]); arm(sk, 8, [-w - 1, by + 36, -8, hold < 0.25 ? by + 26 : by + 48]); arm(sk, 8, [w + 1, by + 36, 8, hold < 0.25 ? by + 26 : by + 48]); if (hold < 0.25) { x.fillStyle = "#e9dcae"; x.fillRect(-6, by + 14, 12, 16); x.fillStyle = "#fff"; x.fillRect(-6, by + 12, 12, 5); } }
                    else if (tow < 0.45) { x.fillStyle = tow < 0.33 ? c1 : "#eee"; x.beginPath(); x.moveTo(-w - 8, by - 48); x.quadraticCurveTo(0, by - 40, w + 8, by - 48); x.lineTo(w + 8, by - 34); x.quadraticCurveTo(0, by - 26, -w - 8, by - 34); x.fill(); }
                    x.save(); x.translate(0, hy); x.rotate(tilt); x.fillStyle = sk; el(0, 0, 11.5, 14.5); el(-11.5, 1, 2.5, 4); el(11.5, 1, 2.5, 4);
                    { const g = x.createLinearGradient(-12, 0, 12, 0); g.addColorStop(0, "#0005"); g.addColorStop(0.4, "#0000"); g.addColorStop(1, "#0003"); x.fillStyle = g; el(0, 0, 11.5, 14.5); }
                    x.fillStyle = "#1a1210"; el(-4.4, -1, 1.7, 1.2); el(4.4, -1, 1.7, 1.2); x.fillStyle = "#0003"; el(0, 4, 2, 1.4); x.fillStyle = "#6d2f2a"; el(0, 8, pose ? 3.6 : 3, pose ? 2.8 : 0.9);
                    x.fillStyle = cap ? cc : hr; x.beginPath(); x.ellipse(0, -5, 13, 12.5, 0, Math.PI, 0); x.fill(); if (cap) { x.beginPath(); x.ellipse(0, -4.5, 13.5, 3.6, 0, 0, 7); x.fill(); x.fillStyle = "#0006"; el(0, -1.6, 10, 1.6); } else { x.fillRect(-13, -6, 4, 7); x.fillRect(9, -6, 4, 7); }
                    x.restore(); x.restore();
                }
            }
        });
        t.flipY = false; t.needsUpdate = true; return t;
    }
    const seatTex = () => { const t = canvasTex(1024, 1024, (x) => { for (let r = 0; r < 64; r++) { const y = r * 16; x.fillStyle = "#3a3f49"; x.fillRect(0, y, 1024, 16); for (let k = 0; k < 82; k++) { x.fillStyle = (k * 7 + r * 13) % 5 ? "#1f3a72" : "#1b3365"; x.fillRect(k * 12.488 + 1, y + 2, 10.6, 12); x.fillStyle = "#00000059"; x.fillRect(k * 12.488 + 1, y + 10, 10.6, 4); } } }, true); t.flipY = false; return t; };
    const crowdU = { t: { value: 0 }, cheer: { value: 0 } }, fans = [];
    function fanMat() {
        const m = new T.MeshBasicMaterial({ alphaTest: 0.45, side: T.DoubleSide }); m.alphaToCoverage = true;
        m.onBeforeCompile = (sh) => {
            sh.uniforms.uT = crowdU.t; sh.uniforms.uCh = crowdU.cheer;
            sh.vertexShader = sh.vertexShader.replace("#include <common>", `#include <common>
                attribute vec4 iP; attribute vec2 iD; uniform float uT, uCh; varying float vSh;`).replace("#include <begin_vertex>", `
                float ph = iD.y, up = step(ph, uCh * 1.15 - 0.12), hop = up * abs(sin(uT * (7.0 + ph * 3.0) + ph * 40.0)) * 0.16 + (1.0 - up) * sin(uT * 1.3 + ph * 60.0) * 0.008;
                vec3 tc = cameraPosition - iP.xyz; vec3 rt = normalize(vec3(tc.z, 0.0, -tc.x));
                vec3 transformed = iP.xyz + rt * position.x * iP.w + vec3(0.0, (position.y + up * 0.22 + hop) * iP.w, 0.0);
                vMapUv = (vec2(mod(iD.x, 8.0), floor(iD.x / 8.0) + up * 4.0) + uv) / 8.0; vSh = 0.74 + 0.36 * fract(ph * 17.0);`);
            sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying float vSh;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= vSh;");
        };
        return m;
    }
    function makeFans(meshes) {      // 관중석 계단 앞면의 윗변을 찾아 그 뒤 디딤판에 0.52m 마다 한 명
        const out = [[], []], a = new T.Vector3(), b = new T.Vector3(), c = new T.Vector3(), e = new T.Vector3(), pr = new T.Vector3(); let st = 99; const R = () => ((st = (st * 16807) % 2147483647) / 2147483647);
        for (const [o, side] of meshes) {
            const pa = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count : pa.count, get = (v, i) => v.fromBufferAttribute(pa, ix ? ix.getX(i) : i).applyMatrix4(o.matrixWorld);
            for (let i = 0; i < n; i += 3) {
                const v = [get(a, i), get(b, i + 1), get(c, i + 2)].sort((p, q) => q.y - p.y); if (v[0].y - v[1].y > 0.02 || v[1].y - v[2].y < 0.2) continue;      // 윗변 하나 + 아랫점 하나인 삼각형만
                e.copy(v[1]).sub(v[0]); const L = e.length(); if (L < 0.3) continue; e.divideScalar(L); pr.set(-e.z, 0, e.x); if (pr.x * (v[0].x + v[1].x) / 2 + pr.z * ((v[0].z + v[1].z) / 2 + 35) < 0) pr.negate();
                for (let d = R() * 0.3 + 0.15; d < L; d += 0.52) { if (R() < 0.1) continue; out[side].push(v[0].x + e.x * d + pr.x * 0.42, v[0].y - 0.02, v[0].z + e.z * d + pr.z * 0.42, 0.94 + R() * 0.12, Math.floor(R() * 32), R()); }
            }
        }
        for (let s = 0; s < 2; s++) {
            const N = out[s].length / 6, g = new T.InstancedBufferGeometry(), P4 = new Float32Array(N * 4), D2 = new Float32Array(N * 2); g.setAttribute("position", new T.BufferAttribute(new Float32Array([-0.48, 0, 0, 0.48, 0, 0, 0.48, 0.96, 0, -0.48, 0.96, 0]), 3)); g.setAttribute("uv", new T.BufferAttribute(new Float32Array([0, 1, 1, 1, 1, 0, 0, 0]), 2)); g.setIndex([0, 1, 2, 0, 2, 3]);
            for (let i = 0; i < N; i++) { for (let k = 0; k < 4; k++) P4[i * 4 + k] = out[s][i * 6 + k]; D2[i * 2] = out[s][i * 6 + 4]; D2[i * 2 + 1] = out[s][i * 6 + 5]; }
            g.setAttribute("iP", new T.InstancedBufferAttribute(P4, 4)); g.setAttribute("iD", new T.InstancedBufferAttribute(D2, 2)); g.instanceCount = N;
            const m = new T.Mesh(g, s ? crowdAway : crowdMat); m.name = "fans" + s; m.frustumCulled = false; scene.add(m); fans.push(m);
        }
    }
    // ---- 경기장 간판: 지어낸 후원사 8곳. 외야 펜스는 쿠션 벽에 인쇄한 간판(48m 마다 되풀이), 포수 뒤는 LED 광고판(24m, 9초마다 다음 광고로 넘어감) ----
    const SPON = [
        { ko: "TOTAL LOCAL TOOL", sub: "오프라인에서도 전부", bg: "#0d2350", fg: "#ffffff", ac: "#4cc3ff", icon: "hex", en: true },
        { ko: "홈런 치킨", sub: "바삭함이 담장을 넘는다", bg: "#c81e1e", fg: "#ffffff", ac: "#ffd23f", icon: "drum" },
        { ko: "달빛 우유", sub: "매일 아침 신선하게", bg: "#eaf4ff", fg: "#1257a8", ac: "#1257a8", icon: "moon" },
        { ko: "별빛 전자", sub: "STARLIGHT ELECTRONICS", bg: "#0b0d12", fg: "#ffffff", ac: "#31e0d0", icon: "star" },
        { ko: "한마음 보험", sub: "든든한 내일을 약속합니다", bg: "#0f7a4a", fg: "#ffffff", ac: "#ffe27a", icon: "heart" },
        { ko: "바다 항공", sub: "BADA AIR", bg: "#ffffff", fg: "#0a3d91", ac: "#e8412e", icon: "wing" },
        { ko: "푸른숲 건설", sub: "사람과 자연을 짓습니다", bg: "#f4f1e6", fg: "#1c5a35", ac: "#1c5a35", icon: "tree" },
        { ko: "아침 커피", sub: "MORNING COFFEE ROASTERS", bg: "#3b2416", fg: "#f6e7cf", ac: "#e0a458", icon: "cup" },
    ];
    function spIcon(x, kind, cx, cy, r, col, bg) {
        x.save(); x.translate(cx, cy); x.fillStyle = col; x.strokeStyle = col; x.lineWidth = r * 0.16; x.lineJoin = "round"; x.lineCap = "round"; x.beginPath();
        if (kind === "hex") { for (let i = 0; i < 6; i++) { const a = Math.PI / 6 + i * Math.PI / 3; x[i ? "lineTo" : "moveTo"](Math.cos(a) * r, Math.sin(a) * r); } x.closePath(); x.fill(); x.fillStyle = bg; x.fillRect(-r * 0.5, -r * 0.42, r, r * 0.2); x.fillRect(-r * 0.1, -r * 0.42, r * 0.2, r * 0.9); }
        else if (kind === "drum") { x.ellipse(-r * 0.12, -r * 0.18, r * 0.62, r * 0.5, -0.6, 0, 7); x.fill(); x.beginPath(); x.lineWidth = r * 0.22; x.moveTo(r * 0.25, r * 0.22); x.lineTo(r * 0.7, r * 0.7); x.stroke(); x.beginPath(); x.arc(r * 0.66, r * 0.82, r * 0.14, 0, 7); x.arc(r * 0.82, r * 0.66, r * 0.14, 0, 7); x.fill(); }
        else if (kind === "moon") { x.arc(0, 0, r, 0, 7); x.fill(); x.fillStyle = bg; x.beginPath(); x.arc(r * 0.38, -r * 0.22, r * 0.82, 0, 7); x.fill(); }
        else if (kind === "star") { for (let i = 0; i < 8; i++) { const a = -Math.PI / 2 + i * Math.PI / 4, q = i % 2 ? r * 0.28 : r; x[i ? "lineTo" : "moveTo"](Math.cos(a) * q, Math.sin(a) * q); } x.closePath(); x.fill(); }
        else if (kind === "heart") { x.moveTo(0, r * 0.85); x.bezierCurveTo(-r * 1.5, -r * 0.2, -r * 0.6, -r * 1.2, 0, -r * 0.4); x.bezierCurveTo(r * 0.6, -r * 1.2, r * 1.5, -r * 0.2, 0, r * 0.85); x.fill(); }
        else if (kind === "wing") { x.moveTo(-r, r * 0.35); x.quadraticCurveTo(-r * 0.1, -r * 0.2, r, -r * 0.75); x.quadraticCurveTo(r * 0.3, r * 0.2, -r * 0.2, r * 0.45); x.closePath(); x.fill(); x.beginPath(); x.lineWidth = r * 0.14; x.moveTo(-r, r * 0.78); x.quadraticCurveTo(-r * 0.3, r * 0.45, r * 0.5, r * 0.75); x.stroke(); }
        else if (kind === "tree") { x.moveTo(0, -r); x.lineTo(r * 0.75, r * 0.1); x.lineTo(r * 0.38, r * 0.1); x.lineTo(r * 0.9, r * 0.75); x.lineTo(-r * 0.9, r * 0.75); x.lineTo(-r * 0.38, r * 0.1); x.lineTo(-r * 0.75, r * 0.1); x.closePath(); x.fill(); x.fillRect(-r * 0.12, r * 0.75, r * 0.24, r * 0.3); }
        else if (kind === "cup") { x.moveTo(-r * 0.75, -r * 0.3); x.lineTo(r * 0.5, -r * 0.3); x.lineTo(r * 0.36, r * 0.75); x.lineTo(-r * 0.6, r * 0.75); x.closePath(); x.fill(); x.beginPath(); x.lineWidth = r * 0.15; x.arc(r * 0.55, r * 0.12, r * 0.3, -1.3, 1.3); x.stroke(); x.beginPath(); x.lineWidth = r * 0.1; for (const dx of [-0.4, 0]) { x.moveTo(dx * r, -r * 0.5); x.quadraticCurveTo((dx + 0.18) * r, -r * 0.75, dx * r, -r); } x.stroke(); }
        x.restore();
    }
    // 한 후원사 간판을 (x0, y0, w, h) 칸에 그림: 왼쪽 그림 표시 + 굵은 이름 + 작은 글
    function spPanel(x, sp, x0, y0, w, h, opt) {
        opt = opt || {}; const bg = opt.bg || sp.bg, fg = opt.fg || sp.fg, ac = opt.ac || sp.ac;
        x.save(); x.beginPath(); x.rect(x0, y0, w, h); x.clip(); x.fillStyle = bg; x.fillRect(x0, y0, w, h);
        if (opt.stripe !== false) { x.fillStyle = ac; x.globalAlpha = opt.led ? 0.9 : 0.85; x.fillRect(x0, y0 + h * 0.9, w, h * 0.1); x.globalAlpha = 1; }
        const big = h * (sp.en ? 0.3 : 0.4), F0 = `900 ${big}px 'Malgun Gothic','Apple SD Gothic Neo','Noto Sans CJK KR','Arial Black',sans-serif`;
        x.font = F0; let tw = x.measureText(sp.ko).width; const ir = h * 0.26, gap = h * 0.14, maxW = w - ir * 2 - gap - h * 0.3; const sc = Math.min(1, maxW / tw); tw *= sc;
        const left = x0 + (w - (ir * 2 + gap + tw)) / 2, cy = y0 + h * 0.42;
        spIcon(x, sp.icon, left + ir, cy, ir, ac === bg ? fg : ac, bg);
        x.save(); x.translate(left + ir * 2 + gap, cy); x.transform(sc, 0, sp.en ? -0.18 : -0.08, 1, 0, 0); x.fillStyle = fg; x.textAlign = "left"; x.textBaseline = "middle"; x.fillText(sp.ko, 0, big * 0.04); x.restore();
        x.font = `700 ${h * 0.11}px 'Malgun Gothic','Noto Sans CJK KR',sans-serif`; x.fillStyle = fg; x.globalAlpha = 0.85; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(sp.sub, x0 + w / 2, y0 + h * 0.76, w * 0.9); x.globalAlpha = 1;
        x.restore();
    }
    // 외야 펜스: 짙은 초록 쿠션 벽(2m 마다 이음매) 위에 간판 8장 (한 장 6m × 3m)
    function fenceTex() {
        return canvasTex(4096, 256, (x, w, h) => {
            const pad = "#0d3524"; x.fillStyle = pad; x.fillRect(0, 0, w, h);
            const n = 8, pw = w / n;
            for (let i = 0; i < n; i++) { const sp = SPON[i], onPad = i % 3 === 2;      // 셋 중 하나는 쿠션 색 바탕에 흰 글씨만
                spPanel(x, sp, i * pw + 10, 14, pw - 20, h - 34, onPad ? { bg: pad, fg: "#eef5ef", ac: "#eef5ef", stripe: false } : null); }
            // 쿠션 이음매 · 위쪽 그늘 · 아래쪽 흙먼지 · 바랜 얼룩
            for (let k = 0; k <= 24; k++) { const sx = Math.round(k * w / 24); x.fillStyle = "rgba(0,0,0,0.38)"; x.fillRect(sx - 2, 0, 4, h); x.fillStyle = "rgba(255,255,255,0.10)"; x.fillRect(sx + 2, 0, 2, h); }
            let g = x.createLinearGradient(0, 0, 0, h); g.addColorStop(0, "rgba(0,0,0,0.35)"); g.addColorStop(0.1, "rgba(0,0,0,0)"); g.addColorStop(0.82, "rgba(0,0,0,0)"); g.addColorStop(1, "rgba(92,62,36,0.45)"); x.fillStyle = g; x.fillRect(0, 0, w, h);
            for (let k = 0; k < 900; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"},${0.02 + rnd() * 0.05})`; x.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 10, 1 + rnd() * 3); }
        }, true);
    }
    // 간판 없는 낮은 벽(파울 지역 · 포수 뒤 위쪽): 쿠션만
    function padTex() {
        return canvasTex(512, 128, (x, w, h) => { x.fillStyle = "#0d3524"; x.fillRect(0, 0, w, h); for (let k = 0; k <= 3; k++) { const sx = Math.round(k * w / 3); x.fillStyle = "rgba(0,0,0,0.38)"; x.fillRect(sx - 2, 0, 4, h); x.fillStyle = "rgba(255,255,255,0.10)"; x.fillRect(sx + 2, 0, 2, h); }
            for (let k = 0; k < 160; k++) { x.fillStyle = `rgba(${rnd() < 0.5 ? "0,0,0" : "255,255,255"},${0.02 + rnd() * 0.05})`; x.fillRect(rnd() * w, rnd() * h, 2 + rnd() * 10, 1 + rnd() * 3); } }, true);
    }
    // 포수 뒤 LED 광고판: 광고 4칸(한 칸 6m × 1.5m), 점이 보이는 전광판 느낌
    function ledTex(off) {
        return canvasTex(4096, 256, (x, w, h) => {
            for (let i = 0; i < 4; i++) spPanel(x, SPON[(i * 2 + off) % SPON.length], i * w / 4, 0, w / 4, h, { led: true });
            x.fillStyle = "rgba(0,0,0,0.22)"; for (let px = 0; px < w; px += 4) x.fillRect(px, 0, 1, h); for (let py = 0; py < h; py += 4) x.fillRect(0, py, w, 1);
            for (let i = 0; i <= 4; i++) { x.fillStyle = "#05070a"; x.fillRect(i * w / 4 - 5, 0, 10, h); }
        }, true);
    }
    // 펜스 거리 표시 (노란 숫자)
    function distTex(n) { return canvasTex(256, 112, (x, w, h) => { x.fillStyle = "#101418"; x.fillRect(0, 0, w, h); x.strokeStyle = "#ffd23f"; x.lineWidth = 6; x.strokeRect(5, 5, w - 10, h - 10);
        x.font = "900 84px 'Arial Black','Malgun Gothic',sans-serif"; x.textAlign = "center"; x.textBaseline = "middle"; x.fillStyle = "#ffd23f"; x.fillText(n + "m", w / 2, h / 2 + 5, w * 0.84); }); }
    // ---- 전광판 (40m × 15m): 위 = 회 · 구장 이름, 왼쪽 = 이닝별 점수, 오른쪽 = 아웃 · 주자 · 지금 타자와 투수, 아래 = 후원사 광고 3칸 ----
    const screenCv = document.createElement("canvas"); screenCv.width = 2048; screenCv.height = 768; const screenTex = new T.CanvasTexture(screenCv); screenTex.colorSpace = T.SRGBColorSpace; screenTex.anisotropy = 8;
    let screenAd = null;      // 아래 광고 띠는 한 번만 그려 둠
    function drawScreen(g) {
        const x = screenCv.getContext("2d"), w = 2048, h = 768, KF = "'Malgun Gothic','Apple SD Gothic Neo','Noto Sans CJK KR',sans-serif";
        x.fillStyle = "#04080f"; x.fillRect(0, 0, w, h);
        if (!screenAd) { screenAd = document.createElement("canvas"); screenAd.width = w; screenAd.height = 190; const ax = screenAd.getContext("2d"); for (let i = 0; i < 3; i++) spPanel(ax, SPON[[2, 4, 5][i]], i * w / 3, 0, w / 3, 190, { led: true }); ax.fillStyle = "#04080f"; for (let i = 1; i < 3; i++) ax.fillRect(i * w / 3 - 4, 0, 8, 190); }
        x.drawImage(screenAd, 0, h - 190);
        // 위 띠
        let gr = x.createLinearGradient(0, 0, 0, 96); gr.addColorStop(0, "#12264a"); gr.addColorStop(1, "#0a1730"); x.fillStyle = gr; x.fillRect(0, 0, w, 96); x.fillStyle = "#f6c945"; x.fillRect(0, 96, w, 5);
        x.textBaseline = "middle"; x.textAlign = "left"; x.fillStyle = "#8fb4e8"; x.font = `700 40px ${KF}`; x.fillText("TOTAL LOCAL TOOL 파크", 36, 50);
        x.textAlign = "center"; x.fillStyle = "#ffe27a"; x.font = `900 66px ${KF}`; x.fillText(g ? (g.done ? "경기 종료" : `${g.inn}회${g.top ? "초" : "말"}`) : "야구 감독", w / 2, 52);
        if (!g) { x.fillStyle = "#e8eef8"; x.font = `900 150px ${KF}`; x.fillText("PLAY BALL", w / 2, 340); x.fillStyle = "rgba(0,0,0,0.2)"; for (let px = 0; px < w; px += 4) x.fillRect(px, 0, 1, h); for (let py = 0; py < h; py += 4) x.fillRect(0, py, w, 1); screenTex.needsUpdate = true; return; }
        // 왼쪽: 이닝별 점수
        const L = 1340, c0 = 470, cw = 74, rx = [1160, 1238, 1310], off = Math.max(0, g.lines[0].length - 9), bat = g.top ? 0 : 1;
        x.font = `700 44px ${KF}`; x.fillStyle = "#7f93b0"; for (let i = 0; i < 9; i++) x.fillText(String(i + 1 + off), c0 + i * cw, 152);
        ["R", "H", "E"].forEach((t, i) => { x.fillStyle = i ? "#7f93b0" : "#ffe27a"; x.fillText(t, rx[i], 152); });
        for (let k = 0; k < 2; k++) { const t = E.T(k ? g.h : g.a), y = 262 + k * 150;
            x.fillStyle = "rgba(255,255,255,0.05)"; x.fillRect(24, y - 62, L - 40, 124); x.fillStyle = t.color || "#888"; x.fillRect(24, y - 62, 16, 124);
            if (!g.done && k === bat) { x.fillStyle = "#ffe27a"; x.beginPath(); x.moveTo(52, y - 20); x.lineTo(78, y); x.lineTo(52, y + 20); x.closePath(); x.fill(); }
            x.fillStyle = "#fff"; x.textAlign = "left"; x.font = `900 68px ${KF}`; x.fillText(t.short, 92, y + 3, 330); x.textAlign = "center"; x.font = `700 62px ${KF}`;
            for (let i = 0; i < 9; i++) { const v = g.lines[k][i + off]; if (v !== undefined) { x.fillStyle = v > 0 ? "#fff" : "#8fa1bb"; x.fillText(String(v), c0 + i * cw, y + 3); } }
            x.font = `900 70px ${KF}`; x.fillStyle = "#ffe27a"; x.fillText(String(g.sc[k]), rx[0], y + 3); x.font = `700 62px ${KF}`; x.fillStyle = "#fff"; x.fillText(String(g.hits[k]), rx[1], y + 3); x.fillText(String((g.err || [0, 0])[k]), rx[2], y + 3); }
        x.fillStyle = "#1c2c48"; x.fillRect(L, 118, 4, 440);
        // 오른쪽: 아웃 · 주자 · 타자 · 투수
        const R0 = L + 34; x.textAlign = "left"; x.font = `900 48px ${KF}`; x.fillStyle = "#7f93b0"; x.fillText("OUT", R0, 170);
        for (let i = 0; i < 2; i++) { x.beginPath(); x.arc(R0 + 150 + i * 62, 168, 23, 0, 7); x.fillStyle = !g.done && g.outs > i ? "#ff4d3d" : "#2a1614"; x.fill(); }
        const dx = 1905, dy = 190, ds = 34, bs = g.bases || []; [[1, 0, 0], [0, -1, 1], [-1, 0, 2]].forEach(([ox, oy, bi]) => { x.save(); x.translate(dx + ox * ds * 1.25, dy + oy * ds * 1.25 + 14); x.rotate(Math.PI / 4); x.fillStyle = !g.done && bs[bi] ? "#ffd23f" : "#1c2c48"; x.fillRect(-ds / 2, -ds / 2, ds, ds); x.restore(); });
        if (!g.done) { let b = null, pt = null; try { b = E.P(E.curBatter(g)); pt = E.P(E.curPitcher(g)); } catch (e) { }
            const row = (y, role, col, nm, st) => { x.fillStyle = "rgba(255,255,255,0.05)"; x.fillRect(R0 - 10, y - 66, w - R0 - 14, 132); x.fillStyle = col || "#888"; x.fillRect(R0 - 10, y - 66, 12, 132); x.textAlign = "left"; x.fillStyle = "#7f93b0"; x.font = `700 36px ${KF}`; x.fillText(role, R0 + 22, y - 32); x.fillStyle = "#fff"; x.font = `900 60px ${KF}`; x.fillText(nm, R0 + 22, y + 24, 380); x.textAlign = "right"; x.fillStyle = "#ffe27a"; x.font = `700 40px ${KF}`; x.fillText(st, w - 34, y + 28, 230); };
            if (b) row(330, `타자 · ${(g.side[bat].bi % 9) + 1}번`, E.T(bat ? g.h : g.a).color, b.name, `${E.avg(b)} · ${b.st.hr}홈런`);
            if (pt) row(478, "투수", E.T(bat ? g.a : g.h).color, pt.name, `${g.pbox[pt.id] ? g.pbox[pt.id].pc : 0}구`); }
        else { const win = g.sc[0] === g.sc[1] ? "무승부" : `${E.T(g.sc[0] > g.sc[1] ? g.a : g.h).short} 승리`; x.textAlign = "center"; x.fillStyle = "#fff"; x.font = `900 76px ${KF}`; x.fillText(win, (L + w) / 2, 400, w - L - 60); }
        x.fillStyle = "rgba(0,0,0,0.2)"; for (let px = 0; px < w; px += 4) x.fillRect(px, 0, 1, h - 190); for (let py = 0; py < h - 190; py += 4) x.fillRect(0, py, w, 1);      // LED 점 무늬
        screenTex.needsUpdate = true;
    }
    // 전광판 양옆 큰 광고탑 (20m × 10m)
    function towerAds() {
        [[-33, 1], [33, 3]].forEach(([fx, si]) => {
            const tx = canvasTex(1024, 512, (x, w, h) => { spPanel(x, SPON[si], 0, 0, w, h, { led: true }); x.fillStyle = "rgba(0,0,0,0.2)"; for (let px = 0; px < w; px += 4) x.fillRect(px, 0, 1, h); for (let py = 0; py < h; py += 4) x.fillRect(0, py, w, 1); });
            const grp = new T.Group(), fy = wallR(0) + 16, steel = new T.MeshStandardMaterial({ color: 0x2a2e35, roughness: 0.6, metalness: 0.4 });
            const fr = new T.Mesh(new T.BoxGeometry(21, 11, 0.8), steel); fr.position.z = -0.45; grp.add(fr);
            grp.add(new T.Mesh(new T.PlaneGeometry(20, 10), new T.MeshBasicMaterial({ map: tx, color: 0xe6e6e6 })));
            for (const lx of [-6, 6]) { const leg = new T.Mesh(new T.BoxGeometry(1.2, 20, 1.0), steel); leg.position.set(lx, -15, -0.6); grp.add(leg); }
            grp.position.copy(F(fx, fy, 25)); grp.lookAt(F(0, 0, 25)); scene.add(grp);
        });
    }

    // ---------- 구장 · 선수 모델 불러오기 ----------
    const b64buf = (s) => { const bin = atob(s), u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u.buffer; };
    const loader = new GLTFLoader(); let playerSrc = null, ready = false, disposed = false, onReady = [];
    const texL = new T.TextureLoader();
    // 바닥 가까이 볼 때 흐릿하지 않게: 잔디 · 흙 결 무늬를 땅 위 좌표로 촘촘히 되풀이해 곱함 (v0.19)
    const detailT = canvasTex(256, 256, (x, w, h) => { const im = x.createImageData(w, h); for (let i = 0; i < w * h; i++) { const v = 128 + (rnd() - 0.5) * 70 + (rnd() < 0.08 ? (rnd() - 0.5) * 90 : 0); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v; im.data[i * 4 + 3] = 255; } x.putImageData(im, 0, 0); x.globalAlpha = 0.5; x.filter = "blur(1px)"; x.drawImage(x.canvas, 0, 0); }, true);
    detailT.colorSpace = T.NoColorSpace; detailT.anisotropy = 8;
    function addDetail(m) {
        m.onBeforeCompile = (sh) => {
            sh.uniforms.detailMap = { value: detailT };
            sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;").replace("#include <worldpos_vertex>", "#include <worldpos_vertex>\nvWp = (modelMatrix * vec4(transformed, 1.0)).xyz;");
            sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp; uniform sampler2D detailMap;")
                .replace("#include <map_fragment>", "#include <map_fragment>\n{ float dd = texture2D(detailMap, vWp.xz * 1.6).r * 0.6 + texture2D(detailMap, vWp.xz * 0.23).r * 0.4; float fade = clamp(1.0 - length(vWp - cameraPosition) / 60.0, 0.0, 1.0); diffuseColor.rgb *= mix(1.0, 0.72 + dd * 0.56, fade);\n                    float gr = smoothstep(0.0, 0.10, diffuseColor.g - diffuseColor.r), wh = smoothstep(0.55, 0.75, min(diffuseColor.r, diffuseColor.b)); vec3 c0 = diffuseColor.rgb;      // v0.27: 파스텔 색 → 실제 잔디 · 흙에 가까운 짙은 색 (흰 줄은 그대로)\n                    float ln = dot(c0, vec3(0.3, 0.6, 0.1)); vec3 grass = mix(vec3(ln), c0, 0.80) * vec3(0.60, 0.50, 0.40), dirt = mix(vec3(ln), c0, 0.92) * vec3(0.62, 0.56, 0.52);\n                    diffuseColor.rgb = mix(mix(dirt, grass, gr), c0, wh); }");
        };
        m.customProgramCacheKey = () => "bbdetail"; return m;
    }
    function groundPlane(src, size, cx, cy, y, fade) {
        const tex = texL.load(src); tex.colorSpace = T.SRGBColorSpace; tex.anisotropy = 16;
        const m = addDetail(new T.MeshStandardMaterial({ map: tex, roughness: 1, metalness: 0 }));
        if (fade) { m.transparent = true; m.alphaMap = canvasTex(256, 256, (x) => { x.fillStyle = "#000"; x.fillRect(0, 0, 256, 256); const g = x.createRadialGradient(128, 128, 96, 128, 128, 127); g.addColorStop(0, "#fff"); g.addColorStop(1, "#000"); x.fillStyle = g; x.fillRect(0, 0, 256, 256); }); m.alphaMap.colorSpace = T.NoColorSpace; m.polygonOffset = true; m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -2; m.depthWrite = false; }
        const p = new T.Mesh(new T.PlaneGeometry(size, size), m); p.rotation.x = -Math.PI / 2; p.position.set(cx, y, -cy); p.receiveShadow = true; p.renderOrder = fade ? 1 : 0; scene.add(p); return p;
    }
    groundPlane(A.field, 176, 0, 52, 0, false);
    groundPlane(A.infield, 56, 0, 20, 0.012, true);
    { const m = new T.Mesh(new T.PlaneGeometry(1200, 1200), new T.MeshStandardMaterial({ color: 0x0a0d12, roughness: 1 })); m.rotation.x = -Math.PI / 2; m.position.y = -0.05; scene.add(m); }
    let crowdMat = null, crowdAway = null, crowdTx = null, crowdKey = "", ledMats = null, ledMesh = [], ledT = 0, ledIdx = 0; const seatPts = [];
    // 반짝이는 불빛 (환호 때), 비
    const flashGeo = new T.BufferGeometry(); flashGeo.setAttribute("position", new T.BufferAttribute(new Float32Array(40 * 3), 3));
    const flashes = new T.Points(flashGeo, new T.PointsMaterial({ color: 0xffffff, size: 2.6, sizeAttenuation: true, transparent: true, opacity: 0.95, blending: T.AdditiveBlending, depthWrite: false })); flashes.frustumCulled = false; flashes.visible = false; scene.add(flashes);
    const rain = (() => { const N = 900, a = new Float32Array(N * 6 * 3); let k = 0; for (let i = 0; i < N; i++) { const x = (Math.random() - 0.5) * 150, z = 30 - Math.random() * 150, y = Math.random() * 30; for (let c = 0; c < 3; c++) { a[k++] = x; a[k++] = y + c * 30; a[k++] = z; a[k++] = x + 0.05; a[k++] = y + c * 30 - 0.9; a[k++] = z; } }
        const g = new T.BufferGeometry(); g.setAttribute("position", new T.BufferAttribute(a, 3)); const l = new T.LineSegments(g, new T.LineBasicMaterial({ color: 0xcfd8e6, transparent: true, opacity: 0.32, depthWrite: false })); l.frustumCulled = false; l.visible = false; scene.add(l); return l; })();
    let envMode = "night";
    function setEnv(g) {       // 경기마다 고정: 주말 · 일부 경기는 낮, 가끔 비, 나머지는 야간
        const dn = E.S && E.S.dn ? E.S.dn : 0, hsh = ((dn * 7919 + g.h * 131 + g.a * 17 + 5) * 2654435761) >>> 0, wd = ((dn % 7) + 7) % 7;
        envMode = forceEnv || (hsh % 100 < 9 ? "rain" : (wd >= 5 || hsh % 5 === 0) ? "day" : "night");
        const night = envMode === "night", day = envMode === "day";
        if (day) setSky("#2f7fd0", "#7db9ee", "#d3ebfb"); else if (night) setSky("#01030a", "#071226", "#1a2c4d"); else setSky("#3f4753", "#687280", "#9aa3ae");
        hemi.color.set(day ? 0xffffff : night ? 0xbfd0ff : 0xdfe6ee); hemi.groundColor.set(day ? 0x8a8a70 : night ? 0x6a6658 : 0x77776a);      /* v0.24: 땅 반사광을 어두운 초록 → 밝은 흙빛 (얼굴 아래 · 볼이 그늘처럼 거무스름하던 것 고침) */ hemi.intensity = day ? 0.55 : night ? 0.42 : 0.6; fill.intensity = day ? 0.25 : night ? 0.95 : 0.3; fill2.intensity = day ? 0.2 : night ? 0.6 : 0.2; camFill.intensity = day ? 0.3 : 0.35; if (makeEnv.key !== envMode) { makeEnv.key = envMode; makeEnv(envMode); }
        sun.color.set(day ? 0xfffbe8 : night ? 0xfff4e0 : 0xe8eef5); sun.intensity = day ? 3.4 : night ? 2.3 : 0.8; renderer.toneMappingExposure = day ? 1.0 : night ? 1.15 : 1.0;
        for (const s of glows) s.visible = !day; rain.visible = envMode === "rain"; scene.fog = envMode === "rain" ? new T.Fog(0x7a838f, 140, 520) : null;
        if (crowdMat) { crowdMat.color.set(day ? 0xf2f2f2 : night ? 0xb8bcc4 : 0xa8adb6); try { const th = E.T(g.h), ta = E.T(g.a); paintCrowd(th.color || "#2b6cb0", ta.color || "#c53030"); } catch (e) { } }
        H.live.textContent = "● LIVE · " + (day ? "낮 경기" : night ? "야간 경기" : "비");
    }
    let forceEnv = null;
    function paintCrowd(home, away) {      // 홈 응원석 · 원정 응원석 그림 (앉은 장면 · 응원 장면), 구단 색이 바뀔 때만 다시 그림
        const key = home + away; if (key === crowdKey) return; crowdKey = key;
        if (crowdTx) crowdTx.forEach((t) => t.dispose());
        crowdTx = [fanAtlas(home, away, 11), fanAtlas(away, home, 23)];
        crowdMat.map = crowdTx[0]; crowdAway.map = crowdTx[1]; crowdMat.needsUpdate = crowdAway.needsUpdate = true;
    }
    loader.parse(b64buf(A.stadium), "", (g) => {
        crowdMat = fanMat(); crowdAway = fanMat(); const seatM = new T.MeshStandardMaterial({ map: seatTex(), roughness: 0.8, side: T.DoubleSide }), seatMeshes = []; paintCrowd("#2b6cb0", "#c53030");
        const lampT = canvasTex(256, 128, (x) => { x.fillStyle = "#14171c"; x.fillRect(0, 0, 256, 128); for (let r = 0; r < 4; r++) for (let c = 0; c < 8; c++) { const gx = 16 + c * 32, gy = 16 + r * 32, gr = x.createRadialGradient(gx, gy, 1, gx, gy, 15); gr.addColorStop(0, "#fff"); gr.addColorStop(0.5, "#fff6d8"); gr.addColorStop(1, "#14171c"); x.fillStyle = gr; x.fillRect(gx - 16, gy - 16, 32, 32); } });
        const wallT = fenceTex(), padT = padTex(), adT = ledTex(0), adT2 = ledTex(1); wallT.flipY = padT.flipY = adT.flipY = adT2.flipY = screenTex.flipY = false;      // glb 의 UV 방향에 맞춤
        wallT.repeat.set(0.25, 1); adT.repeat.set(0.25, 1); adT2.repeat.set(0.25, 1);       // 그림 한 장이 펜스 48m · 광고판 24m 를 덮음 (글자가 눌리지 않게)
        ledMats = [new T.MeshBasicMaterial({ map: adT, color: 0xe6e6e6, side: T.DoubleSide }), new T.MeshBasicMaterial({ map: adT2, color: 0xe6e6e6, side: T.DoubleSide })];
        g.scene.traverse((o) => {
            if (!o.isMesh) return; const n = o.material.name;
            if (o.name === "backnet_top") { o.visible = false; return; }      // v0.27: 포수 뒤 높은 중계 화면을 가로지르던 그물 윗줄은 감춤
            if (n === "crowd") { o.updateWorldMatrix(true, false); const c = new T.Box3().setFromObject(o).getCenter(new T.Vector3()); o.material = seatM; seatMeshes.push([o, c.x < -8 && c.z > -95 ? 1 : 0]); }      // 3루 쪽 내야석은 원정 응원석
            else if (n === "wall") o.material = new T.MeshStandardMaterial({ map: /^fence/.test(o.name) ? wallT : padT, roughness: 0.82, side: T.DoubleSide });
            else if (n === "ad" || n === "ribbon") { o.userData.led = n === "ribbon" ? 1 : 0; o.material = ledMats[o.userData.led]; ledMesh.push(o); }      // 포수 뒤 광고판 · 2층 앞 LED 띠
            else if (n === "screen") {      // 상자의 면마다 그림 방향이 달라 글자가 돌아가 보였음 → 상자는 어둡게 두고 앞에 판을 따로 세워 그림
                o.material = new T.MeshBasicMaterial({ color: 0x06101f }); o.updateWorldMatrix(true, false);
                const bx = new T.Box3().setFromObject(o), sz = bx.getSize(new T.Vector3()), ct = bx.getCenter(new T.Vector3()), pg = new T.PlaneGeometry(sz.x * 0.97, sz.y * 0.94), uv = pg.attributes.uv;
                for (let i = 0; i < uv.count; i++) uv.setY(i, 1 - uv.getY(i));
                const pl = new T.Mesh(pg, new T.MeshBasicMaterial({ map: screenTex })); pl.position.set(ct.x, ct.y, bx.max.z + 0.06); scene.add(pl);
            }
            else if (n === "lamp") o.material = new T.MeshBasicMaterial({ map: lampT });
            else { o.material.side = T.DoubleSide; if (n === "dirt3") { addDetail(o.material); o.material.needsUpdate = true; } }
            if (n === "screen") { // 상자 앞면에만 그림이 맞게: 그대로 둠 (UV 는 면마다 0~1)
            }
            o.receiveShadow = n === "dirt3" || n === "base";
        });
        scene.add(g.scene); g.scene.updateMatrixWorld(true); makeFans(seatMeshes);
        towerAds();
        // 펜스 거리 표시: 좌 · 우 100m, 좌중간 · 우중간 116m, 가운데 122m
        for (const [deg, n] of [[-42, 100], [-22, 116], [0, 122], [22, 116], [42, 100]]) {
            const r = wallR(deg) - 0.3, pl = new T.Mesh(new T.PlaneGeometry(1.3, 0.57), new T.MeshStandardMaterial({ map: distTex(n), roughness: 0.7 }));      // 간판 글자를 가리지 않게 펜스 맨 위에 붙인 작은 판
            pl.position.copy(F(r * Math.sin(deg * DEG), r * Math.cos(deg * DEG), 2.68)); pl.lookAt(F(0, 0, 2.68)); scene.add(pl);
        }
        // 조명탑 빛 번짐
        const glow = canvasTex(128, 128, (x) => { const gr = x.createRadialGradient(64, 64, 2, 64, 64, 64); gr.addColorStop(0, "rgba(255,250,235,1)"); gr.addColorStop(0.25, "rgba(255,245,220,.45)"); gr.addColorStop(1, "rgba(255,240,200,0)"); x.fillStyle = gr; x.fillRect(0, 0, 128, 128); });
        g.scene.traverse((o) => { if (o.isMesh && /^lamp\d/.test(o.name)) { const s = new T.Sprite(new T.SpriteMaterial({ map: glow, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(46, 46, 1); o.getWorldPosition(s.position); scene.add(s); glows.push(s); } });
        // 관중석 위의 점들: 환호할 때 반짝이는 불빛 자리로 씀
        g.scene.updateMatrixWorld(true);
        g.scene.traverse((o) => { if (!o.isMesh || o.material !== seatM) return; const pa = o.geometry.attributes.position, ix = o.geometry.index, n = ix ? ix.count / 3 : pa.count / 3, va = new T.Vector3(), vb = new T.Vector3(), vc = new T.Vector3();
            for (let k = 0; k < 90; k++) { const t = Math.floor(Math.random() * n) * 3, ia = ix ? ix.getX(t) : t, ib = ix ? ix.getX(t + 1) : t + 1, ic = ix ? ix.getX(t + 2) : t + 2; let r1 = Math.random(), r2 = Math.random(); if (r1 + r2 > 1) { r1 = 1 - r1; r2 = 1 - r2; }
                va.fromBufferAttribute(pa, ia); vb.fromBufferAttribute(pa, ib); vc.fromBufferAttribute(pa, ic); seatPts.push(va.clone().addScaledVector(vb.sub(va), r1).addScaledVector(vc.sub(va), r2).applyMatrix4(o.matrixWorld).add(new T.Vector3(0, 0.6, 0))); } });
        loader.parse(b64buf(A.player), "", (p) => { playerSrc = p.scene; ready = true; H.load.style.display = "none"; drawScreen(null); onReady.splice(0).forEach((f) => f()); });
    }, (e) => { H.load.textContent = "3D 모델을 읽지 못했습니다"; console.error(e); });

    // ---------- 선수 (관절 인형) ----------
    // 뼈대가 든 모델을 복제 (뼈 연결을 새로 맺어야 함)
    function cloneSkinned(src) {
        const dst = src.clone(true), a = [], b = []; src.traverse((o) => a.push(o)); dst.traverse((o) => b.push(o));
        a.forEach((o, i) => { if (o.isSkinnedMesh) { const d = b[i]; d.bind(new T.Skeleton(o.skeleton.bones.map((x) => b[a.indexOf(x)]), o.skeleton.boneInverses), o.bindMatrix); d.frustumCulled = false; } });
        return dst;
    }
    // 우리 관절 이름 → MakeHuman(game_engine) 뼈 이름
    const MAP = { hips: "pelvis", spine: "spine_01", spine2: "spine_02", chest: "spine_03", neck: "neck_01", head: "head", shoulderR: "upperarm_r", shoulderL: "upperarm_l", elbowR: "lowerarm_r", elbowL: "lowerarm_l", handR: "hand_r", handL: "hand_l", hipR: "thigh_r", hipL: "thigh_l", kneeR: "calf_r", kneeL: "calf_l", ankleR: "foot_r", ankleL: "foot_l", toeR: "ball_r", toeL: "ball_l" };
    const CLIPS = A.clips ? Object.assign({}, A.clips, window.BB3D_CLIPS2 || {}) : null;      // clips2.js: 태그 · 환호            // 모션 캡처 동작 (투구 · 스윙 · 번트)
    const BN = Object.keys(MAP), FING = ["index", "middle", "ring", "pinky"];
    const skinTex = (A.skins || []).map((src) => { const t = new T.TextureLoader().load(src); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; return t; });
    const CHILD = { shoulderR: "elbowR", shoulderL: "elbowL", elbowR: "handR", elbowL: "handL", hipR: "kneeR", hipL: "kneeL", kneeR: "ankleR", kneeL: "ankleL", ankleR: "toeR", ankleL: "toeL" };
    const DOWN = new T.Vector3(0, -1, 0), UP = new T.Vector3(0, 1, 0), v1 = new T.Vector3(), v2 = new T.Vector3(), v3 = new T.Vector3(), q1 = new T.Quaternion(), q2 = new T.Quaternion(), qE = new T.Quaternion(), eu = new T.Euler();
    const SCALE = 1.83 / (A.playerH || 1.83);
    function textTex(w, h, draw) { const c = document.createElement("canvas"); c.width = w; c.height = h; draw(c.getContext("2d"), w, h); const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t; }
    // v0.27 옷 주름 · 원단 결 · 재봉선: 쉬는 자세 좌표(aRest, m 단위)로 높이를 계산해 빛 받는 방향과 색에 반영 (그림 파일 없이)
    const CLOTH = `
        varying vec3 vRest;
        float h1(vec3 p){ p = fract(p * 0.3183099 + vec3(0.11, 0.17, 0.13)); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
        float n3(vec3 x){ vec3 i = floor(x), f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(mix(mix(h1(i), h1(i + vec3(1,0,0)), f.x), mix(h1(i + vec3(0,1,0)), h1(i + vec3(1,1,0)), f.x), f.y), mix(mix(h1(i + vec3(0,0,1)), h1(i + vec3(1,0,1)), f.x), mix(h1(i + vec3(0,1,1)), h1(i + vec3(1,1,1)), f.x), f.y), f.z); }
        float fo(float a, float k){ return pow(0.5 + 0.5 * sin(a), k); }
        float seam(float d){ return -exp(-d * d / 0.0000045); }
        // x = 높이(m), 옷 종류: 1 웃옷 · 2 바지 · 3 양말/속옷 · 4 모자
        float clothH(vec3 p){
            float a = n3(p * 8.0), b = n3(p * 17.0 + 5.0), sx = abs(p.x), h = (b - 0.5) * 0.0022;
            #if CK == 1
                vec2 d = vec2(sx - 0.185, p.y - 1.34); float r = length(d), sl = smoothstep(0.17, 0.21, sx) * smoothstep(1.2, 1.3, p.y);
                h += 0.0095 * fo(atan(d.y, d.x) * 8.0 + a * 7.0, 1.8) * smoothstep(0.23, 0.05, r) * smoothstep(0.0, 0.035, r) * (1.0 - sl * 0.4);
                h += 0.0110 * fo(atan(p.x, p.z + 0.001) * 10.0 + a * 9.0 + (p.y - 1.1) * 18.0, 1.5) * smoothstep(1.27, 1.12, p.y) * (0.4 + 0.6 * b);
                h += 0.0080 * fo(p.y * 46.0 + sx * 34.0 * sign(p.z) + a * 8.0, 2.2) * smoothstep(0.35, 0.65, n3(p * 5.0 + 3.0)) * (1.0 - sl);
                h += 0.0075 * fo((sx * 0.75 - p.y * 0.65) * 85.0 + a * 7.0, 1.7) * sl;
                h += 0.0016 * seam(sx - 0.012) * step(0.0, p.z) + 0.0016 * seam(sx - 0.172 - (p.y - 1.45) * 0.1) * step(1.3, p.y);
            #elif CK == 2
                vec2 d = vec2(p.x, p.y - 0.885); float r = length(d), kn = exp(-pow((p.y - 0.53) / 0.075, 2.0)), hem = smoothstep(0.50, 0.43, p.y);
                h += 0.0105 * fo(atan(d.y, d.x) * 9.0 + a * 7.0, 1.8) * smoothstep(0.24, 0.06, r) * smoothstep(0.0, 0.03, r);
                h += 0.0085 * fo(p.y * 105.0 + p.x * 22.0 + a * 8.0, 1.6) * kn * (0.45 + 0.55 * b);
                h += 0.0070 * fo(p.y * 130.0 - p.x * 30.0 + a * 9.0, 1.5) * hem;
                h += 0.0085 * fo((sx * 30.0 + p.z * 26.0) + p.y * 15.0 + a * 9.0, 2.0) * smoothstep(0.3, 0.7, n3(p * 4.0 + 9.0)) * (1.0 - kn);
                h += 0.0050 * fo(atan(p.x, p.z) * 14.0 + a * 6.0, 1.6) * smoothstep(0.98, 1.05, p.y);
                if (p.z < 0.0) { vec2 q = vec2(sx - 0.085, p.y - 0.955); vec2 e = abs(q) - vec2(0.042, 0.004); h += 0.0022 * seam(max(e.x, abs(q.y)) - 0.0) * step(abs(q.x), 0.045); }
            #elif CK == 3
                h += 0.0030 * fo(p.y * 120.0 + a * 9.0, 2.0) * smoothstep(0.5, 0.8, b);
            #elif CK == 4
                float an = atan(p.x, p.z - 0.045); h = 0.0022 * seam((fract(an / 1.0472 + 0.5) - 0.5) * 0.09) + 0.0008 * (b - 0.5);
            #endif
            return h; }
        vec3 clothN(vec3 vp, vec3 N, out float cav){
            vec3 dx = dFdx(vRest), dy = dFdy(vRest); float px = max(length(dx), length(dy)), far = 1.0 - smoothstep(0.007, 0.022, px), h0 = clothH(vRest);
            cav = mix(1.0, clamp(0.76 + h0 * 40.0, 0.66, 1.06), far);
            vec2 g = vec2(clothH(vRest + dx) - h0, clothH(vRest + dy) - h0) * far;
            float wv = 1.0 - smoothstep(0.00022, 0.00055, px); if (wv > 0.0) { vec3 q = vRest * 2600.0; vec3 q1 = q + dx * 2600.0, q2 = q + dy * 2600.0; float w0 = sin(q.x + q.z) * sin(q.y); g += vec2(sin(q1.x + q1.z) * sin(q1.y) - w0, sin(q2.x + q2.z) * sin(q2.y) - w0) * 0.00010 * wv; }
            vec3 sX = dFdx(vp), sY = dFdy(vp), R1 = cross(sY, N), R2 = cross(N, sX); float det = dot(sX, R1); det *= float(gl_FrontFacing) * 2.0 - 1.0;
            return normalize(abs(det) * N - sign(det) * (g.x * R1 + g.y * R2)); }`;
    function clothMat(m, kind) {
        const U = m.userData.u = { sockC: { value: new T.Color("#222") }, bandC: { value: new T.Color("#eee") } };
        m.onBeforeCompile = (sh) => {
            if (kind === 3) Object.assign(sh.uniforms, U);
            sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aRest; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = aRest;");
            if (kind === 3) sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 sockC, bandC;\n" + BANDS).replace("#include <color_fragment>", "#include <color_fragment>\nif (vRest.y > 0.392 && vRest.y < 0.6) discard; if (vRest.y < 0.6) diffuseColor.rgb = mix(sockC, bandC, band(vRest.y));");
            sh.fragmentShader = "#define CK " + kind + "\n" + sh.fragmentShader.replace("#include <common>", "#include <common>\n" + CLOTH).replace("#include <normal_fragment_maps>", "#include <normal_fragment_maps>\n{ float cav; normal = clothN(-vViewPosition, normal, cav); diffuseColor.rgb *= cav * 0.90; }");
        };
        m.customProgramCacheKey = () => "bbcloth" + kind; m.roughness = 0.86; m.metalness = 0;
    }
    const BANDS = "float band(float y){ float e = 0.0012; return smoothstep(0.290 - e, 0.290 + e, y) * (1.0 - smoothstep(0.324 - e, 0.324 + e, y)) + smoothstep(0.223 - e, 0.223 + e, y) * (1.0 - smoothstep(0.256 - e, 0.256 + e, y)); }\n";      // 양말 줄무늬 두 줄 (높이 m)
    const NOISE = CLOTH.slice(CLOTH.indexOf("float h1("), CLOTH.indexOf("float fo("));
    function skinMat(m) {      // v0.28 피부: 살 속으로 스미는 붉은 기 · 살결 · 이마와 코의 번들거림 · 구레나룻과 관자놀이의 짧은 머리 · 면도 자국
        const U = m.userData.u = { sockC: { value: new T.Color("#222") }, bandC: { value: new T.Color("#eee") }, hairC: { value: new T.Color("#111") }, shave: { value: 0.3 } };
        m.onBeforeCompile = (sh) => {
            Object.assign(sh.uniforms, U);
            sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aRest; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = aRest;");
            sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest; uniform vec3 sockC, bandC, hairC; uniform float shave;\n" + NOISE + BANDS + `
                float poreH(vec3 p){ return n3(p * 900.0) * 0.6 + n3(p * 420.0) * 0.4; }`)
                .replace("#include <map_fragment>", `#include <map_fragment>
                vec3 rp = vRest; float ax = abs(rp.x), legM = step(rp.y, 0.56) * step(ax, 0.36), faceM = smoothstep(1.585, 1.61, rp.y), shine = 0.0;
                if (legM > 0.5 && rp.y < 0.38) discard; if (legM > 0.5) diffuseColor.rgb = mix(sockC, bandC, band(rp.y));      // 바지 끝과 양말 사이로 보이던 맨살 → 양말
                else if (faceM > 0.0) {
                    float nz = n3(rp * vec3(700.0, 260.0, 700.0)), big = n3(rp * 60.0);
                    float side = smoothstep(0.052, 0.063, ax), hair = side * smoothstep(1.685, 1.712, rp.y + (big - 0.5) * 0.012) * smoothstep(0.098, 0.080, rp.z + (big - 0.5) * 0.010) * smoothstep(0.040, 0.052, rp.z);      // 귀 앞 구레나룻 · 관자놀이
                    hair = max(hair, smoothstep(0.012, -0.006, rp.z) * smoothstep(1.625, 1.665, rp.y));      // 뒤통수 아래 목덜미
                    diffuseColor.rgb = mix(diffuseColor.rgb, hairC * (0.8 + nz * 0.9), hair * (0.55 + 0.4 * nz));
                    float jaw = smoothstep(1.672, 1.640, rp.y) * smoothstep(0.045, 0.085, rp.z) + smoothstep(1.692, 1.668, rp.y) * smoothstep(0.030, 0.060, ax) * smoothstep(0.03, 0.06, rp.z) * 0.6;
                    diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.70, 0.74), clamp(jaw, 0.0, 1.0) * shave * (0.45 + 0.55 * nz) * faceM);      // 면도 자국
                    float cheek = exp(-(pow((ax - 0.042) / 0.018, 2.0) + pow((rp.y - 1.678) / 0.016, 2.0))) * step(0.06, rp.z); diffuseColor.rgb *= mix(vec3(1.0), vec3(1.05, 0.92, 0.89), cheek * 0.7);
                    shine = faceM * step(0.08, rp.z) * (exp(-pow(ax / 0.013, 2.0)) * smoothstep(1.66, 1.68, rp.y) + 0.6 * smoothstep(1.722, 1.74, rp.y)); }
                diffuseColor.rgb *= 0.95 + 0.10 * n3(rp * 38.0);`)
                .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + (n3(vRest * 300.0) - 0.5) * 0.14, 0.38, shine * 0.8); if (legM > 0.5) roughnessFactor = 0.9;")
                .replace("#include <normal_fragment_maps>", `#include <normal_fragment_maps>
                { vec3 dx = dFdx(vRest), dy = dFdy(vRest); float px = max(length(dx), length(dy)), k = (1.0 - smoothstep(0.0006, 0.0016, px)) * (1.0 - legM); if (k > 0.0) { float a = poreH(vRest); vec2 g = vec2(poreH(vRest + dx) - a, poreH(vRest + dy) - a) * 0.00016 * k; vec3 sX = dFdx(-vViewPosition), sY = dFdy(-vViewPosition), R1 = cross(sY, normal), R2 = cross(normal, sX); float det = dot(sX, R1); normal = normalize(abs(det) * normal - sign(det) * (g.x * R1 + g.y * R2)); } }`)
                .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ float e = 1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0); totalEmissiveRadiance += diffuseColor.rgb * vec3(0.13, 0.04, 0.025) * (0.35 + e * e) * (1.0 - legM); }");
        };
        m.customProgramCacheKey = () => "bbskin2";
    }
    function eyeMat(m) {      // v0.28 눈: 흰자를 살짝 어둡고 따뜻하게, 눈꺼풀 그늘, 젖은 듯한 광택과 빛 점
        m.roughness = 0.06; m.metalness = 0;
        m.onBeforeCompile = (sh) => {
            sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aRest; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = aRest;");
            sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <map_fragment>", "#include <map_fragment>\n{ float l = dot(diffuseColor.rgb, vec3(0.333)); diffuseColor.rgb *= mix(1.5, 0.80, smoothstep(0.15, 0.5, l)); diffuseColor.rgb *= mix(1.0, 0.45, smoothstep(1.7035, 1.7115, vRest.y)); }")
                .replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\n{ vec3 r = reflect(-normalize(vViewPosition), normal); totalEmissiveRadiance += vec3(0.9, 0.95, 1.0) * smoothstep(0.978, 0.992, dot(r, normalize(vec3(-0.28, 0.42, 0.86)))) * 0.9; }");
        }; m.customProgramCacheKey = () => "bbeye";
    }
    const CLOTHK = { jersey: 1, trim: 1, pants: 2, stripe: 3, sock: 3, under: 3, cap: 4 }, HARD = { helmet: [0.2, 0], cage: [0.35, 0.7], buckle: [0.3, 0.9], gear: [0.42, 0], glove: [0.58, 0], glace: [0.7, 0], belt: [0.38, 0], "Human.shoes05": [0.4, 0], bat: [0.32, 0], bgloves: [0.62, 0] };
    // v0.28 마운드: 가운데 (0, 18.44), 반지름 2.74m, 높이 25cm — 그 위에 선 선수는 그만큼 올림 (전에는 신발이 흙에 묻혔음)
    const moundH = (x, y) => { const r2 = (x * x + (y - 18.44) * (y - 18.44)) / 7.5076; return r2 < 1 ? Math.max(0, 0.27 * Math.sqrt(1 - r2) - 0.02) : 0; };
    let SOLE = null;
    class Actor {
        constructor(look) {
            this.g = new T.Group(); this.m = cloneSkinned(playerSrc); this.m.scale.setScalar(SCALE); this.mir = new T.Group(); this.g.add(this.mir); this.mir.add(this.m); scene.add(this.g);      // mir: 왼손 선수는 이 겹을 좌우로 뒤집음
            this.b = {}; this.parts = {}; this.mats = {}; this.byName = {}; const all = {};
            this.m.traverse((o) => {
                if (o.isBone) all[o.name] = o;
                if (o.isMesh) {      // 재질은 선수마다 따로 (점 색이 있는 것과 없는 것은 구분)
                    o.castShadow = true; const n = o.material.name, k = n + (o.geometry.attributes.color ? "#c" : "");
                    if (!this.mats[k]) { const m = this.mats[k] = o.material.clone(); m.name = n; (this.byName[n] = this.byName[n] || []).push(m);
                        if (/eyelash|eyebrow/.test(n)) { m.transparent = true; m.depthWrite = false; m.alphaTest = 0.02; m.opacity = /brow/.test(n) ? 0.82 : 0.75; m.side = T.DoubleSide; m.polygonOffset = true; m.polygonOffsetFactor = -1; } else { m.transparent = false; m.depthWrite = true; m.side = /body|low-poly|shoes/.test(n) ? T.FrontSide : T.DoubleSide; } }
                    o.material = this.mats[k]; (this.parts[o.name] = this.parts[o.name] || []).push(o); if (o.parent && o.parent.isGroup && o.parent.name) (this.parts[o.parent.name] = this.parts[o.parent.name] || []).push(o);
                }
            });
            for (const n of BN) this.b[n] = all[MAP[n]];
            this.g.updateMatrixWorld(true);      // v0.27: 압축된 점 좌표를 쉬는 자세의 실제 크기(m)로 되돌려 한 번만 만들어 둠
            this.m.traverse((o) => { if (!o.isSkinnedMesh || o.geometry.attributes.aRest || !(CLOTHK[o.material.name] || /^Human\.(body|low-poly)$|^hair$/.test(o.material.name))) return; const p = o.geometry.attributes.position, a = new Float32Array(p.count * 3), M = this.m.matrixWorld.clone().invert().multiply(o.skeleton.bones[0].matrixWorld).multiply(o.skeleton.boneInverses[0]).multiply(o.bindMatrix), v = new T.Vector3(); for (let i = 0; i < p.count; i++) v.fromBufferAttribute(p, i).applyMatrix4(M).toArray(a, i * 3); o.geometry.setAttribute("aRest", new T.BufferAttribute(a, 3)); });
            { const bg = this.bag = new T.Group(), mm = new T.MeshStandardMaterial({ color: 0x14161b, roughness: 0.85 }), b0 = new T.Mesh(new T.CapsuleGeometry(0.062, 0.075, 6, 14), mm), b1 = new T.Mesh(new T.TorusGeometry(0.056, 0.009, 8, 20), mm); b0.scale.set(1, 1, 0.62); b1.rotation.x = Math.PI / 2; b1.position.y = 0.066; b1.scale.set(1, 0.7, 1); bg.add(b0, b1);      // v0.28 심판 허리의 공 주머니
                for (const [x, z] of [[-0.02, 0.008], [0.022, -0.006]]) { const q = new T.Mesh(new T.SphereGeometry(0.0365, 14, 10), new T.MeshStandardMaterial({ color: 0xf2efe8, roughness: 0.6 })); q.position.set(x, 0.062, z); bg.add(q); }
                bg.position.set(-0.185, 0.955, 0.055); bg.rotation.y = -0.9; bg.traverse((o) => { o.castShadow = true; }); this.m.add(bg); this.m.updateMatrixWorld(true); this.b.hips.attach(bg); bg.visible = false; }
            for (const k in this.mats) { const m = this.mats[k]; if (CLOTHK[m.name]) clothMat(m, CLOTHK[m.name]); else if (m.name === "Human.body") skinMat(m); else if (m.name === "Human.low-poly") eyeMat(m); else if (m.name === "hair") { m.roughness = 0.6; m.onBeforeCompile = (sh) => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec3 aRest; varying vec3 vRest;").replace("#include <begin_vertex>", "#include <begin_vertex>\nvRest = aRest;"); sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRest;").replace("#include <map_fragment>", "#include <map_fragment>\nif (abs(vRest.x) > 0.079) discard;"); }; m.customProgramCacheKey = () => "bbhair"; } else if (HARD[m.name]) { m.roughness = HARD[m.name][0]; m.metalness = HARD[m.name][1]; } }
            // 쉬는 자세의 방향을 기억: W0 = 뼈의 방향, P0i = 부모 방향의 역, ax = 팔다리가 뻗은 쪽, C = 그 팔다리를 아래로 내리는 회전
            this.g.updateMatrixWorld(true); this.r = {};
            if (!SOLE) SOLE = this.soles();
            const rest = (o) => ({ o, W0: o.getWorldQuaternion(new T.Quaternion()), P0i: o.parent.getWorldQuaternion(new T.Quaternion()).invert(), pos: o.getWorldPosition(new T.Vector3()), C: new T.Quaternion(), Ci: new T.Quaternion() });
            for (const n of BN) { const r = this.r[n] = rest(this.b[n]); r.W0i = r.W0.clone().invert(); r.P0iW = r.P0i.clone(); }      // P0iW: 부모의 쉬는 방향의 역 (부모의 "몸 기준" 회전을 구할 때 씀)
            for (const n in CHILD) { const r = this.r[n]; r.ax = this.r[CHILD[n]].pos.clone().sub(r.pos); r.len = r.ax.length(); r.ax.normalize(); r.C.setFromUnitVectors(r.ax, DOWN); r.Ci.copy(r.C).invert(); }
            this.hipRest = this.b.hips.position.clone();
            // 손가락: 손바닥 쪽으로 굽히는 축을 쉬는 자세에서 구함
            this.fing = { L: [], R: [] };
            for (const s of ["L", "R"]) {
                const sd = s.toLowerCase(), wp = (n) => all[n].getWorldPosition(new T.Vector3());
                const across = wp("index_01_" + sd).sub(wp("pinky_01_" + sd)).normalize(), dir = wp("middle_02_" + sd).sub(wp("middle_01_" + sd)).normalize();
                const bend = wp("middle_03_" + sd).sub(wp("middle_02_" + sd)).normalize().sub(dir);            // 쉬는 손은 살짝 굽어 있음 → 손바닥 방향
                const palm = bend.length() > 0.02 ? bend.normalize() : new T.Vector3().crossVectors(dir, across).multiplyScalar(s === "L" ? 1 : -1);
                const sgn = new T.Vector3().crossVectors(across, dir).dot(palm) > 0 ? 1 : -1;
                for (const f of FING) for (const k of ["01", "02", "03"]) { const o = all[`${f}_${k}_${sd}`]; if (o) this.fing[s].push(Object.assign(rest(o), { axis: across.clone(), sgn, k })); }
            }
            for (const n of ["num", "front", "logo"]) if (this.mats[n]) { this.mats[n].transparent = true; this.mats[n].depthWrite = false; this.mats[n].polygonOffset = true; this.mats[n].polygonOffsetFactor = -2; this.mats[n].color.set(0xffffff); }
            { const bj = this.m.getObjectByName("batj"); this.bat = new T.Group(); this.bat.add(bj); this.mir.add(this.bat); this.bat.visible = false; }   // 압축(quantize) 때 붙은 크기 값을 그대로 두려고 한 겹 감쌈
            this.pb = BN.map((n) => this.b[n]).concat(this.fing.L.map((f) => f.o), this.fing.R.map((f) => f.o)); this.prevQ = this.pb.map((o) => o.quaternion.clone()); this.fromQ = this.pb.map(() => new T.Quaternion()); this.prevHip = new T.Vector3(); this.fromHip = new T.Vector3(); this.prevM = new T.Vector3(); this.fromM = new T.Vector3(); this.blendT = 9; this.akey = "";
            for (const m of (this.byName.beardm || []).concat(this.byName.hair || [])) { m.transparent = true; m.depthWrite = false; m.vertexColors = true; m.opacity = m.name === "beardm" ? 0.55 : 0.92;      /* v0.23: 수염은 짧은 수염처럼 옅게 */ m.polygonOffset = true; m.polygonOffsetFactor = -1; m.side = T.FrontSide; }
            this.mir.position.y = 0.024; this.idleT = Math.random() * 6;      // 신발 밑창이 땅 위에 오도록 조금 올림 (스파이크는 땅에 박힘)
            this.pos = [0, 0]; this.face = 0; this.anim = "stand"; this.u = 0; this.phase = Math.random() * 6; this.catchBall = false; this.holdBall = false;
            this.setLook(look || {});
        }
        show(n, on) { for (const o of this.parts[n] || []) o.visible = on; }
        setLook(l, who) {
            const set = (n, c) => { if (c !== undefined) for (const m of this.byName[n] || []) m.color.set(c); };
            { const i0 = who ? who.id : 3, h1 = who ? ((i0 * 9301 + 49297) % 233280) / 233280 : 0.45, h2 = who ? ((i0 * 4721 + 9973) % 177147) / 177147 : 0.4; this.sz = 0.955 + 0.10 * h1; this.bw = 0.96 + 0.11 * h2; this.g.scale.setScalar(this.sz); }      // 선수마다 키(약 175~193cm)와 몸집이 다름
            const left = this.left = !!l.left, textTex0 = textTex, textTexL = (w, h, d) => textTex0(w, h, (x, W, H) => { if (left) { x.translate(W, 0); x.scale(-1, 1); } d(x, W, H); });      // 뒤집힌 선수는 글자를 미리 뒤집어 그려 바로 보이게
            const id = who ? who.id : 3, dark = new T.Color(l.cap || "#222").multiplyScalar(0.55).getStyle();
            set("jersey", l.jersey); set("pants", l.pants); set("cap", l.cap); set("helmet", l.cap); set("sock", l.sock || l.cap); set("trim", l.trim || l.cap); set("stripe", l.trim || "#f4f4f2"); set("gear", l.gear || dark); set("under", l.cap);
            set("bgloves", id % 2 ? "#e8e8e8" : "#15171c"); set("hair", ["#0c0a08", "#15100b", "#241a10", "#0c0a08", "#3a2a18"][id % 5]); set("beardm", ["#0c0a08", "#15100b", "#241a10", "#0c0a08", "#3a2a18"][id % 5]);
            // 피부: 선수마다 그림을 골라 입힘 (외국인 이름이면 다른 계열도 나옴)
            const foreign = who && /^[A-Z]\. /.test(who.name), pp_ = who ? E.P(id) : null, older = !!(pp_ && pp_.age >= 31), n7 = skinTex.length >= 7,
                si = !skinTex.length ? -1 : !n7 ? (foreign ? 2 + (id % 2) : id % 2) % skinTex.length : foreign ? [2, 3, 6, 4, 5][(id + (older ? 3 : 0)) % 5] : (older ? 1 : 0);      // 0 젊은 아시아 1 중년 아시아 2 젊은 백인 3 젊은 흑인 4 중년 백인 5 중년 흑인 6 젊은 백인(다른 얼굴)
            for (const m of this.byName["Human.body"] || []) { if (si >= 0) { m.map = skinTex[si]; m.color.set(0xffffff); } m.roughness = 0.52; m.metalness = 0;  m.needsUpdate = true; }
            { const sk = l.sock || l.cap || "#222", bd = l.trim || "#f4f4f2", hc = ["#0c0a08", "#15100b", "#241a10", "#0c0a08", "#3a2a18"][id % 5];
                for (const n of ["Human.body", "sock", "stripe"]) for (const m of this.byName[n] || []) { const u = m.userData.u; if (!u) continue; u.sockC.value.set(sk); u.bandC.value.set(new T.Color(bd).getHex() === new T.Color(sk).getHex() ? "#f4f4f2" : bd); if (u.hairC) { u.hairC.value.set(hc); u.shave.value = 0.15 + 0.75 * (((id * 7919) % 101) / 101); } }
                for (const n in this.byName) if (/eyebrow/.test(n)) for (const m of this.byName[n]) m.color.set(hc).lerp(new T.Color("#5a4030"), 0.35); }
            this.bag.visible = !!l.ump;
            // 쓰는 것: 모자/헬멧/포수 마스크, 글러브, 머리 모양, 수염, 보호대, 장갑, 속옷 소매
            const hel = !!l.helmet, mask = !!l.mask, gearOn = !!l.catcher;
            this.show("helmetm", hel); this.show("hellogo", hel); this.show("capm", (!hel && !mask) || !!l.ump); this.show("capvis", !hel && !mask); this.show("caplogo", !hel && !mask); this.show("cskull", mask && !l.ump);
            this.show("cmask", mask); this.show("cchest", gearOn || !!l.ump); for (const n of ["cshinL", "cshinR", "ckneeL", "ckneeR"]) this.show(n, gearOn);
            this.show("eguard", hel && !!l.atBat); this.show("glove", !hel && !l.noGlove);
            this.show("bgloveL", hel); this.show("bgloveR", hel); const us = id % 3 === 0 && !l.noSleeve; this.show("underL", us); this.show("underR", us);
            this.show("hairA", id % 3 !== 1); this.show("hairB", id % 3 === 1); this.show("beard", id % 4 === 2 && !mask);      // 수염: 넷 중 한 명 (가장자리가 옅어지게 만든 것)
            const k = (n) => ((id * 9301 + n * 49297) % 233280) / 233280 - 0.5;                  // 선수마다 머리 비율을 조금씩 다르게
            this.b.head.scale.set(1 + k(1) * 0.07, 1 + k(2) * 0.06, 1 + k(3) * 0.07);
            for (const o of this.parts.body || []) if (o.morphTargetDictionary && o.morphTargetInfluences) {      // 얼굴 생김새: 넓은 · 긴 · 둥근 · 날카로운 얼굴 변형을 선수마다 섞음
                const inf = o.morphTargetInfluences; for (let i = 0; i < inf.length; i++) inf[i] = Math.max(0, k(4 + i) * 2.2);
            }
            // 등번호 · 이름 · 가슴 글자 · 모자 표지
            const ink = l.ink || l.trim || l.cap || "#111";
            const tex = (n, t) => { const m = this.mats[n]; if (!m) return; if (m.map) m.map.dispose(); m.map = t; m.visible = !!t; m.needsUpdate = true; };
            tex("num", who ? textTexL(256, 256, (x) => { x.fillStyle = ink; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 44px 'Malgun Gothic',sans-serif"; x.fillText(who.name.replace(/^[A-Z]\. /, ""), 128, 40, 230); x.font = "900 170px Arial,sans-serif"; x.fillText(String(who.num), 128, 158); }) : null);
            tex("front", who && who.team ? textTexL(512, 192, (x) => { x.fillStyle = ink; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 italic 120px 'Malgun Gothic',sans-serif"; x.fillText(who.team, 256, 100, 480); }) : null);
            tex("logo", who && who.team ? textTexL(128, 128, (x) => { x.fillStyle = l.logo || "#f4f4f2"; x.textAlign = "center"; x.textBaseline = "middle"; x.font = "900 104px 'Malgun Gothic',sans-serif"; x.fillText(who.team[0], 64, 70); }) : null);
        }
        // v0.28: 신발 바닥에서 가장 낮은 점을 재서 땅에 닿게 몸 전체를 내림 (전에는 타자 · 포수 11cm, 야수 3~5cm 떠 있었음). 내려갈 때는 빠르게, 뛰어오를 때는 천천히 따라가 도약은 남김
        soles() {
            const out = [], v = new T.Vector3(); this.m.traverse((o) => { if (!o.isSkinnedMesh || !/shoes05$/.test(o.material.name)) return; const si = o.geometry.attributes.skinIndex, by = {};
                for (let i = 0; i < si.count; i++) { o.getVertexPosition(i, v); v.applyMatrix4(o.matrixWorld); const n = o.skeleton.bones[si.getX(i)].name; (by[n] = by[n] || []).push(v.clone()); }
                for (const n in by) { const bn = o.skeleton.bones.find((x) => x.name === n), lo = Math.min(...by[n].map((q) => q.y)), L = by[n].filter((q) => q.y < lo + 0.012); for (const f of [(q) => q.x, (q) => -q.x, (q) => q.z, (q) => -q.z]) { const q = L.reduce((a, c) => (f(c) > f(a) ? c : a)); out.push([n, bn.worldToLocal(q.clone())]); } } });
            return out;
        }
        ground(dt) {
            if (this.hidden) return; if (!this.sole) this.sole = SOLE.map(([n, p]) => [this.m.getObjectByName(n), p]);
            const air = /^(slide|dive|fall|jump)/.test(this.anim) || (this.anim === "clip" && /slide|dive|jump/.test(this.clip)); let lo = 9; const lr = [9, 9];
            if (!air) { this.g.updateMatrixWorld(true); for (const [b, p] of this.sole) { v3.copy(p).applyMatrix4(b.matrixWorld); const k = /_l$/.test(b.name) ? 0 : 1; lr[k] = Math.min(lr[k], v3.y - moundH(v3.x, -v3.z)); } lo = Math.min(lr[0], lr[1]); lo += clamp((Math.max(lr[0], lr[1]) - lo) * 0.5, 0, 0.015) * (Math.abs(lr[0] - lr[1]) < 0.06 ? 1 : 0); }
            const want = air ? 0.024 : clamp(this.mir.position.y - (lo - 0.004) / (this.g.scale.y || 1), -0.3, 0.08), cur = this.mir.position.y;
            if (this.gr0 === undefined || dt <= 0) { this.gr0 = 1; if (!air) this.mir.position.y = want; } else this.mir.position.y = cur + (want - cur) * (1 - Math.exp(-dt * (air ? 8 : want > cur ? 30 : this.anim === "run" ? 1.2 : 9)));
        }
        place(fx, fy, face) { this.pos = [fx, fy]; if (face !== undefined) this.face = face; }
        faceTo(fx, fy) { this.face = Math.atan2(fx - this.pos[0], -(fy - this.pos[1])); }
        // 관절 하나에 "몸 기준 회전" q 를 넣음
        setQ(n, q) { const r = this.r[n]; this.b[n].quaternion.copy(r.P0i).multiply(q).multiply(r.W0); }
        E(e, k) { if (!e) return qE.identity(); eu.set(e[0] * DEG * (k || 1), e[1] * DEG * (k || 1), e[2] * DEG * (k || 1)); return qE.setFromEuler(eu); }
        update(dt, ballPos) {
            this.g.position.set(this.pos[0], moundH(this.pos[0], this.pos[1]) * 0.94, -this.pos[1]); this.g.rotation.y = this.face; this.g.visible = !this.hidden;
            if (this.hidden) return;
            // 왼손 선수: 오른손 기준으로 자세를 계산한 뒤 통째로 좌우를 뒤집음
            const bw = this.bw || 1; this.mir.scale.set(bw, 1, bw); this.g.updateMatrixWorld(true);
            if (this.left && ballPos) { ballPos = this.g.worldToLocal(ballPos.clone()); ballPos.x = -ballPos.x; this.g.localToWorld(ballPos); }
            const idle = this.anim === "ready" || this.anim === "ofready" || this.anim === "ump", squat = this.anim === "catcher", scoop = this.anim === "scoop", reach = this.anim === "reach", recv = this.anim === "recv", tag = this.anim === "tag", cheer = this.anim === "cheer"; this.idleT += dt; this.animT = (this.animT || 0) + dt;
            const cl = !CLIPS ? null : this.anim === "clip" ? CLIPS[this.clip] : this.anim === "run" ? CLIPS.run : this.anim === "walk" ? CLIPS.walk : this.anim === "throw" ? CLIPS.pitch : this.anim === "ready" ? (CLIPS.ready2 || CLIPS.ready) : this.anim === "ump" ? (CLIPS.half || CLIPS.ready) : idle ? CLIPS.ready : squat ? CLIPS.squat : scoop ? CLIPS.scoop : reach ? CLIPS.reach : recv ? CLIPS.ready : tag ? CLIPS.tag || null : cheer ? CLIPS[(this.pid || 0) % 2 ? "cheer2" : "cheer"] || null : null;
            const key = this.anim + (this.anim === "clip" ? ":" + this.clip : "");
            if (key !== this.akey || this.reblend) { this.reblend = false; if (this.akey) { for (let i = 0; i < this.pb.length; i++) this.fromQ[i].copy(this.prevQ[i]); this.fromHip.copy(this.prevHip); this.fromM.copy(this.prevM); this.blendT = 0; } this.akey = key; this.animT = 0; }
            this.batClip = null;
            if (cl) {
                if (this.anim === "run" || this.anim === "walk") { this.ct = (((this.phase / (Math.PI * 2)) % 1) + 1) % 1 * cl.dur; this.clipFrom = -1; }
                else if (this.anim === "throw") { this.clipFrom = cl.key - 0.33; this.ct = cl.key + (this.u - 0.6) * 0.55; }
                else if (idle) { this.clipFrom = -1; if (cl.loop) this.ct = this.idleT % cl.dur; else { const u = (this.idleT * 0.3 / cl.dur) % 2; this.ct = (u < 1 ? u : 2 - u) * cl.dur * 0.999; } }      // 이어 돌지 않는 짧은 녹화는 천천히 왔다 갔다
                else if (scoop) { this.clipFrom = -1; this.ct = Math.min(this.animT * 1.5, cl.dur * 0.999); }      // 허리를 숙여 내려간 뒤 그 자세로 기다림
                else if (squat) { this.clipFrom = -1; this.ct = 0; }
                else if (reach) { this.clipFrom = -1; this.ct = Math.min(this.animT * 1.3, cl.dur * 0.999); }      // 몸을 낮췄다가 위로 뻗고 그 자세로 기다림
                else if (recv) { this.clipFrom = -1; this.ct = this.idleT % cl.dur; }
                else if (tag) { this.clipFrom = -1; this.ct = Math.min(this.animT * 2.4, cl.dur * 0.999); }      // 빠르게 몸을 낮추고 그 자세로 기다림 (모션 캡처) — 글러브는 아래에서 주자 쪽으로
                else if (cheer) { this.clipFrom = -1; this.ct = (this.idleT + ((this.pid || 0) % 7) * 0.23) % cl.dur; }      // 환호 (모션 캡처, 선수마다 박자가 다름)
                else if (this.waggle) { this.clipFrom = -1; const u = (this.idleT * 0.45 / 0.3) % 2; this.ct = (u < 1 ? u : 2 - u) * 0.3; if (this.clip !== "pitch") this.batClip = this.clip; }      // 타석 · 마운드에서 기다릴 때: 녹화의 첫 0.3초를 천천히 왔다 갔다
                else { this.clipFrom = -1; if (this.clip !== "pitch") this.batClip = this.clip; }
                this.clipUpdate(cl);
                if (idle || squat || scoop || reach || recv || tag) {      // 하체 · 몸통은 모션 캡처, 손 위치는 야구 자세에 맞춰 계산 (공이 오면 글러브가 공을 따라감)
                    const hand = { ready: [[0.22, 0.60, 0.36], [-0.2, 0.58, 0.34]], ofready: [[0.24, 0.80, 0.26], [-0.22, 0.80, 0.24]], ump: [[0.2, 0.56, 0.3], [-0.2, 0.56, 0.3]], catcher: [[0.1, 0.56, 0.52], [-0.24, 0.30, 0.10]], scoop: [[0.1, 0.16, 0.5], [-0.1, 0.24, 0.46]], reach: [[0.18, 1.95, 0.22], [-0.24, 1.2, 0.2]], recv: [[0.12, 1.22, 0.5], [-0.2, 1.02, 0.3]], tag: [[0.04, 0.2, 0.55], [-0.22, 0.6, 0.3]] }[this.anim];
                    let tl = new T.Vector3(hand[0][0], hand[0][1], hand[0][2]).applyMatrix4(this.g.matrixWorld); const tr = new T.Vector3(hand[1][0], hand[1][1], hand[1][2]).applyMatrix4(this.g.matrixWorld);
                    if (this.catchBall && ballPos) { this.b.shoulderL.getWorldPosition(v3); if (v3.distanceTo(ballPos) < 1.7) tl = ballPos.clone(); }
                    this.ik("R", tr); this.ik("L", tl); this.g.updateMatrixWorld(true);
                    if (!scoop && !reach && !tag) { this.lookLevel("neck", 0.45); this.lookLevel("head", 0.85); } this.g.updateMatrixWorld(true);      // 고개를 들어 타석 쪽을 봄 (녹화한 사람은 바닥을 보고 있음)
                }
                if (this.armUp) { this.ik("R", new T.Vector3(-0.3, 2.02, 0.18).applyMatrix4(this.g.matrixWorld)); this.g.updateMatrixWorld(true); }      // 홈런 치고 들어올 때 한 팔을 듦
            } else this.poseUpdate(ballPos);
            // 동작이 바뀐 직후 0.22초 동안은 앞 자세에서 부드럽게 넘어감
            if (this.blendT < 0.22) {
                this.blendT += dt; const w = clamp(this.blendT / 0.22, 0, 1), k = w * w * (3 - 2 * w);
                for (let i = 0; i < this.pb.length; i++) { q1.copy(this.pb[i].quaternion); this.pb[i].quaternion.copy(this.fromQ[i]).slerp(q1, k); }
                v3.copy(this.b.hips.position); this.b.hips.position.copy(this.fromHip).lerp(v3, k); v3.copy(this.m.position); this.m.position.copy(this.fromM).lerp(v3, k);
                this.g.updateMatrixWorld(true);
            }
            for (let i = 0; i < this.pb.length; i++) this.prevQ[i].copy(this.pb[i].quaternion); this.prevHip.copy(this.b.hips.position); this.prevM.copy(this.m.position);
            if (this.batClip && !this.noBat) this.clipBat(); else if (cl) this.bat.visible = false;
            if (this.left) { this.mir.scale.x = -bw; this.g.updateMatrixWorld(true); }
        }
        poseUpdate(ballPos) {
            const P = poseOf(this), R = this.r;
            const f = P.fk;
            this.setQ("hips", this.E(f.hips)); this.setQ("spine", this.E(f.spine, 0.34)); this.setQ("spine2", this.E(f.spine, 0.33)); this.setQ("chest", this.E(f.spine, 0.33)); this.setQ("neck", this.E(f.neck, 0.5)); this.setQ("head", this.E(f.neck, 0.5));
            for (const s of ["R", "L"]) {
                this.setQ("shoulder" + s, q1.copy(this.E(f["shoulder" + s])).multiply(R["shoulder" + s].C));
                this.setQ("elbow" + s, q1.copy(R["shoulder" + s].Ci).multiply(this.E(f["elbow" + s])).multiply(R["elbow" + s].C));
                this.setQ("hand" + s, q1.identity());
                this.setQ("hip" + s, q1.copy(this.E(f["hip" + s])).multiply(R["hip" + s].C));
                this.setQ("knee" + s, q1.copy(R["hip" + s].Ci).multiply(this.E(f["knee" + s])).multiply(R["knee" + s].C));
                this.setQ("ankle" + s, q1.copy(R["knee" + s].Ci).multiply(this.E(f["ankle" + s])));
            }
            this.b.hips.position.copy(this.hipRest).add(v3.set(0, -(P.drop || 0) / SCALE, 0).applyQuaternion(R.hips.P0i)); this.m.position.set(0, 0, P.fwd || 0);
            // 손가락 굽힘 (0 = 편 손, 1 = 꽉 쥠)
            const gr = { R: P.gripR !== undefined ? P.gripR : (P.bat ? 1 : this.holdBall ? 0.75 : 0.28), L: P.gripL !== undefined ? P.gripL : (P.bat ? 1 : 0.32) };
            for (const s of ["R", "L"]) for (const fb of this.fing[s]) { q2.setFromAxisAngle(fb.axis, fb.sgn * (fb.k === "03" ? 0.2 + 0.8 * gr[s] : 0.25 + 1.05 * gr[s])); fb.o.quaternion.copy(fb.P0i).multiply(q2).multiply(fb.W0); }
            this.g.updateMatrixWorld(true);
            // 손 목표 (몸통 틀 좌표 → 세계 좌표), 공을 받을 때는 글러브가 공을 따라감
            const body = (a, out) => out.set(a[0], a[1] - (P.drop || 0), a[2] + (P.fwd || 0)).applyMatrix4(this.g.matrixWorld);
            let tl = P.ikL ? body(P.ikL, new T.Vector3()) : null; const tr = P.ikR ? body(P.ikR, new T.Vector3()) : null;
            if (this.catchBall && ballPos) { this.b.shoulderL.getWorldPosition(v3); if (v3.distanceTo(ballPos) < 1.7) tl = ballPos.clone(); }
            if (tr) this.ik("R", tr, P.poleR); if (tl) this.ik("L", tl, P.poleL);
            if (P.bat) { this.bat.visible = true; this.bat.position.set(P.bat.p[0], P.bat.p[1] - (P.drop || 0), P.bat.p[2] + (P.fwd || 0)); v3.set(P.bat.d[0], P.bat.d[1], P.bat.d[2]).normalize(); this.bat.quaternion.setFromUnitVectors(UP, v3); } else this.bat.visible = false;
        }
        // 목 · 머리를 몸이 숙인 것과 상관없이 정면(선수가 보는 쪽)으로 세움. k = 얼마나 세울지 (1 = 완전히)
        lookLevel(n, k) { const r = this.r[n], o = this.b[n], D = o.parent.getWorldQuaternion(new T.Quaternion()).multiply(r.P0iW); q1.copy(D).invert().multiply(this.g.quaternion); q2.identity().slerp(q1, k); this.setQ(n, q2); o.updateWorldMatrix(false, false); }
        // 한 마디를 세계 방향 d 로 향하게 함 (부모가 이미 갱신되어 있어야 함)
        aim(n, d) { const r = this.r[n], o = this.b[n], pa = o.parent.getWorldQuaternion(new T.Quaternion()).multiply(r.P0iW); q1.setFromUnitVectors(r.ax, d.applyQuaternion(pa.invert())); this.setQ(n, q1); o.updateWorldMatrix(false, false); }
        // 모션 캡처 재생: 엉덩이 위치 · 몸통 회전은 그대로, 팔다리는 방향을 따라감
        clipUpdate(c) {
            const R = this.r, F = c.f, w = c.w, ft = clamp((this.ct || 0) * c.fps, 0, c.n - 1), i0 = Math.floor(ft), i1 = c.loop ? (i0 + 1) % c.n : Math.min(c.n - 1, i0 + 1), u = ft - i0, a = i0 * w, b = i1 * w;
            const L = (o) => lerp(F[a + o], F[b + o], u), Q = (o, out) => out.set(F[a + o], F[a + o + 1], F[a + o + 2], F[a + o + 3]).slerp(q2.set(F[b + o], F[b + o + 1], F[b + o + 2], F[b + o + 3]), u);
            const k = R.hips.pos.y / c.hipY; let rx = L(0), rz = L(2);
            if (this.clipFrom >= 0) { const g0 = Math.round(clamp(this.clipFrom * c.fps, 0, c.n - 1)) * w; rx -= F[g0]; rz -= F[g0 + 2]; }      // 중간부터 트는 동작(송구)은 그 시점의 위치를 0 으로
            this.m.position.set(rx * k, 0, rz * k);
            this.setQ("hips", Q(3, new T.Quaternion()));
            this.b.hips.position.copy(this.hipRest).add(v3.set(0, (L(1) - c.hipY) * k / SCALE, 0).applyQuaternion(R.hips.P0i));
            const qc = new T.Quaternion().slerp(Q(7, new T.Quaternion()), 1 / 3); this.setQ("spine", qc); this.setQ("spine2", qc); this.setQ("chest", qc);
            const qn = new T.Quaternion().slerp(Q(11, new T.Quaternion()), 0.5); this.setQ("neck", qn); this.setQ("head", qn);
            this.g.updateMatrixWorld(true);
            const names = ["shoulderL", "elbowL", "shoulderR", "elbowR", "hipL", "kneeL", "hipR", "kneeR", "ankleL", "ankleR"];
            for (let i = 0; i < 10; i++) { const o = 15 + i * 3; this.aim(names[i], v1.set(L(o), L(o + 1), L(o + 2)).normalize().applyQuaternion(this.g.quaternion)); }
            const batClip = !!this.batClip, gr = { R: batClip ? 1 : (this.holdBall ? 0.75 : 0.3), L: batClip ? 1 : 0.35 };
            for (const s of ["R", "L"]) { this.setQ("hand" + s, q1.identity()); for (const fb of this.fing[s]) { q2.setFromAxisAngle(fb.axis, fb.sgn * (fb.k === "03" ? 0.2 + 0.8 * gr[s] : 0.25 + 1.05 * gr[s])); fb.o.quaternion.copy(fb.P0i).multiply(q2).multiply(fb.W0); } }
            this.g.updateMatrixWorld(true);
            if (this.batClip === "swing") {      // 스윙: 위 손(오른손)이 아래 손 바로 위를 잡도록 팔을 다시 맞춤 (녹화한 사람과 팔 길이가 달라 벌어지는 것 보정)
                const lw = this.b.handL.getWorldPosition(new T.Vector3()), rw = this.b.handR.getWorldPosition(new T.Vector3()), d = rw.clone().sub(lw), len = d.length();
                if (len > 1e-4 && (len > 0.1 || len < 0.065)) {
                    const S = this.b.shoulderR.getWorldPosition(new T.Vector3()), El = this.b.elbowR.getWorldPosition(new T.Vector3()), tg = lw.addScaledVector(d.normalize(), clamp(len, 0.065, 0.1));
                    const n = tg.clone().sub(S).normalize(), pole = El.sub(S); pole.addScaledVector(n, -pole.dot(n)); if (pole.length() < 0.01) pole.set(0, -1, 0); pole.normalize().applyQuaternion(this.g.quaternion.clone().invert());
                    this.ik("R", tg, [pole.x, pole.y, pole.z]); this.g.updateMatrixWorld(true);
                }
            }
        }
        clipBat() {       // 방망이: 아래 손(왼손)에서 위 손(오른손) 쪽으로
            const lo = this.handPos("L"), hi = this.handPos("R"), d = hi.clone().sub(lo); if (d.length() < 0.03) d.set(0, 1, 0); d.normalize();
            this.bat.visible = true; this.bat.position.copy(this.g.worldToLocal(lo.addScaledVector(d, -0.11))); this.bat.quaternion.setFromUnitVectors(UP, d.applyQuaternion(this.g.quaternion.clone().invert()));
        }
        // 팔 두 마디 IK: 손목이 target 에 닿게 어깨 · 팔꿈치를 돌림
        ik(s, target, pole) {
            const sh = this.b["shoulder" + s], rs = this.r["shoulder" + s], re = this.r["elbow" + s], L1 = rs.len * (this.sz || 1), L2 = (re.len + 0.075) * (this.sz || 1);
            const S = sh.getWorldPosition(new T.Vector3()), d = target.clone().sub(S), dist = clamp(d.length(), 0.08, L1 + L2 - 0.004), n = d.normalize();
            const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist), h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
            const p = new T.Vector3(pole ? pole[0] : (s === "R" ? -0.5 : 0.5), pole ? pole[1] : -1, pole ? pole[2] : -0.3).applyQuaternion(this.g.quaternion);
            p.addScaledVector(n, -p.dot(n)).normalize();
            const El = S.clone().addScaledVector(n, a).addScaledVector(p, h), T2 = S.clone().addScaledVector(n, dist);
            // 부모(가슴)의 "몸 기준" 세계 회전
            const pa = sh.parent.getWorldQuaternion(new T.Quaternion()).multiply(rs.P0iW);
            const qs = new T.Quaternion().setFromUnitVectors(rs.ax, El.clone().sub(S).normalize().applyQuaternion(pa.clone().invert())); this.setQ("shoulder" + s, qs);
            const sa = pa.multiply(qs);
            const qe = new T.Quaternion().setFromUnitVectors(re.ax, T2.sub(El).normalize().applyQuaternion(sa.invert())); this.setQ("elbow" + s, qe);
            sh.updateWorldMatrix(false, true);
        }
        handPos(s) { const h = this.b["hand" + s], e = this.b["elbow" + s], a = h.getWorldPosition(new T.Vector3()), c = e.getWorldPosition(v3); return a.addScaledVector(a.clone().sub(c).normalize(), 0.08); }
    }
    // 자세 모음: { fk: 관절 각도(도), drop: 엉덩이 낮춤, fwd: 앞으로 디딤, ikL/ikR: 손 목표, bat: 방망이 }
    function poseOf(a) {
        const u = a.u;
        switch (a.anim) {
            case "ready": return { drop: 0.16, fk: { spine: [26, 0, 0], neck: [-18, 0, 0], hipR: [-42, 0, -9], hipL: [-42, 0, 9], kneeR: [58, 0, 0], kneeL: [58, 0, 0], ankleR: [-12, 0, 0], ankleL: [-12, 0, 0] }, ikR: [-0.2, 0.72, 0.36], ikL: [0.22, 0.72, 0.38] };
            case "ofready": return { drop: 0.07, fk: { spine: [14, 0, 0], neck: [-8, 0, 0], hipR: [-22, 0, -8], hipL: [-22, 0, 8], kneeR: [30, 0, 0], kneeL: [30, 0, 0] }, ikR: [-0.22, 0.86, 0.22], ikL: [0.24, 0.86, 0.24] };
            case "catcher": return { drop: 0.5, fk: { spine: [18, 0, 0], neck: [-14, 0, 0], hipR: [-108, 0, -26], hipL: [-108, 0, 26], kneeR: [140, 0, 0], kneeL: [140, 0, 0], ankleR: [-20, 0, 0], ankleL: [-20, 0, 0] }, ikL: [0.1, 0.78, 0.6], ikR: [-0.24, 0.55, 0.1] };
            case "ump": return { drop: 0.22, fk: { spine: [30, 0, 0], neck: [-22, 0, 0], hipR: [-50, 0, -12], hipL: [-50, 0, 12], kneeR: [70, 0, 0], kneeL: [70, 0, 0] }, ikL: [0.2, 0.62, 0.3], ikR: [-0.2, 0.62, 0.3] };
            case "run": { const s = Math.sin(a.phase), c = Math.cos(a.phase), k = a.jog ? 0.6 : 1;
                return { drop: 0.05 + 0.03 * Math.abs(c), fk: { spine: [16 * k, -8 * s * k, 0], neck: [-8, 0, 0], hipL: [-18 - 52 * s * k, 0, 0], hipR: [-18 + 52 * s * k, 0, 0], kneeL: [30 + 62 * Math.max(0, -c) * k, 0, 0], kneeR: [30 + 62 * Math.max(0, c) * k, 0, 0], shoulderL: [48 * s * k, 0, 6], shoulderR: [-48 * s * k, 0, -6], elbowL: [-88, 0, 0], elbowR: [-88, 0, 0] } }; }
            case "pitch": {
                const fk = { hips: [0, kf(u, [[0, 0], [0.3, -78], [0.5, -84], [0.62, 12], [0.8, 52], [1, 40]]), 0], spine: [kf(u, [[0, 2], [0.35, -4], [0.56, 6], [0.64, 30], [0.8, 58], [1, 36]]), kf(u, [[0, 0], [0.5, -10], [0.64, 16], [1, 10]]), 0], neck: [kf(u, [[0, 0], [0.62, -14], [0.8, -30], [1, -20]]), kf(u, [[0, 0], [0.3, 70], [0.5, 78], [0.62, 0], [1, -20]]), 0],
                    hipL: [kf(u, [[0, 0], [0.32, -98], [0.48, -74], [0.62, -58], [1, -46]]), 0, kf(u, [[0, 2], [0.5, 4], [0.62, 12], [1, 10]])], kneeL: [kf(u, [[0, 0], [0.32, 112], [0.48, 64], [0.62, 40], [1, 34]]), 0, 0],
                    hipR: [kf(u, [[0, 0], [0.5, 4], [0.62, 34], [0.8, 6], [1, -34]]), 0, -3], kneeR: [kf(u, [[0, 0], [0.5, 22], [0.62, 48], [0.8, 88], [1, 62]]), 0, 0] };
                return { fk, drop: kf(u, [[0, 0], [0.32, 0], [0.48, 0.07], [0.62, 0.3], [0.8, 0.32], [1, 0.18]]), fwd: kf(u, [[0, 0], [0.4, 0], [0.62, 0.95], [1, 1.05]]),
                    ikR: kf(u, [[0, [-0.02, 1.28, 0.2]], [0.32, [-0.05, 1.24, 0.18]], [0.46, [-0.32, 0.86, -0.36]], [0.56, [-0.46, 1.62, -0.44]], [0.62, [-0.34, 1.95, 0.42]], [0.7, [0.02, 1.2, 0.78]], [0.82, [0.24, 0.7, 0.5]], [1, [0.24, 0.8, 0.4]]]),
                    ikL: kf(u, [[0, [0.05, 1.28, 0.22]], [0.32, [0.06, 1.26, 0.2]], [0.5, [0.2, 1.4, 0.62]], [0.62, [0.32, 1.18, 0.3]], [1, [0.3, 1.1, 0.16]]]), poleR: [-0.7, u > 0.5 && u < 0.66 ? 0.2 : -0.6, -0.4], poleL: [0.6, -0.8, 0] };
            }
            case "throw": return { drop: kf(u, [[0, 0.08], [0.6, 0.14], [1, 0.1]]), fwd: kf(u, [[0, 0], [0.6, 0.35], [1, 0.4]]),
                fk: { hips: [0, kf(u, [[0, -40], [0.35, -62], [0.6, 14], [1, 36]]), 0], spine: [kf(u, [[0, 6], [0.6, 22], [1, 34]]), 0, 0], hipL: [kf(u, [[0, -10], [0.6, -44], [1, -36]]), 0, 6], kneeL: [kf(u, [[0, 16], [0.6, 30], [1, 26]]), 0, 0], hipR: [kf(u, [[0, 0], [0.6, 20], [1, -8]]), 0, 0], kneeR: [kf(u, [[0, 12], [0.6, 34], [1, 48]]), 0, 0] },
                ikR: kf(u, [[0, [-0.1, 1.15, 0.24]], [0.35, [-0.42, 1.55, -0.36]], [0.6, [-0.3, 1.82, 0.46]], [0.8, [0.1, 1.0, 0.66]], [1, [0.2, 0.85, 0.42]]]), ikL: kf(u, [[0, [0.1, 1.15, 0.26]], [0.45, [0.24, 1.3, 0.5]], [1, [0.28, 1.08, 0.18]]]), poleR: [-0.7, u > 0.3 && u < 0.64 ? 0.2 : -0.6, -0.4] };
            case "slide": return { drop: 0.70, fk: { hips: [-58, 0, 0], spine: [14, 0, 0], neck: [24, 0, 0], hipR: [-30, 0, -5], kneeR: [6, 0, 0], hipL: [-62, 0, 14], kneeL: [108, 0, 0] }, ikL: [0.38, 0.5, -0.3], ikR: [-0.36, 0.8, -0.2] };      // 발부터 들어가는 슬라이딩
            case "dive": return { drop: 0.72, fk: { hips: [74, 0, 0], spine: [-6, 0, 0], neck: [-46, 0, 0], hipR: [8, 0, -7], hipL: [-6, 0, 9], kneeR: [14, 0, 0], kneeL: [30, 0, 0] }, ikL: [0.16, 0.95, 1.0], ikR: [-0.3, 0.8, 0.62] };      // v0.36 몸을 던져 글러브를 뻗음
            case "tag": return { drop: 0.3, fk: { spine: [42, 0, 0], hipR: [-72, 0, -10], hipL: [-72, 0, 10], kneeR: [92, 0, 0], kneeL: [92, 0, 0], neck: [-18, 0, 0] }, ikL: [0.04, 0.2, 0.55], ikR: [-0.22, 0.6, 0.3] };      // 글러브를 내려 태그
            case "cheer": return { drop: 0.02 + 0.05 * Math.abs(Math.sin((a.idleT || 0) * 8)), fk: { spine: [-4, 0, 0], neck: [-6, 0, 0] }, ikL: [0.3, 2.02, 0.12], ikR: [-0.3, 2.02, 0.12] };      // 두 팔 들고 환호
            case "recv": return { drop: 0.1, fk: { spine: [10, 0, 0], hipR: [-20, 0, -8], hipL: [-26, 0, 8], kneeR: [28, 0, 0], kneeL: [30, 0, 0], neck: [-6, 0, 0] }, ikL: [0.12, 1.22, 0.5], ikR: [-0.2, 1.02, 0.3] };      // 송구 받기: 글러브를 가슴 앞에 내밀고 기다림
            case "reach": return { drop: 0.06, fk: { spine: [6, 0, 0], hipR: [-10, 0, -6], hipL: [-10, 0, 6], kneeR: [14, 0, 0], kneeL: [14, 0, 0], neck: [-24, 0, 0] }, ikL: [0.18, 1.95, 0.22], ikR: [-0.24, 1.2, 0.2] };
            case "scoop": return { drop: 0.34, fk: { spine: [48, 0, 0], neck: [-30, 0, 0], hipR: [-70, 0, -14], hipL: [-70, 0, 14], kneeR: [92, 0, 0], kneeL: [92, 0, 0] }, ikL: [0.08, 0.18, 0.52], ikR: [-0.1, 0.3, 0.44] };
            case "bat": {       // u: 0 준비 → 0.3 뒤로 당김 → 0.5 맞는 순간 → 1 끝까지
                const hy = kf(u, [[0, 0], [0.3, -8], [0.5, 58], [1, 92]]);
                return { drop: 0.09, fk: { hips: [0, hy, 0], spine: [12, kf(u, [[0, -4], [0.3, -22], [0.5, 22], [1, 46]]), 0], neck: [-4, kf(u, [[0, 78], [0.3, 86], [0.5, 30], [1, 6]]), 0], hipL: [kf(u, [[0, -16], [0.3, -26], [0.5, -22], [1, -14]]), 0, kf(u, [[0, 13], [0.3, 22], [1, 16]])], hipR: [kf(u, [[0, -16], [0.5, -4], [1, 12]]), 0, -13], kneeL: [kf(u, [[0, 24], [0.5, 14], [1, 12]]), 0, 0], kneeR: [kf(u, [[0, 24], [0.5, 42], [1, 58]]), 0, 0] },
                    bat: { p: kf(u, [[0, [-0.2, 1.36, 0.1]], [0.3, [-0.3, 1.4, 0.04]], [0.42, [-0.12, 1.16, 0.26]], [0.5, [0.2, 1.0, 0.44]], [0.62, [0.44, 1.08, 0.3]], [0.8, [0.42, 1.34, -0.02]], [1, [0.26, 1.5, -0.2]]]),
                        d: kf(u, [[0, [-0.28, 0.9, -0.3]], [0.3, [-0.6, 0.72, -0.34]], [0.42, [-0.92, 0.2, 0.3]], [0.5, [-0.16, -0.1, 1]], [0.62, [0.95, 0.0, 0.3]], [0.8, [0.5, 0.4, -0.76]], [1, [-0.3, 0.55, -0.78]]]) }, grip: true };
            }
            case "bunt": return { drop: 0.2, fk: { hips: [0, 62, 0], spine: [26, 12, 0], neck: [-10, 20, 0], hipL: [-34, 0, 14], hipR: [-34, 0, -14], kneeL: [52, 0, 0], kneeR: [52, 0, 0] }, bat: { p: [-0.12, 1.0, 0.4], d: [1, 0.06, 0.22] }, grip: true, wide: true };
            case "walk": return { fk: { shoulderL: [0, 0, 8], shoulderR: [0, 0, -8] } };
            default: return { fk: { shoulderL: [0, 0, 7], shoulderR: [0, 0, -7], elbowL: [-10, 0, 0], elbowR: [-10, 0, 0] } };
        }
    }
    // 방망이를 쥔 손: 자세의 bat 에서 손 목표를 만든다
    const _poseOf = poseOf;
    poseOf = function (a) { const P = _poseOf(a); if (P.bat && P.grip) { const b = P.bat, l = Math.hypot(b.d[0], b.d[1], b.d[2]) || 1, d = b.d.map((x) => x / l); const at = (k) => [b.p[0] + d[0] * k, b.p[1] + d[1] * k, b.p[2] + d[2] * k]; P.ikL = at(P.wide ? 0.42 : 0.07); P.ikR = at(P.wide ? 0.08 : 0.17); P.poleL = [0.2, -1, -0.2]; P.poleR = [-0.6, -0.8, -0.4]; } return P; };

    // ---------- 공 ----------
    const ball = new T.Mesh(new T.SphereGeometry(0.055, 12, 10), new T.MeshStandardMaterial({ color: 0xffffff, emissive: 0x666666, roughness: 0.5 })); ball.castShadow = true; scene.add(ball);
    const halo = new T.Sprite(new T.SpriteMaterial({ map: canvasTex(64, 64, (x) => { const g = x.createRadialGradient(32, 32, 1, 32, 32, 32); g.addColorStop(0, "rgba(255,255,255,.9)"); g.addColorStop(1, "rgba(255,255,255,0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); }), depthWrite: false, transparent: true })); scene.add(halo);
    const ballPos = new T.Vector3(0, -5, 0); let ballOn = false, ballHolder = null;

    // ---------- 장면 상태 ----------
    let G = null, actors = { field: {}, bat: null, run: [null, null, null], ump: null }, pool = [], clock = 0, tasks = [], cuts = [], playing = null, paused = false, speed = 1, camMode = "pitch", camT = new T.Vector3(), camFov = 3.1, shake = 0, lastT = 0, halfKey = "";
    const look = (tid, home, batting) => { const c = E.T(tid).color; return home ? { jersey: "#f4f4f2", pants: "#f4f4f2", cap: c, sock: c, trim: c, ink: c, helmet: batting } : { jersey: c, pants: "#c5c8ce", cap: "#16181d", sock: "#16181d", trim: "#f4f4f2", ink: "#f4f4f2", helmet: batting }; };
    let forceLeft = null;      // 시험용 강제 값
    const isLeft = (id) => { if (forceLeft !== null) return forceLeft; const p = E.P(id); return !!(p && E.hand && E.hand(p).thr === "L"); };                 // 던지는 손 (엔진에 저장된 값)
    const batLeft = (id, pid) => { if (forceLeft !== null) return forceLeft; const b = E.P(id), p = E.P(pid); return !!(b && p && E.matchup && E.matchup(b, p).side === "L"); };   // 이번 타석에 서는 쪽 (양타는 투수 반대쪽)
    function getActor() { const a = pool.find((x) => x.free); if (a) { a.free = false; a.hidden = false; a.waggle = false; a.armUp = false; return a; } const n = new Actor(); pool.push(n); return n; }
    function release(a) { if (a) { a.free = true; a.hidden = true; a.g.visible = false;      /* 쓰지 않는 선수는 바로 숨김 (홈런 때 나온 동료가 다음 타석에 남아 보이던 문제) */ a.catchBall = false; a.holdBall = false; a.name = ""; } }

    // 경기 상태대로 선수 배치 (타석 시작 모습)
    let lastG = null, lastP = {}, pendingChange = null;
    function sync(g) {
        if (!ready) { onReady.push(() => sync(g)); return; }
        if (g !== lastG) { lastG = g; lastP = {}; pendingChange = null; setEnv(g); }
        { const fs0 = g.top ? 1 : 0, np = g.side[fs0].p; if (lastP[fs0] && lastP[fs0] !== np) pendingChange = np; lastP[fs0] = np; }
        G = g; tasks = []; cuts = []; playing = null; rep = null; replaying = false; H.rep.style.opacity = 0;
        for (const a of pool) release(a);
        actors = { field: {}, bat: null, run: [null, null, null], ump: null };
        const fs = g.top ? 1 : 0, fd = g.side[fs], bs = 1 - fs, ftid = fs === 1 ? g.h : g.a, btid = fs === 1 ? g.a : g.h;
        const fl = look(ftid, fs === 1, false), bl = look(btid, bs === 1, true);
        const who = (id, tid) => { const p = E.P(id); return { id, name: p ? p.name : "", num: (id * 7) % 98 + 1, team: E.T(tid).short }; };
        const put = (pos, id) => { const a = getActor(); a.setLook(pos === "C" ? Object.assign({}, fl, { mask: true, catcher: true }) : pos === "P" ? Object.assign({}, fl, { left: isLeft(id, 27) }) : (pos === "1B" || pos.endsWith("F")) ? Object.assign({}, fl, { left: isLeft(id, 24) }) : fl, who(id, ftid)); a.pid = id; a.fpos = pos; a.place(FPOS[pos][0], FPOS[pos][1]); a.faceTo(0, 0); a.anim = pos === "C" ? "catcher" : pos === "P" ? "stand" : pos.endsWith("F") ? "ofready" : "ready"; a.u = 0; actors.field[pos] = a; };
        for (const x of fd.lu) if (FPOS[x.pos]) put(x.pos, x.id);
        if (g.bases[0] && !g.bases[1] && actors.field["1B"]) { const a = actors.field["1B"]; a.place(D - 0.9, D + 0.7); a.faceTo(0, 18); }      // v0.35 1루에 주자가 있으면 1루수가 베이스에 붙음
        if (g.plan && g.plan.pos && g.plan.pos !== "mid" && ftid === E.S.my && !g.done) {      // v0.36 감독이 정한 수비 위치
            const bb = E.P(E.curBatter(g)), pp = E.P(fd.p), sd = bb && pp && E.matchup(bb, pp).side === "L" ? 1 : -1, mv = (k, x, y) => { const a = actors.field[k]; if (a) { a.place(x, y); a.faceTo(0, 0); } };
            if (g.plan.pos === "pull") { mv("2B", sd > 0 ? 13 : 2.5, 36); mv("SS", sd > 0 ? -2.5 : -13, 35); if (sd > 0) mv("3B", -11, 27); else { mv("3B", -18.5, 22.5); if (!g.bases[0]) mv("1B", 12, 27); } for (const k of ["LF", "CF", "RF"]) mv(k, FPOS[k][0] + sd * 8, FPOS[k][1]); }
            else for (const k of ["LF", "CF", "RF"]) mv(k, FPOS[k][0] * 1.13, FPOS[k][1] * 1.12);
        }
        if (g.dtac === "inf") for (const k of ["1B", "2B", "SS", "3B"]) { const a = actors.field[k]; if (a) { a.place(FPOS[k][0] * 0.86, FPOS[k][1] * (k === "2B" || k === "SS" ? 0.72 : 0.78)); a.faceTo(0, 0); } }      // 전진 수비
        put("P", fd.p); actors.field.P.face = 0; actors.field.P.faceTo(0, 0); if (CLIPS && CLIPS.pitch) { const pp = actors.field.P; pp.anim = "clip"; pp.clip = "pitch"; pp.ct = 0; pp.waggle = true; } actors.field.C.faceTo(0, 18);
        if (!g.done) { const b = getActor(); b.pid = E.curBatter(g); const lb = batLeft(b.pid, fd.p); b.setLook(Object.assign({}, bl, { atBat: true, left: lb }), who(b.pid, btid)); b.place(lb ? 0.95 : -0.95, 0.15); b.face = lb ? -Math.PI / 2 : Math.PI / 2; b.anim = "bat"; b.u = 0; if (CLIPS && CLIPS.swing) { b.anim = "clip"; b.clip = "swing"; b.ct = 0; b.waggle = true; } actors.bat = b; }
        g.bases.forEach((id, i) => { if (id) { const r = getActor(); r.setLook(bl, who(id, btid)); r.pid = id; const bp = BASES[i + 1], nx = BASES[(i + 2) % 4]; const dx = nx[0] - bp[0], dy = nx[1] - bp[1], l = Math.hypot(dx, dy); r.place(bp[0] + dx / l * 2.6, bp[1] + dy / l * 2.6); r.faceTo(0, 9); r.anim = "ofready"; actors.run[i] = r; } });
        const u = getActor(); u.setLook({ jersey: "#1a1d24", pants: "#3a3f4a", cap: "#111", sock: "#111", trim: "#1a1d24", gear: "#1a1d24", noGlove: true, mask: true, noSleeve: true, ump: true }); u.place(0, -2.9); u.faceTo(0, 18); u.anim = "ump"; actors.ump = u;
        ballOn = false; ballHolder = actors.field.P; camMode = "pitch"; drawScreen(g); bug(g); lower(g); if (dom.isConnected) cmt.intro(g);
        { const pn = g.pinchNew; if (pn && pn.id === E.curBatter(g) && !pn.shown && ((g.box[pn.id] || {}).pa || 0) === pn.pa) { pn.shown = true; const np = E.P(pn.id), op = E.P(pn.old); result(`대타 · ${op ? op.name + " → " : ""}${np ? np.name : ""}`, 2800); } }
        focusShadow(F(0, 9), 16);
    }
    // ---------- 자막 ----------
    function bug(g, st) {
        const s = st || { sc: g.sc, inn: g.inn, top: g.top, outs: g.outs, bases: g.bases };
        const tm = (tid, n) => `<div style="background:${E.T(tid).color};padding:.25em .7em;min-width:6.2em;display:flex;justify-content:space-between;gap:.8em"><span>${E.T(tid).short}</span><span>${n}</span></div>`;
        const b = (i) => `<div style="position:absolute;width:.62em;height:.62em;transform:rotate(45deg);background:${s.bases[i] ? "#f6e05e" : "#4a5568"};${["left:1.6em;top:.85em", "left:.94em;top:.2em", "left:.28em;top:.85em"][i]}"></div>`;
        H.bug.innerHTML = `<div>${tm(g.a, s.sc[0])}${tm(g.h, s.sc[1])}</div><div style="background:#0b0f15f0;padding:.25em .7em;display:flex;flex-direction:column;justify-content:center;align-items:center"><span>${s.inn}회${s.top ? "▲" : "▼"}</span><span style="letter-spacing:.2em;color:#fc8181">${"●".repeat(Math.min(2, s.outs))}<span style="color:#4a5568">${"●".repeat(2 - Math.min(2, s.outs))}</span></span></div><div style="background:#0b0f15f0;position:relative;width:2.5em">${b(0)}${b(1)}${b(2)}</div>`;
    }
    function lower(g) {
        if (g.done) { H.low.style.opacity = 0; return; }
        const b = E.P(E.curBatter(g)), p = E.P(E.curPitcher(g)), fs = g.top ? 1 : 0, ftid = fs ? g.h : g.a, btid = fs ? g.a : g.h, pc = g.pbox[p.id] ? g.pbox[p.id].pc : 0;
        const card = (tid, role, nm, st) => `<div style="background:#0b0f15ee;border-left:.35em solid ${E.T(tid).color};padding:.3em .9em;border-radius:.2em;box-shadow:0 .2em .8em #0008;white-space:nowrap"><span style="color:#9fb0c6;font-size:.8em">${role}</span> <b>${nm}</b> <span style="color:#cbd5e0;font-size:.85em">${st}</span></div>`;
        H.low.innerHTML = card(ftid, "투수", p.name, `ERA ${E.era(p)} · ${pc}구`) + card(btid, "타자", b.name, `타율 ${E.avg(b)} · ${b.st.hr}홈런`);
        H.low.style.opacity = 1;
    }
    let homeBat = false, replaying = false, curInfo = null;
    function react(txt) {
        if (replaying) return; const pos = homeBat ? 1 : 0.45, neg = homeBat ? 0.45 : 1;
        if (/홈런|끝내기/.test(txt)) { snd.swell(1.0 * pos + 0.15, 6); cheer = Math.max(cheer, pos); }
        else if (/안타|루타|득점|도루 성공|희생|볼넷|실책으로|폭투|세이프/.test(txt)) { snd.swell(0.5 * pos, 2.6); cheer = Math.max(cheer, 0.5 * pos); if (/세이프|도루 성공/.test(txt)) snd.say("세이프"); }
        else if (/삼진/.test(txt)) { snd.say("스트라이크 아웃"); snd.swell(0.32 * neg, 1.8); cheer = Math.max(cheer, 0.3 * neg); }
        else if (/아웃|병살|실패|견제사/.test(txt)) { snd.say("아웃"); snd.swell(0.26 * neg, 1.6); cheer = Math.max(cheer, 0.25 * neg); }
    }
    let cheer = 0;      // 관중 반응 세기 (0~1, 저절로 줄어듦)
    function result(txt, ms) { if (replaying) return; if (curInfo && txt === curInfo.txt) cmt.fire(); if (curInfo && txt === curInfo.txt && curInfo.bip) { const q = curInfo.bip; H.pit.innerHTML = `타구 <span style="color:#f6e05e">${q.v}km/h</span> · 각도 ${q.a}°${q.brl ? " · <span style='color:#fc8181'>배럴</span>" : ""}`; H.pit.style.opacity = 1; clearTimeout(pitchFly.t); pitchFly.t = setTimeout(() => (H.pit.style.opacity = 0), 2800); } react(txt); H.res.textContent = txt; H.res.style.opacity = 1; clearTimeout(result.t); result.t = setTimeout(() => (H.res.style.opacity = 0), ms || 2200); }

    // ---------- 시간표 (동작 · 공 · 카메라) ----------
    // 다시 보기(홈런): 타격 앞뒤를 느린 화면으로 한 번 더. 그 구간의 선수 · 공 상태를 저장해 두었다가 시계를 되돌려 같은 동작을 다시 돌림
    let rep = null;
    const SNAP = ["face", "anim", "clip", "ct", "u", "phase", "hidden", "catchBall", "holdBall", "jog", "waggle", "armUp", "akey"];
    const snap = () => ({ a: pool.filter((x) => !x.free).map((x) => { const o = { x, pos: x.pos.slice(), bat: x.bat.visible }; for (const k of SNAP) o[k] = x[k]; return o; }), ball: ballPos.clone(), ballOn, ballHolder });
    const unsnap = (s) => { for (const o of s.a) { o.x.pos = o.pos.slice(); o.x.bat.visible = o.bat; for (const k of SNAP) o.x[k] = o[k]; o.x.reblend = true; } ballPos.copy(s.ball); ballOn = s.ballOn; ballHolder = s.ballHolder; };
    function replayOf(hit, tStart) {       // hit 앞 0.4초 ~ 뒤 0.95초를 tStart 에 다시 보여 줌
        if (speed > 1.4) return; let A = null; const r0 = hit - 0.4 + tBase, r1 = hit + 0.95 + tBase;
        tasks.push({ t0: r0, t1: r0, once: true, ctl: true, done: false, fn: () => { if (!rep) A = snap(); } });
        tasks.push({ t0: tStart + tBase, t1: tStart + tBase, once: true, ctl: true, done: false, fn: () => { if (!A || rep) return; const B = snap(); rep = { to: r1, resume: clock, B, hit: hit + tBase }; replaying = true; unsnap(A); clock = r0; H.rep.style.opacity = 1; H.res.style.opacity = 0;
            for (const k of tasks) if (!k.ctl) k.done = k.t1 < r0; } });
    }
    function replayEnd() { const r = rep; rep = null; replaying = false; unsnap(r.B); clock = r.resume; H.rep.style.opacity = 0; for (const k of tasks) if (!k.ctl) k.done = k.t1 < clock; camera_update.key = ""; }
    let tBase = 0;      // 장면 앞에 다른 장면(투수 교체)을 끼워 넣을 때 뒤 장면의 시간을 통째로 미룸
    function at(t0, t1, fn) { tasks.push({ t0: t0 + tBase, t1: Math.max(t1, t0 + 1e-3) + tBase, fn, done: false }); return t1; }
    function once(t, fn) { tasks.push({ t0: t + tBase, t1: t + tBase, fn, done: false, once: true }); }
    const plan = new Map();                                            // 선수별 예정 위치
    const ppos = (a) => plan.get(a) || a.pos.slice();
    // 달리기: 경로(점 목록)를 따라 일정 속도로
    function run(a, pts, t0, spd, endAnim, jog) {
        const path = [ppos(a)].concat(pts), seg = []; let len = 0;
        for (let i = 1; i < path.length; i++) { const l = Math.hypot(path[i][0] - path[i - 1][0], path[i][1] - path[i - 1][1]); seg.push(l); len += l; }
        const t1 = t0 + len / spd; plan.set(a, path[path.length - 1].slice());
        let last = 0;
        at(t0, t1, (u) => {
            let d = u * len, i = 0; while (i < seg.length - 1 && d > seg[i]) { d -= seg[i]; i++; }
            const w = seg[i] ? d / seg[i] : 1, x = lerp(path[i][0], path[i + 1][0], w), y = lerp(path[i][1], path[i + 1][1], w);
            a.face = Math.atan2(path[i + 1][0] - path[i][0], -(path[i + 1][1] - path[i][1])); a.pos = [x, y];
            const walk = jog === "walk" && CLIPS && CLIPS.walk;
            a.anim = walk ? "walk" : "run"; a.jog = !!jog; a.phase += (u * len - last) * (walk ? Math.PI * 2 / CLIPS.walk.stride : jog ? 2.3 : 1.75); last = u * len;
            if (u >= 1 && endAnim) { a.anim = endAnim; a.u = 0; }
        });
        return t1;
    }
    function basePath(from, to) { const pts = []; for (let b = from + 1; b <= to; b++) pts.push(BASES[b % 4].slice()); return pts; }
    // 공 구간: 포물선(apex) 또는 땅볼(bounce)
    function fly(p0, p1, t0, t1, apex, bounce) {
        at(t0, t1, (u) => { ballOn = true; ballHolder = null; ballPos.lerpVectors(p0, p1, u);
            if (bounce) ballPos.y = lerp(p0.y, p1.y, u) + Math.abs(Math.sin(u * Math.PI * bounce)) * apex * (1 - u * 0.7);
            else ballPos.y = lerp(p0.y, p1.y, u) + apex * 4 * u * (1 - u); });
        return t1;
    }
    // 구종별 구속 차이(km/h)와 꺾임(옆 m: + = 오른손 투수 기준 글러브 쪽, 아래 m)
    const PITCH = { "직구": [0, 0, 0.05], "슬라이더": [-11, 0.24, -0.12], "커터": [-6, 0.11, -0.04], "싱커": [-5, -0.15, -0.15], "체인지업": [-14, -0.08, -0.24], "포크": [-12, 0, -0.36], "커브": [-22, 0.12, -0.48] };
    let curPitch = { name: "직구", kmh: 142, bx: 0, bz: 0.05, pt: 0.44 };
    function choosePitch(pid, sel) {      // sel: 감독이 고른 구종 { name, kmh } (없으면 포수가 고름)
        const p = E.P(pid), h = p && E.hand ? E.hand(p) : null, list = h && h.pit ? h.pit : ["직구"], name = sel ? sel.name : Math.random() < 0.52 ? "직구" : list[1 + Math.floor(Math.random() * (list.length - 1))] || "직구";
        const d = PITCH[name] || PITCH["직구"], kmh = sel && sel.kmh ? sel.kmh : Math.round(((h && h.velo) || 142) + d[0] + (Math.random() - 0.5) * 4), sg = h && h.thr === "L" ? -1 : 1;
        curPitch = { name, kmh, bx: d[1] * sg, bz: d[2], pt: clamp(18.0 / (kmh / 3.6) * 1.06, 0.38, 0.58) };
    }
    function pitchFly(p0, p1, t0, t1) {       // 투구: 목표 지점은 그대로, 가는 길이 구종에 따라 휘어짐 (늦게 꺾이도록 2/3 지점에서 가장 벗어남)
        once(t0, () => { if (replaying) return; H.pit.innerHTML = `${curPitch.name} <span style="color:#f6e05e">${curPitch.kmh}km/h</span>`; H.pit.style.opacity = 1; clearTimeout(pitchFly.t); pitchFly.t = setTimeout(() => (H.pit.style.opacity = 0), 2600); });
        at(t0, t1, (u) => { ballOn = true; ballHolder = null; ballPos.lerpVectors(p0, p1, u); const s = 6.75 * u * u * (1 - u); ballPos.x -= curPitch.bx * s; ballPos.y += -curPitch.bz * s + 0.12 * 4 * u * (1 - u); });
        return t1;
    }
    function hold(a, t) { once(t, () => { ballHolder = a; ballOn = false; if (!replaying) snd.glove(); }); }
    function throwBall(a, to, t0, toActor, slow) {        // 던지는 동작 + 공
        const dur = 0.42; at(t0, t0 + dur, (u) => { a.anim = "throw"; a.u = u; a.faceTo(to[0], to[1]); });
        const p = ppos(a), dist = Math.hypot(to[0] - p[0], to[1] - p[1]), tt = dist / 36 + 0.05 + (slow || 0), tr = t0 + dur * 0.6;
        once(tr, () => { ballHolder = null; });
        const p0 = F(p[0], p[1], 1.8), p1 = F(to[0], to[1], 1.3);
        fly(p0, p1, tr, tr + tt, dist * 0.035 + (slow || 0) * 2.2);
        if (toActor) { once(tr, () => { toActor.catchBall = true; toActor.anim = "recv"; toActor.faceTo(p[0], p[1]); }); once(tr + tt - 0.03, () => { toActor.anim = "recv"; toActor.faceTo(p[0], p[1]); }); hold(toActor, tr + tt); once(tr + tt + 0.3, () => { toActor.catchBall = false; toActor.anim = "stand"; }); }
        once(t0 + dur + 0.1, () => { a.anim = "stand"; });
        return tr + tt;
    }
    // v0.35 타자: 공을 기다릴 때는 늘 방망이를 든 준비 자세 (전에는 헛스윙 · 파울 뒤 방망이 없이 서 있었음)
    function batReady(b) { if (!b || (b.anim === "clip" && b.clip === "swing" && b.waggle)) return; if (CLIPS && CLIPS.swing) { b.anim = "clip"; b.clip = "swing"; b.ct = 0; b.waggle = true; } else { b.anim = "bat"; b.u = 0; } b.reblend = true; }
    function batTake(b, rel, hit) {      // 치지 않을 때: 스윙을 시작하려다 멈추고 공을 끝까지 봄
        const SW = CLIPS && CLIPS.swing; if (!b || !SW) return; const top = Math.max(0.3, SW.key * 0.5);
        at(rel, hit + 0.45, (u) => { b.waggle = false; b.anim = "clip"; b.clip = "swing"; const k = u < 0.45 ? smooth(u / 0.45) : 1 - smooth((u - 0.45) / 0.55); b.ct = 0.15 + (top - 0.15) * k; });
        once(hit + 0.46, () => { if (b.anim === "clip") { b.waggle = true; b.reblend = true; } });
    }
    // 수비수가 공을 받을 자리(베이스)로 감. 도착 시각을 돌려줌
    function goCover(a, pt, t, spd) { const tA = run(a, [pt], t, spd || 6.4, "recv"); once(tA, () => { a.anim = "recv"; a.faceTo(0, 0); }); return tA; }
    // 받을 사람이 도착한 뒤에 공이 닿도록 던짐. after = 이보다 일찍 닿지 않게 (주자가 먼저 사는 장면)
    function throwTo(a, cv, t0, tCover, after) {
        const p = ppos(a), q = ppos(cv), dist = Math.hypot(q[0] - p[0], q[1] - p[1]), fl = dist / 36 + 0.05, want = Math.max(tCover === undefined ? 0 : tCover + 0.04, after || 0), slow = clamp(want - (t0 + 0.252 + fl), 0, dist / 23 - dist / 36);
        return throwBall(a, q, Math.max(t0, want - fl - slow - 0.252), cv, slow);
    }
    function cut(t, mode, opt) { cuts.push(Object.assign({ t: t + tBase, mode }, opt || {})); if (mode !== "pitch") once(t, () => (H.low.style.opacity = 0)); }

    // 한 타석(또는 도루)을 장면으로 만든다. info: { ev, txt, before:{bases,outs,sc,inn,top}, after:{bases,outs,sc}, scored:[id], runs }
    // v0.26 경기 전체 보기: 타석 결과 앞의 공 하나하나(볼 · 스트라이크 · 헛스윙 · 파울)를 짧은 장면으로 보여 줌
    function pitchOnly(kind, label, spd, last, sel) {
        return new Promise((res) => {
            if (!ready || !G) return res();
            speed = [1, 1.35, 1.8, 2.5][(spd || 1) - 1] || 1; clock = 0; rep = null; replaying = false; tasks = []; cuts = []; plan.clear(); snd.init(); tBase = 0;
            const f = actors.field, bat = actors.bat, P = f.P, C = f.C; if (!P || !C || !bat) return res();
            cut(0, "pitch"); choosePitch(P.pid, sel); batReady(bat); ballHolder = P; ballOn = false;
            const PC = CLIPS && CLIPS.pitch, SW = CLIPS && CLIPS.swing, pd = PC ? PC.dur : 1.5, relF = PC ? PC.key / PC.dur : 0.62, relPos = F(-0.3, 17.2, 1.9);
            for (const k in f) if (k !== "P" && k !== "C") f[k].anim = k.endsWith("F") ? "ofready" : "ready";
            const t0 = 0.35; at(t0, t0 + pd, (u) => { if (PC) { if (P.waggle) { P.waggle = false; P.reblend = true; } P.anim = "clip"; P.clip = "pitch"; P.ct = u * PC.dur; } else { P.anim = "pitch"; P.u = u; } });
            const rel = t0 + pd * relF, pt = curPitch.pt, hit = rel + pt;
            once(rel, () => { ballHolder = null; if (PC) relPos.copy(P.handPos("R")); });
            const sayP = () => { const m = /(\d)볼 (\d)스트라이크/.exec(label); if (m && !replaying) cmt.pitch(kind, +m[1], +m[2], Math.abs(plate.x) > 0.3 ? (Math.sign(plate.x) === Math.sign(bat.pos[0]) ? "몸쪽" : "바깥쪽") : "", last); };
            const isBall = kind === "B", swing = kind === "W" || kind === "F";
            const plate = F(isBall ? (Math.random() < 0.5 ? -1 : 1) * (0.45 + Math.random() * 0.2) : (Math.random() - 0.5) * 0.3, 0.25, isBall ? 0.4 + Math.random() * 0.7 : 0.65 + Math.random() * 0.4);
            if (swing && SW) { const s0 = Math.max(0.02, hit - SW.key); at(s0, Math.min(s0 + SW.dur, hit + 0.35), (u) => { if (bat.waggle) { bat.waggle = false; bat.reblend = true; } bat.anim = "clip"; bat.clip = "swing"; bat.ct = u * Math.min(SW.dur, hit + 0.35 - s0); }); once(hit + 0.85, () => batReady(bat)); }
            else if (!swing) batTake(bat, rel, hit);
            if (kind === "F") {      // 파울: 방망이에 스치고 뒤쪽 그물이나 옆으로 튐
                pitchFly(relPos, plate, rel, hit); once(hit, () => { if (!replaying) snd.bat(false); });
                const sd = Math.random() < 0.5 ? -1 : 1, back = Math.random() < 0.55, p1 = back ? F(sd * (2 + Math.random() * 6), -16, 3 + Math.random() * 3) : (() => { const x = 22 + Math.random() * 14; return F(sd * x, x * (0.35 + Math.random() * 0.4), 0.3); })();
                fly(F(plate.x, 0.4, plate.z), p1, hit, hit + (back ? 0.9 : 1.6), back ? 6 : 9, back ? 0 : 1);
                if (!back) cut(hit + 0.15, "wide", { fov: 16, tgt: [p1.x * 0.6, -p1.z * 0.6] });
                once(hit + 0.3, () => { result(label, 1500); sayP(); });
            } else {
                pitchFly(relPos, plate.clone().setZ(1.2), rel, hit + 0.05); once(rel + 0.1, () => (C.catchBall = true)); hold(C, hit + 0.05);
                once(hit + 0.25, () => { result(label, 1500); sayP(); });
                const tb = throwBall(C, FPOS.P, hit + 0.8, null, 0.35); once(tb, () => { ballHolder = P; ballOn = false; C.catchBall = false; C.anim = "catcher"; });      // 포수가 투수에게 공을 돌려줌
            }
            playing = { end: hit + (kind === "F" ? 2.4 : 2.1), res, keep: true };
        });
    }
    function play(info, spd) {
        return new Promise((res) => {
            if (!ready || !G) return res();
            speed = [1, 1.35, 1.8, 2.5][(spd || 1) - 1] || 1; clock = 0; rep = null; replaying = false; tasks = []; cuts = []; plan.clear(); snd.init(); homeBat = !info.before.top;
            const f = actors.field, bat = actors.bat, P = f.P, C = f.C, ev = info.ev, B0 = info.before.bases, B1 = info.after.bases;
            const sideChanged = info.after.inn !== info.before.inn || info.after.top !== info.before.top || info.done;
            tBase = 0;
            if (pendingChange && pendingChange === P.pid) {       // 투수 교체: 새 투수가 덕아웃 쪽에서 마운드로 뛰어옴
                const sd = info.before.top ? 1 : -1; P.pos = [sd * 21, 1.5]; P.waggle = false; const tW = run(P, [FPOS.P.slice()], 0.2, 6.8, "stand", true);
                cut(0, "wide", { fov: 12, on: P }); once(0.3, () => { result("투수 교체 · " + ((E.P(P.pid) || {}).name || ""), 2800); const np = E.P(P.pid); if (np) { const pv = { 투수: np.name, 투타: np.thr === "L" ? "좌완" : "우완", 수비팀: (E.T(np.team) || {}).short }, gt = cmt.line("C_PITCH_CHANGE", pv); cmt.note("C", gt ? (gt.indexOf(np.name) < 0 ? `${gt} 마운드에는 ${np.name}.` : gt) : `투수가 바뀝니다. 마운드에는 ${np.name}.`); cmt.note("A", `${np.thr === "L" ? "좌완" : "우완"} ${np.name}, ${(np.pit || ["직구"]).slice(0, 3).join(", ")}를 던지는 투수입니다.`); } });
                once(tW, () => { P.faceTo(0, 0); P.anim = "clip"; P.clip = "pitch"; P.ct = 0; P.waggle = true; P.reblend = true; });
                tBase = tW + 0.9;
            }
            pendingChange = null;
            cut(0, "pitch"); choosePitch(P.pid, info.pitch); batReady(bat); ballHolder = P; ballOn = false;
            // 해설이 화면과 같은 말을 하도록, 장면에 쓸 값(잡는 수비수 · 타구 방향 · 헛스윙 여부)을 먼저 정함
            const X = info.x || {};
            { const r = Math.random, pre = info.pre = { r: r() };
                if (X.fine) { pre.fld = X.fine.pos; pre.deep = ev === "FO"; }
                else if (X.infh) pre.fld = r() < 0.55 ? "SS" : "3B";
                else if (ev === "GO" || ev === "E") pre.fld = (/병살/.test(info.txt) ? ["SS", "2B", "3B", "SS", "2B", "1B", "P"] : ["SS", "2B", "3B", "1B", "SS", "2B", "3B", "1B", "P"])[Math.floor(r() * (/병살/.test(info.txt) ? 7 : 9))];
                else if (ev === "BUNT") pre.fld = ["P", "3B", "1B", "C"][Math.floor(r() * (/선행/.test(info.txt) ? 2 : 4))];
                else if (ev === "FO") { pre.deep = /희생/.test(info.txt) || r() < 0.72; pre.fld = pre.deep ? ["LF", "CF", "RF"][Math.floor(r() * 3)] : ["1B", "2B", "SS", "3B"][Math.floor(r() * 4)]; }
                else if (ev === "HR") { pre.deg = (r() - 0.5) * 70; }
                else if (ev === "1B" || ev === "2B" || ev === "3B") { const gaps = ev === "1B" ? [-30, -12, 0, 12, 30] : [-40, -22, 22, 40, -43, 43]; pre.deg = gaps[Math.floor(pre.r * gaps.length)]; }
                else if (ev === "K") pre.swing = info.kSwing !== undefined ? info.kSwing : r() < 0.6;
                if (pre.deg !== undefined) pre.side = pre.deg <= -20 ? ["LF"] : pre.deg < -8 ? ["LF", "CF"] : pre.deg <= 8 ? ["CF"] : pre.deg < 20 ? ["CF", "RF"] : ["RF"]; }
            curInfo = info; cmt.warm(); if (dom.isConnected) { info.batId = bat ? bat.pid : 0; cmt.ready(info, G, ev === "SB" || ev === "PO" ? null : curPitch); }
            const PC = CLIPS && CLIPS.pitch, SW = CLIPS && CLIPS.swing, BU = CLIPS && CLIPS.bunt, pd = PC ? PC.dur : 1.5, relF = PC ? PC.key / PC.dur : 0.62, relPos = F(-0.3, 17.2, 1.9);
            const pitchAnim = (ts) => at(ts, ts + pd, (u) => { if (PC) { if (P.waggle) { P.waggle = false; P.reblend = true; } P.anim = "clip"; P.clip = "pitch"; P.ct = u * PC.dur; } else { P.anim = "pitch"; P.u = u; } });
            for (const k in f) if (k !== "P" && k !== "C") f[k].anim = k.endsWith("F") ? "ofready" : "ready";
            // 주자 목적지: 다음 상태의 루 · 득점 · 그 자리
            const dest = (id, from) => { const i = B1.indexOf(id); if (i >= 0) return i + 1; if (info.scored.includes(id)) return 4; return sideChanged ? from : -1; };   // -1 = 아웃
            // --- 도루 ---
            if (ev === "SB") {
                const fr = X.steal || 0, to = fr + 2, r = actors.run[fr], ok = /성공/.test(info.txt), tp = 0.9;
                pitchAnim(0.1);
                const rel = 0.1 + pd * relF; once(rel, () => { ballHolder = null; if (PC) relPos.copy(P.handPos("R")); });
                pitchFly(relPos, F(0.3, -1.1, 0.9), rel, rel + 0.46); hold(C, rel + 0.46); batTake(bat, rel, rel + 0.46);
                const cov = fr ? f["3B"] || f.SS : (bat && bat.left ? f.SS : f["2B"]) || f.SS || f["2B"], natT = rel - 0.5 + 24.83 / 8.2; let tA = rel + 2.1;
                if (cov) { const tc = goCover(cov, fr ? [-D + 0.6, D - 0.3] : [-0.7, 2 * D - 0.7], rel - 0.35, 6.8); tA = throwTo(C, cov, rel + 0.72, tc, ok ? natT - 0.12 : natT - 0.5); }
                // 성공이면 주자가 태그보다 먼저, 실패면 태그가 먼저 (전에는 공이 먼저 와도 세이프인 장면이 있었음)
                if (fr && actors.run[0]) run(actors.run[0], [BASES[2]], rel - 0.3, 7.8, "stand");
                if (r) { const tR = ok ? Math.min(natT, tA + 0.12) : Math.max(natT, tA + 0.42); run(r, [BASES[to]], rel - 0.5, 24.83 / (tR - rel + 0.5), "slide"); at(tR - 0.42, tR, () => { r.anim = "slide"; }); once(tR - 0.42, () => snd.slide()); if (ok) once(tR + 0.7, () => { r.anim = "stand"; }); }
                cut(rel + 0.5, "wide", { fov: 11, tgt: fr ? [-D + 3, D + 2] : [0, 34] });
                if (cov) { once(tA + 0.31, () => { cov.anim = "tag"; }); once(tA + 1.0, () => { cov.anim = "stand"; }); }
                once(tA + 0.35, () => { result(info.txt); }); once(tA + 1.1, () => { if (!ok && r) r.anim = "stand"; });
                return finish(Math.max(tA, tp) + 1.8, res);
            }
            if (ev === "WP") {       // 폭투: 공이 포수 옆으로 빠지고 주자가 한 베이스씩
                pitchAnim(0.1); const rel = 0.1 + pd * relF, pt = curPitch.pt; once(rel, () => { ballHolder = null; if (PC) relPos.copy(P.handPos("R")); });
                const side = Math.random() < 0.5 ? 1 : -1, d0 = F(1.5 * side, -0.4, 0.08), d1 = F(3.6 * side, -9.5, 0.08);
                pitchFly(relPos, d0, rel, rel + pt); fly(d0, d1, rel + pt, rel + pt + 1.0, 0.35, 2);
                batTake(bat, rel, rel + pt); run(C, [[3.2 * side, -8.6]], rel + pt + 0.15, 5.6, "scoop"); hold(C, rel + pt + 1.75);
                B0.forEach((id, i) => { const r = actors.run[i]; if (r) { const d = dest(id, i + 1); if (d > i + 1) run(r, basePath(i + 1, d), rel + pt + 0.1, 7.6, "stand"); } });
                cut(rel + pt + 0.15, "wide", { fov: 17, tgt: [0, 8] }); once(rel + pt + 0.5, () => result(info.txt, 2600));
                return finish(rel + pt + 3.4, res);
            }
            if (ev === "PO") {       // 견제사: 투수가 1루로 던지고 주자가 돌아오다 태그 아웃
                const r = actors.run[0], b1 = f["1B"];
                if (b1) run(b1, [[D - 0.7, D + 0.5]], 0.05, 6.5, "recv");
                once(0.2, () => { P.waggle = false; P.reblend = true; }); const tA = throwBall(P, [D - 0.6, D + 0.4], 0.45, b1);
                if (r) { const tR = tA + 0.45; run(r, [BASES[1]], tA - 0.35, 2.6 / 0.8, "slide"); at(tR - 0.4, tR + 0.9, () => { r.anim = "slide"; }); once(tR - 0.4, () => snd.slide()); }
                if (b1) { once(tA + 0.31, () => { b1.anim = "tag"; }); }
                cut(0.25, "wide", { fov: 9, tgt: [D, D] }); once(tA + 0.35, () => result(info.txt, 2400));
                return finish(tA + 2.2, res);
            }
            // --- 투구 ---
            const t0 = 0.5; pitchAnim(t0);
            const rel = t0 + pd * relF, pt = curPitch.pt, hit = rel + pt, bx = (Math.random() - 0.5) * 0.3, bh = 0.65 + Math.random() * 0.4;
            const isBall = ev === "BB" || ev === "HBP", plate = F(isBall ? 0.55 : bx, 0.25, isBall ? 0.45 : bh);
            once(rel, () => { ballHolder = null; if (PC) relPos.copy(P.handPos("R")); });
            const inPlay = ["1B", "2B", "3B", "HR", "GO", "FO", "BUNT", "E"].includes(ev);
            const swing = inPlay || ((ev === "K" || ev === "KD") && (info.pre.swing || X.hnr || ev === "KD"));
            const clipTo = (c, name, end) => { const s = Math.max(0.02, hit - c.key), e = Math.min(s + c.dur, end); at(s, e, (u) => { if (bat.anim === "run") return; if (bat.waggle) { bat.waggle = false; bat.reblend = true; } bat.anim = "clip"; bat.clip = name; bat.ct = u * (e - s); }); };
            if (ev === "BUNT") { if (BU) clipTo(BU, "bunt", hit + 0.25); else at(rel - 0.5, rel, (u) => { bat.anim = "bunt"; }); }
            else if (swing) { if (SW) clipTo(SW, "swing", inPlay ? hit + 0.3 : 99); else at(hit - 0.26, hit + 0.3, (u) => { bat.anim = "bat"; bat.u = kf(u, [[0, 0.05], [0.46, 0.5], [1, 1]]); }); }
            else if (SW) batTake(bat, rel, hit); else at(rel - 0.4, rel, (u) => { bat.anim = "bat"; bat.u = 0.3 * u; });
            if (ev === "KD") {      // v0.36 낫아웃: 공이 포수 앞으로 튀고, 타자는 1루로 뜀
                const sd = Math.random() < 0.5 ? -1 : 1, q = [sd * 2.6, 0.9]; pitchFly(relPos, F(0.2 * sd, -0.7, 0.12), rel, hit + 0.04); fly(F(0.2 * sd, -0.7, 0.12), F(q[0], q[1], 0.06), hit + 0.04, hit + 0.75, 0.5, 2);
                once(hit + 0.3, () => result("삼진! 그런데 공이 빠졌습니다", 1500)); cut(hit + 0.35, "wide", { fov: 11, tgt: [7, 7] });
                const tC = Math.max(run(C, [q], hit + 0.45, 4.6, "scoop"), hit + 0.8); hold(C, tC + 0.05); once(hit + 0.4, () => { bat.anim = "stand"; bat.bat.visible = false; });
                const nat = hit + 0.75 + 27.6 / 7.4, a1 = f["1B"], t1 = a1 ? goCover(a1, [D - 0.45, D + 0.35], hit + 0.3) : 0; let t = tC + 0.6; if (a1) t = throwTo(C, a1, tC + 0.4, t1, X.safe ? nat + 0.16 : 0);
                const tB = X.safe ? nat : Math.max(nat, t + 0.18); run(bat, [[1.2, 1.6], [D + 0.3, D - 0.2]], hit + 0.75, 27.2 / (tB - hit - 0.75), "stand"); run(bat, [[D + 4.2, D + 3.6]], tB, 5.5, "stand");
                B0.forEach((id, i) => { const r = actors.run[i]; if (r) { const d = dest(id, i + 1); if (d > i + 1) run(r, basePath(i + 1, d), hit + 0.5, 7.2, "stand"); } });
                once(Math.max(t, X.safe ? tB : 0) + 0.12, () => result(info.txt)); return finish(Math.max(t, tB) + 1.7, res);
            }
            if (!inPlay) {      // 삼진 · 볼넷
                if (ev === "HBP") { const hp = F(bat.pos[0] * 0.86, bat.pos[1] + 0.05, 1.05); pitchFly(relPos, hp, rel, hit); fly(hp, F(bat.pos[0] * 0.55, 1.6, 0.06), hit, hit + 0.6, 0.35, 2); once(hit, () => { shake = 0.4; if (!replaying) snd.glove(); bat.waggle = false; bat.anim = "stand"; bat.reblend = true; }); }
                else { pitchFly(relPos, plate.clone().setZ(1.3), rel, hit + 0.05); once(rel + 0.1, () => (C.catchBall = true)); hold(C, hit + 0.05); }
                if (X.hnr && ev === "K" && actors.run[0]) {      // 치고 달리기 헛스윙: 뛰던 주자를 2루에서 승부
                    const r = actors.run[0], ok = !!X.adv, cov = f["2B"] || f.SS, nat = rel - 0.2 + 24.83 / 8.0; let tA = nat; once(hit + 0.25, () => result("삼진", 900)); once(hit + 0.4, () => { bat.anim = "stand"; });
                    if (cov) { const tc = goCover(cov, [-0.7, 2 * D - 0.7], rel - 0.1, 6.8); tA = throwTo(C, cov, hit + 0.32, tc, ok ? nat - 0.12 : nat - 0.5); once(tA + 0.31, () => { cov.anim = "tag"; }); }
                    const tR = ok ? Math.min(nat, tA + 0.12) : Math.max(nat, tA + 0.42); run(r, [BASES[2]], rel - 0.2, 24.83 / (tR - rel + 0.2), "slide"); at(tR - 0.42, tR, () => { r.anim = "slide"; }); once(tR - 0.42, () => snd.slide()); once(tR + 0.8, () => { r.anim = "stand"; }); if (cov) once(tA + 1.1, () => { cov.anim = "stand"; });
                    cut(hit + 0.3, "wide", { fov: 11, tgt: [0, 34] }); once(tA + 0.38, () => result(info.txt)); return finish(Math.max(tA, tR) + 1.7, res);
                }
                once(hit + 0.25, () => result(info.txt));
                if (ev === "BB" || ev === "HBP") {
                    once(hit + 0.6, () => { bat.anim = "stand"; }); run(bat, [[1.5, 2.2], BASES[1]], hit + 0.9, 5.2, "stand", true);
                    B0.forEach((id, i) => { const r = actors.run[i]; if (r) { const d = dest(id, i + 1); if (d > i + 1) run(r, basePath(i + 1, d), hit + 1.0, 5.0, "stand", true); } });
                    cut(hit + 1.2, "wide", { fov: 20, tgt: [6, 10] });
                    return finish(hit + 6.2, res);
                }
                once(hit + 0.7, () => { bat.anim = "stand"; });
                run(bat, [[(homeBat ? 1 : -1) * 10, -2.5]], hit + 1.1, 1.7, "stand", "walk"); cut(hit + 1.5, "wide", { fov: 13, on: bat });
                return finish(hit + 4.0, res);
            }
            // --- 타구 ---
            pitchFly(relPos, plate, rel, hit);
            once(hit, () => { shake = ev === "HR" ? 1 : 0.5; if (replaying) return; if (ev === "BUNT") snd.bunt(); else snd.bat(ev === "HR"); });
            const c0 = F(plate.x, 0.4, bh);
            const dirPt = (deg, r) => [r * Math.sin(deg * DEG), r * Math.cos(deg * DEG)];
            let tEnd = hit + 2, outAt = null;
            const fielders = ["1B", "2B", "SS", "3B", "LF", "CF", "RF"].filter((k) => f[k]);
            const nearest = (pt, list) => list.slice().sort((a, b) => Math.hypot(FPOS[a][0] - pt[0], FPOS[a][1] - pt[1]) - Math.hypot(FPOS[b][0] - pt[0], FPOS[b][1] - pt[1]))[0];
            // v0.35 주자: 살아남는 주자는 간 곳까지, 아웃되는 주자는 노리던 베이스까지, 2사면 맞는 순간 모두 뜀. 도착 시각을 돌려줌
            const TG = X.tag && B0.indexOf(X.tag.id) >= 0 ? X.tag : null, early = (i) => (X.hnr && i === 0 ? rel - 0.15 : hit + 0.25);      // TG: 이 장면에서 태그아웃되는 주자
            const goal = (id, i) => { const d = dest(id, i + 1); if (d === -1) return i + 2; if (d > i + 1) return d; if (info.scored.includes(id)) return 4; return sideChanged && B1.indexOf(id) < 0 && ev !== "FO" ? i + 2 : i + 1; };
            const runTo = (i, d, spdR, late) => { const r = actors.run[i], pts = basePath(i + 1, d); let len = 0, p = ppos(r); for (const q of pts) { len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; } const s0 = early(i), nat = s0 + len / (spdR || 7.6), tR = Math.max(nat, late || 0); run(r, pts, s0, len / (tR - s0), "stand"); return tR; };
            const tagHome = (tt, i) => { const r = actors.run[i], tR = runTo(i, 4, 8.1, tt + 0.42); at(tR - 0.4, tR + 0.9, () => { r.anim = "slide"; }); once(tR - 0.4, () => snd.slide()); once(tt + 0.31, () => { C.anim = "tag"; C.faceTo(-3, 3); }); once(tt + 1.3, () => { C.anim = "stand"; }); once(tR + 0.08, () => result(info.txt, 3000)); tEnd = Math.max(tEnd, tR + 1.8); return tR; };
            const runners = (skip) => { const arr = [0, 0, 0]; B0.forEach((id, i) => { if (!actors.run[i] || i === skip || (TG && TG.from === i && TG.to === 4)) return; const d = goal(id, i); if (d > i + 1) { arr[i] = runTo(i, d, d - i > 2 ? 8.3 : 7.8); if (!sideChanged || info.scored.includes(id)) tEnd = Math.max(tEnd, arr[i] + 0.5); } }); return arr; };
            // 타자 주자: n 루까지. late = 아웃이면 공보다 늦게 닿도록 하는 시각
            const batRun = (n, late, safe) => { once(hit + 0.28, () => (bat.bat.visible = false)); const pts = [[1.2, 1.6], [D + 0.3, D - 0.2]].concat(basePath(1, n)); let len = 0, p = ppos(bat); for (const q of pts) { len += Math.hypot(q[0] - p[0], q[1] - p[1]); p = q; }
                const tR = Math.max(hit + 0.32 + len / 7.4, late || 0), v = len / (tR - hit - 0.32); run(bat, pts, hit + 0.32, v, "stand"); if (n === 1) { const t2 = run(bat, [[D + 4.2, D + 3.6]], tR, v * 0.8, "stand"); if (safe) run(bat, [[D + 0.2, D - 0.2]], t2 + 0.15, 2.6, "stand", "walk"); } return tR; };
            const BAG = [null, [D - 0.45, D + 0.35], [0, 2 * D - 0.55], [-D + 0.5, D - 0.1]];
            const coverBag = (who, base, t, v) => (f[who] ? { a: f[who], t: goCover(f[who], BAG[base], t, v) } : null);
            const relay = (from, c, t, after) => (c ? throwTo(from, c.a, t, c.t, after) : t);
            if (ev === "GO" || ev === "BUNT" || ev === "E" || X.infh) {
                const dp = /병살/.test(info.txt), bunt = ev === "BUNT";
                const who = f[info.pre.fld] ? info.pre.fld : "SS", fa = f[who], base = ppos(fa), out1 = !X.infh && !bunt && ev !== "E" || bunt && !/선행/.test(info.txt);
                const tgt = bunt ? ({ P: [1.5, 7.5], C: [0.9, 3.2], "3B": [-5.5, 8], "1B": [5.8, 8.2] })[who] : who === "P" ? [(Math.random() - 0.5) * 4, 14.5] : who === "1B" ? [(ev === "E" ? 12 : 15) + Math.random() * 3.5, 19 + Math.random() * 3.5] : X.fine ? [base[0] + (Math.random() < 0.5 ? -1 : 1) * 5.2, base[1] - 1.5] : [base[0] + (Math.random() - 0.5) * 7, base[1] - (X.infh ? 6 : 3) - Math.random() * 3];
                const dist = Math.hypot(tgt[0], tgt[1]), lag = who === "P" ? 0.3 : who === "C" ? 0.25 : 0.1, tF = run(fa, [tgt], hit + lag, who === "P" || who === "C" ? 5.6 : 6.6, "scoop"), tb = Math.max(dist / (bunt ? 9 : 30) + 0.1, tF - hit);      // 공이 야수에게 끌려오듯 튀던 것 고침
                fly(c0, F(tgt[0], tgt[1], 0.12), hit, hit + tb, bunt ? 0.25 : 0.7, bunt ? 3 : 2.5); once(hit + tb, () => fa.faceTo(0, 0));
                cut(hit + 0.12, "wide", { fov: bunt ? 9 : 10 }); hold(fa, hit + tb + 0.05);
                let t = hit + tb + 0.3; if (X.fine) { at(hit + tb - 0.22, hit + tb + 0.45, () => { fa.anim = "dive"; }); once(hit + tb + 0.46, () => { fa.anim = "scoop"; }); t += 0.5; }      // 다이빙한 뒤 일어나 던짐
                // 1루는 반드시 누군가 밟고 받음: 1루수, 1루수가 잡았으면 투수가 들어오거나(3-1) 직접 밟음. 번트를 1루수가 잡으면 2루수가 들어옴
                const solo = who === "1B" && !bunt && !dp && ev !== "E" && Math.random() < 0.5;
                const c1 = solo ? null : who === "1B" ? (bunt ? coverBag("2B", 1, hit - 0.1, 7.2) : coverBag("P", 1, hit + 0.35, 7.0)) : coverBag("1B", 1, hit + 0.15);
                const c2 = dp ? coverBag(who === "SS" || who === "3B" || (who === "P" && Math.random() < 0.5) ? "2B" : "SS", 2, hit + 0.1, 6.8) : null;
                if (X.infh) {      // v0.36 내야안타: 송구보다 타자가 조금 빠름
                    runners(); const tB = batRun(1, 0, true); t = relay(fa, c1, t, tB + 0.14); once(t + 0.12, () => result(info.txt)); tEnd = Math.max(tEnd, t + 1.5);
                } else if (ev === "E") {       // 실책: 공을 흘리고 다시 주워 던지지만 늦음
                    const bp = [tgt[0] + 1.3, tgt[1] - 0.9]; once(hit + tb + 0.22, () => { ballHolder = null; });
                    fly(F(tgt[0], tgt[1], 0.45), F(bp[0], bp[1], 0.08), hit + tb + 0.22, hit + tb + 0.8, 0.45, 2); run(fa, [bp], hit + tb + 0.42, 4.6, "scoop"); hold(fa, hit + tb + 1.05); t += 1.15;
                    runners(); const tB = batRun(1, 0, true); if (c1 && !sideChanged) relay(fa, c1, t, tB + 0.18); once(hit + tb + 0.5, () => result(info.txt)); tEnd = Math.max(tEnd, tB + 0.9);
                } else if (out1) {
                    if (dp && c2) { t = relay(fa, c2, t); const t2 = t; once(t2, () => result("2루 포스 아웃", 900)); if (actors.run[0]) runTo(0, 2, 7.6, t2 + 0.25); t = relay(c2.a, c1, t2 + 0.22); runners(0); }
                    else { runners(); if (solo) { t = run(fa, [BAG[1]], hit + tb + 0.2, 5.8, "stand"); once(t, () => fa.faceTo(0, 0)); } else t = relay(fa, c1, t); }
                    const tB = batRun(1, t + 0.16); once(t + 0.1, () => result(info.txt)); tEnd = Math.max(tEnd, t + 1.5, Math.min(tB + 0.6, t + 2.2));
                } else {      // 번트 실패: 앞선 주자가 다음 베이스에서 아웃
                    const li = [2, 1, 0].find((i) => actors.run[i] && dest(B0[i], i + 1) === -1), L = li === undefined ? 0 : li, cv = L === 0 ? coverBag("SS", 2, hit + 0.05, 6.8) : coverBag(who === "3B" ? "SS" : "3B", 3, hit - 0.1, 6.9);
                    t = relay(fa, cv, t); if (actors.run[L]) runTo(L, L + 2, 7.6, t + 0.22); runners(L); const tB = batRun(1, 0, true); once(t + 0.1, () => result(info.txt)); tEnd = Math.max(tEnd, t + 1.5, tB + 0.6);
                }
            } else if (ev === "FO") {
                const deep = info.pre.deep, who = f[info.pre.fld] ? info.pre.fld : fielders[0];
                const fa = f[who], base = ppos(fa), fk = X.fine && X.fine.k, wd = Math.atan2(base[0], base[1]) / DEG, wq = dirPt(wd + (Math.random() - 0.5) * 6, wallR(wd) - 1.3), tgt = fk === "wall" ? wq : fk === "dive" ? [base[0] + (Math.random() < 0.5 ? -1 : 1) * 9, base[1] - 13] : [base[0] + (Math.random() - 0.5) * (deep ? 22 : 8), base[1] + (Math.random() - 0.5) * (deep ? 18 : 6)];
                const hang = fk === "dive" ? 2.7 : deep ? 4.2 : 3.2, apex = fk === "dive" ? 9 : deep ? 26 : 22;
                fly(c0, F(tgt[0], tgt[1], fk === "dive" ? 0.45 : fk === "wall" ? 2.3 : 1.9), hit, hit + hang, apex);
                cut(hit + 0.15, "wide", { fov: deep ? 22 : 16 }); cut(hit + hang * 0.5, "wide", { fov: deep ? 7 : 9, on: fa });
                const fd = Math.hypot(tgt[0] - base[0], tgt[1] - base[1]), tr = run(fa, [tgt], hit + 0.3, Math.max(7.2, fd / (hang - 0.35)), "reach"); if (fk === "dive") { at(hit + hang - 0.24, hit + hang + 0.75, () => { fa.anim = "dive"; fa.catchBall = true; }); once(hit + hang + 0.76, () => { fa.anim = "stand"; }); } else once(Math.max(tr, hit + hang - 0.8), () => { fa.anim = "reach"; fa.catchBall = true; }); hold(fa, hit + hang);
                once(hit + 0.28, () => (bat.bat.visible = false)); run(bat, [[1.2, 1.6], deep ? [D + 0.3, D - 0.2] : [D * 0.7, D * 0.7]], hit + 0.32, 6.6, "stand", true);
                once(hit + hang + 0.15, () => (TG ? result("뜬공 아웃", 1300) : result(info.txt))); tEnd = hit + hang + (fk ? 2.1 : 1.6); let tH = 0;
                if (TG && TG.to === 4 && C) { cut(hit + hang + 0.5, "wide", { fov: 16, tgt: [-6, 6] }); const tc = goCover(C, [0.4, 0.6], hit + hang - 0.4, 4), tt = throwTo(fa, C, hit + hang + 0.3, tc, hit + hang + 0.1 + 27.4 / 8.1 - 0.3), r = actors.run[2]; run(r, [BASES[3].slice()], hit + 0.4, 6, "stand"); const t9 = tt + 0.42, s9 = hit + hang + 0.1; run(r, [BASES[0].slice()], s9, 27.43 / (t9 - s9), "stand"); at(t9 - 0.4, t9 + 0.9, () => { r.anim = "slide"; }); once(t9 - 0.4, () => snd.slide()); once(tt + 0.31, () => { C.anim = "tag"; C.faceTo(-3, 3); }); once(t9 + 0.08, () => result(info.txt, 3000)); tEnd = Math.max(tEnd, t9 + 1.8); }      // v0.36 태그업했지만 홈에서 아웃
                if (TG && TG.to === 1 && f["1B"]) { const cb = who === "1B" ? P : f["1B"], c1 = goCover(cb, [D - 0.45, D + 0.35], hit + 0.3), tt = throwTo(fa, cb, hit + hang + 0.3, c1), r = actors.run[0]; run(r, [[D * 0.35, D * 1.65]], rel, 7, "stand"); const s9 = Math.max(hit + hang - 0.3, rel + 2.2), t9 = Math.max(s9 + 1.6, tt + 0.3); run(r, [BASES[1].slice()], s9, 18 / (t9 - s9), "stand"); cut(hit + hang + 0.4, "wide", { fov: 11, tgt: [D, D] }); once(tt + 0.15, () => result(info.txt, 2600)); tEnd = Math.max(tEnd, t9 + 1.3); }      // 치고 달리기 뜬공: 돌아오지 못함
                B0.forEach((id, i) => { const r = actors.run[i]; if (!r || (TG && TG.from === i)) return; const d = dest(id, i + 1);
                    if (d > i + 1) { const tr2 = run(r, basePath(i + 1, d), hit + hang + 0.1, 8.0, "stand"); if (d === 4) tH = tr2; tEnd = Math.max(tEnd, tr2 + 0.6); }
                    else if (info.before.outs === 2) run(r, basePath(i + 1, i + 2), hit + 0.25, 7.4, "stand");      // 2사: 맞는 순간 뜀
                    else { const bp = BASES[i + 1], nx = BASES[(i + 2) % 4], l = Math.hypot(nx[0] - bp[0], nx[1] - bp[1]), k = i === 2 ? 0 : deep ? 8 : 4.5, q = [bp[0] + (nx[0] - bp[0]) / l * k, bp[1] + (nx[1] - bp[1]) / l * k]; if (k) run(r, [q], hit + 0.4, 4.2, "ofready", true); run(r, [bp.slice()], i === 2 ? hit + 0.4 : hit + hang + 0.05, 6.2, "stand"); } });      // 잡히는지 보고 원래 베이스로 돌아옴
                if (tH && C) { cut(hit + hang + 0.5, "wide", { fov: 16, tgt: [-6, 6] }); const tc = goCover(C, [0.5, 0.7], hit + hang - 0.4, 4); tEnd = Math.max(tEnd, throwTo(fa, C, hit + hang + 0.3, tc, tH + 0.12) + 0.8); }      // 홈 송구: 주자가 먼저 들어옴
            } else if (ev === "HR") {
                const deg = info.pre.deg, r = wallR(deg) + 9 + Math.random() * 16, tgt = dirPt(deg, r), hang = 5.0;
                fly(c0, F(tgt[0], tgt[1], 7 + (r - wallR(deg)) * 0.45), hit, hit + hang, 34);
                cut(hit + 0.15, "wide", { fov: 20 }); cut(hit + 1.4, "wide", { fov: 8, ball: true });
                const who = nearest(tgt, ["LF", "CF", "RF"].filter((k) => f[k])), fa = f[who], wr = wallR(deg) - 2.5; run(fa, [dirPt(deg, wr)], hit + 0.4, 7.4, "reach");
                once(hit + 0.9, () => result(info.txt, 5200));
                once(hit + hang, () => { ballOn = false; ballPos.y = -5; shake = 1; });
                // 베이스 돌기: 주자 먼저, 타자는 3루부터 홈까지 보여 줌
                once(hit + 0.3, () => (bat.bat.visible = false));
                B0.forEach((id, i) => { const rr = actors.run[i]; if (rr) run(rr, basePath(i + 1, 4), hit + 0.4, 6.2, "stand", true); });
                run(bat, [[1.2, 1.6]].concat(basePath(0, 3)), hit + 0.4, 9.6, "stand");
                replayOf(hit, hit + hang + 0.6);
                const tc = hit + hang + 0.9; cut(tc, "trot");
                once(tc + 1.2, () => { bat.armUp = true;
                    const lu = G.side[info.before.top ? 0 : 1].lu, btid = info.before.top ? G.a : G.h, lk = look(btid, !info.before.top, false);
                    [[2.4, -1.4], [3.5, -0.3], [3.0, -2.7]].forEach((q, k) => { const x = lu[(k * 2 + 3) % lu.length]; if (!x || x.id === bat.pid) return; const m = getActor(); m.setLook(lk, { id: x.id, name: (E.P(x.id) || {}).name || "", num: (x.id * 7) % 98 + 1, team: E.T(btid).short }); m.place(q[0], q[1]); m.faceTo(-6, 6); m.anim = "cheer"; }); });
                once(tc, () => { bat.pos = [-D - 1, D + 1]; plan.set(bat, bat.pos.slice()); B0.forEach((id, i) => { const rr = actors.run[i]; if (rr) rr.hidden = true; }); });
                tEnd = run(bat, [BASES[3].slice(), [0, 0], [3, -4]], tc + 0.01, 5.6, "stand", true) + 0.4;
            } else {       // 안타
                const n = ev === "1B" ? 1 : ev === "2B" ? 2 : 3;
                const gaps = n === 1 ? [-30, -12, 0, 12, 30] : [-40, -22, 22, 40, -43, 43], deg = gaps[Math.floor(info.pre.r * gaps.length)] + (Math.random() - 0.5) * 5;
                const liner = Math.random() < 0.6, land = n === 1 ? (liner ? 52 + Math.random() * 14 : 40) : n === 2 ? 78 + Math.random() * 10 : 90 + Math.random() * 6;
                const stop = Math.min(wallR(deg) - 1.5, land + (n === 1 ? 14 : 16 + n * 4)), lp = dirPt(deg, land), sp = dirPt(deg, stop);
                const hang = n === 1 ? (liner ? 1.5 : 1.0) : 2.6 + n * 0.3, roll = (stop - land) / 14 + 0.4;
                fly(c0, F(lp[0], lp[1], 0.1), hit, hit + hang, n === 1 ? (liner ? 5 : 1.2) : 13 + n * 2, n === 1 && !liner ? 3 : 0);
                fly(F(lp[0], lp[1], 0.1), F(sp[0], sp[1], 0.1), hit + hang, hit + hang + roll, 1.4, 3);
                cut(hit + 0.14, "wide", { fov: n === 1 ? 16 : 20 }); cut(hit + hang * 0.6, "wide", { fov: 9 });
                const who = nearest(sp, ["LF", "CF", "RF"].filter((k) => f[k])), fa = f[who];
                const tr = Math.max(run(fa, [sp], hit + 0.35, 7.3, "scoop"), hit + hang + roll); hold(fa, tr + 0.1);
                once(hit + hang + 0.2, () => (TG && TG.to === 4 ? result(info.txt.split(" · ")[0], 1700) : result(info.txt, 3000)));
                const arr = runners(), tb = batRun(n, 0, true);
                // 홈으로 뛰는 주자가 있으면 홈 승부(주자가 먼저), 아니면 앞 주자가 갈 베이스로 송구
                const hm = B0.reduce((m, id, i) => (id && info.scored.includes(id) && arr[i] ? Math.max(m, arr[i]) : m), 0), od = Math.hypot(sp[0], sp[1]), home = hm && C && hm + 0.15 - (tr + 0.45 + 0.25 + od / 23) < 0.7;
                const tgtBase = Math.min(3, n + 1); let tt;
                // v0.36 깊은 타구는 유격수나 2루수가 중간에서 이어 던짐
                const homeThrow = (after) => { const tc = goCover(C, [0.4, 0.6], hit + 0.6, 4), cw = deg < 0 ? f.SS || f["2B"] : f["2B"] || f.SS; if (od > 68 && cw) { const q = [sp[0] * 0.5, sp[1] * 0.5], tq = goCover(cw, q, hit + 0.5, 6.8); cw.faceTo(sp[0], sp[1]); const t1 = throwTo(fa, cw, tr + 0.4, tq); return throwTo(cw, C, t1 + 0.22, tc, after); } return throwTo(fa, C, tr + 0.4, tc, after); };
                if (TG && TG.to === 4 && C) { const nat = hit + 0.25 + (4 - TG.from - 1) * 27.43 / 8.1; tt = homeThrow(nat - 0.4); tagHome(tt, TG.from); cut(tt - 1.5, "wide", { fov: 14, tgt: [0, 3] }); }
                else if (home) { tt = homeThrow(hm + 0.15); }
                else { const cv = coverBag(tgtBase === 2 ? (deg < 0 ? "2B" : "SS") : "3B", tgtBase, hit + 0.5), go2 = B0.reduce((m, id, i) => (id && arr[i] && goal(id, i) === tgtBase ? Math.max(m, arr[i]) : m), n === tgtBase ? tb : 0); tt = relay(fa, cv, tr + 0.45, go2 ? go2 + 0.12 : 0); }
                if (!(TG && TG.to === 4)) cut(Math.max(hit + hang + roll + 0.6, tb - 2.0), "wide", { fov: 26, tgt: [0, 20] });
                tEnd = Math.max(tEnd, tb + 0.9, tt + 0.6);
            }
            once(tEnd - 0.05, () => bug(G, info.after));
            finish(tEnd, res);
        });
    }
    function finish(t, res) {
        playing = { end: t + tBase, res };
        once(t - 0.25, () => (H.fade.style.opacity = 1));
    }
    function endPlay() { const p = playing; playing = null; tasks = []; cuts = []; if (G && !(p && p.keep)) sync(G);      /* v0.26: 공 하나 장면 뒤에는 선수 자리를 그대로 둠 (엔진은 이미 타석 뒤 상태) */ H.fade.style.opacity = 0; if (p) p.res(); }
    function cancel() { if (playing) { cmt.stop(); endPlay(); } }

    // ---------- 카메라 ----------
    const camPos = new T.Vector3(-7.5, 11.5, -117), camLook = new T.Vector3(0.15, 1.15, -7.5);
    function camera_update(dt, now) {
        if (camera_update.free) return;
        let c = { mode: "pitch" }; for (const k of cuts) if (k.t <= clock) c = k;
        if (rep) c = { mode: "wide", t: -7, fov: 15, ball: clock > rep.hit + 0.12, tgt: [0, 0.6], lowCam: true };      // 다시 보기: 3루 쪽 낮은 자리에서
        const key = c.mode + (c.t || 0);
        if (key !== camera_update.key) { camera_update.key = key; camera_update.snap = true; }
        let pos, tgt, fov;
        if (c.mode === "wide") {
            pos = c.lowCam ? v1.set(-13, 2.6, 7) : v1.set(0, 17, 31);
            if (c.on) tgt = v2.set(c.on.pos[0], 1.2, -c.on.pos[1]);
            else if (c.ball && ballOn) tgt = v2.copy(ballPos);
            else if (c.tgt) tgt = v2.set(c.tgt[0], 1, -c.tgt[1]);
            else if (ballOn) tgt = v2.set(ballPos.x, Math.min(ballPos.y, 2.5) * 0.6 + 0.8, ballPos.z);
            else if (ballHolder) tgt = v2.set(ballHolder.pos[0], 1.1, -ballHolder.pos[1]);
            else tgt = v2.set(0, 1, -20);
            fov = c.fov || 24; focusShadow(v3.set(tgt.x, 0, tgt.z), 30);
        } else if (c.mode === "trot") { const b = actors.bat; pos = v1.set(-12, 2.0, 9); tgt = b ? v2.set(b.pos[0], 1.25, -b.pos[1]) : v2.set(0, 1, 0); fov = 13; focusShadow(v3.set(tgt.x, 0, tgt.z), 14); }
        else if (c.mode === "free") { return; }
        else { pos = v1.copy(camPos); tgt = v2.copy(camLook); fov = 3.1; focusShadow(v3.set(0, 0, -9), 16); }
        const k = camera_update.snap ? 1 : 1 - Math.exp(-dt * (c.mode === "wide" ? 3.2 : 6));
        camera.position.lerp(pos, camera_update.snap ? 1 : 1 - Math.exp(-dt * 4)); camT.lerp(tgt, k); camFov = lerp(camFov, fov, camera_update.snap ? 1 : 1 - Math.exp(-dt * 2.5)); camera_update.snap = false;
        // 손으로 든 카메라 같은 잔 떨림 + 타격 순간 흔들림
        const s = 0.0025 + shake * 0.012; shake = Math.max(0, shake - dt * 2.5);
        camera.fov = camFov; camera.updateProjectionMatrix();
        camera.lookAt(camT.x + Math.sin(now * 1.3) * s * camera.position.distanceTo(camT) * 0.02, camT.y + Math.sin(now * 1.7 + 1) * s * camera.position.distanceTo(camT) * 0.02, camT.z);
    }

    let quality = 0, slowAvg = 16, slowN = 0;      // 화면 품질 단계 (0 = 전부 켬)
    // ---------- 매 프레임 ----------
    function frame(ms) {
        if (disposed) return; requestAnimationFrame(frame);
        if (!dom.isConnected || !ready) { lastT = ms; snd.sleep(true); return; }
        snd.sleep(paused);
        const w = dom.clientWidth, h = dom.clientHeight; if (!w || !h) return;
        if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio()) || frame.w !== w) { frame.w = w; renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, quality >= 1 ? 1 : 2)); renderer.setSize(w, h, false); camera.aspect = w / h; hud.style.fontSize = Math.max(11, w / 68) + "px"; }
        // 느린 그래픽 장치 대비: 프레임이 계속 30ms(약 33fps)보다 느리면 단계적으로 가볍게 (1단계 해상도 낮춤, 2단계 그림자 끔). 한번 낮추면 그 경기 화면에서는 유지
        const raw = ms - lastT; if (!manual && !paused && raw > 0 && raw < 500) { slowAvg = slowAvg * 0.95 + raw * 0.05; slowN = slowAvg > 30 ? slowN + 1 : 0; if (slowN > 120 && quality < 2) { quality++; slowN = 0; slowAvg = 16; if (quality === 1) frame.w = 0; else { renderer.shadowMap.enabled = false; scene.traverse((o) => { if (o.isLight) o.castShadow = false; if (o.material) (Array.isArray(o.material) ? o.material : [o.material]).forEach((m) => { m.needsUpdate = true; }); }); } } }
        let dt = Math.min(0.05, (ms - lastT) / 1000 || 0.016); lastT = ms; if (paused || manual) dt = 0;
        tick(dt, ms / 1000);
        draw3();
    }
    let manual = false;
    function tick(dt, now) {
        if (ledMesh.length && ledMats && (ledT += dt) > 9) { ledT = 0; ledIdx ^= 1; for (const m of ledMesh) m.material = ledMats[ledIdx ^ (m.userData.led || 0)]; }      // 포수 뒤 LED 광고판: 9초마다 다음 광고
        const sdt = dt * speed * (rep ? 0.38 : 1);
        if (playing) {
            clock += sdt; if (rep && clock >= rep.to) replayEnd();
            for (const k of tasks) { if (k.done || clock < k.t0) continue; const u = k.once ? 1 : clamp((clock - k.t0) / (k.t1 - k.t0), 0, 1); k.fn(u); if (u >= 1) k.done = true; }
            if (playing && clock >= playing.end) endPlay();
        }
        for (const a of pool) if (!a.free) { a.update(sdt, ballOn ? ballPos : null); a.ground(sdt); }
        for (const a of pool) a.holdBall = a === ballHolder && !ballOn;      // v0.35 던진 뒤에도 공을 쥔 손 모양이 남던 것 고침
        if (ballHolder && !ballOn) { const hp = ballHolder.handPos(ballHolder.anim === "pitch" || ballHolder.anim === "throw" || (ballHolder.anim === "clip" && ballHolder.clip === "pitch") ? "R" : "L"); ballPos.copy(hp); }
        ball.position.copy(ballPos); ball.scale.setScalar(ballOn ? clamp(camera.position.distanceTo(ballPos) * camera.fov / 420, 0.67, 1.15) : 0.67); ball.visible = ballOn || !!ballHolder; halo.position.copy(ballPos); halo.visible = ballOn;
        const dcam = camera.position.distanceTo(ballPos); halo.scale.setScalar(clamp(dcam * 0.012 * (camera.fov / 20), 0.12, 2.2));
        camera_update(dt, now);
        // 관중 반응: 환호가 클수록 관중석이 밝아지고 들썩이며 불빛이 반짝임
        cheer = Math.max(0, cheer - dt * 0.3);
        if (crowdMat && crowdTx) { const b = envMode === "day" ? 0.95 : envMode === "night" ? 0.72 : 0.66, k = Math.min(1.25, b + cheer * 0.32); crowdMat.color.setRGB(k, k, k * 1.02); crowdAway.color.copy(crowdMat.color);
            crowdU.t.value = now; crowdU.cheer.value = Math.min(1, cheer);      // 환호가 클수록 더 많은 사람이 일어나 팔을 들고 뜀
        }
        flashes.visible = cheer > 0.3 && seatPts.length > 0;
        if (flashes.visible) { const pa = flashGeo.attributes.position, n = Math.round(40 * Math.min(1, cheer)); for (let i = 0; i < 40; i++) { if (i < n) { const q = seatPts[Math.floor(Math.random() * seatPts.length)]; pa.setXYZ(i, q.x, q.y, q.z); } else pa.setXYZ(i, 0, -50, 0); } pa.needsUpdate = true; }
        { const gk = clamp(camera.fov / 32, 0.22, 1); for (const q of glows) { q.scale.set(46 * gk, 46 * gk, 1); q.material.opacity = 0.35 + 0.4 * gk; } }      // v0.28: 멀리 당겨 찍을 때 조명탑 빛 번짐이 화면을 가리지 않게
        if (rain.visible) rain.position.y = -((now * 27) % 30);
    }
    requestAnimationFrame(frame);

    return {
        dom, sync, play, pitchOnly, cancel, get ready() { return ready; }, get busy() { return !!playing; },
        setPaused(b) { paused = !!b; }, result, note(k, V) { cmt.event(k, V); }, voiceUI() { cmt.retry(); cmtBtn(); }, hush() { cmt.stop(); snd.sleep(true); }, wake() { snd.sleep(false); },
        dispose() { disposed = true; cmt.stop(); snd.close(); clearTimeout(result.t); try { post.dispose(); pmrem.dispose(); if (envRT) envRT.dispose(); renderer.dispose(); renderer.forceContextLoss(); } catch (e) { } dom.remove(); },
        _dbg: { manual(b) { manual = b; }, cmt, hide(n) { scene.traverse((o) => { if (o.name && o.name.indexOf(n) === 0) o.visible = false; }); }, morphs() { const r = []; scene.traverse((o) => { if (o.morphTargetInfluences && o.morphTargetInfluences.length) r.push(o.morphTargetInfluences.map((v) => +v.toFixed(2)).join(",")); }); return r; }, ticks(n) { for (let i = 0; i < n && playing; i++) tick(1 / 60, clock); tick(0, clock); return clock; }, get rep() { return !!rep; }, env(m) { forceEnv = m; if (G) setEnv(G); }, cheer(v) { cheer = v; }, pending(id) { pendingChange = id; }, get quality() { return quality; }, q(v) { quality = v; frame.w = 0; }, get post() { return post.on; }, fans() { return fans.map((f) => f.geometry.instanceCount); }, left(b) { forceLeft = b; }, to(t) { let n = 0; while (playing && clock < t && n++ < 5000) tick(1 / 60 / speed, clock); tick(0, clock); return clock; }, get clock() { return clock; }, get end() { return playing ? playing.end : -1; }, scene, camera, actors: () => actors, setCam(p, t, f) { camera_update.free = true; camera.position.set(...p); camT.set(...t); camFov = f; camera.fov = f; camera.updateProjectionMatrix(); camera.lookAt(camT); } },
    };
}
window.BBView3D = { create };
})();
