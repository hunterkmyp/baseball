/* 야구 감독 (baseball) v0.34 — 구단 매니지먼트 시뮬레이션
 * 엔진(BB)과 화면(UI)을 한 파일에 둠. 엔진은 Node 에서도 돌아감(시험용).
 * 구단 · 선수 이름은 모두 지어낸 것.
 */
(function () {
"use strict";

// ===== 엔진 (engine) =====
const BB = (() => {
    let S = null;                       // 전체 상태(state) — 저장 대상
    const SAVE_KEY = "game.baseball.save";

    // 난수 (seeded rng) — 상태 안에 씨앗을 둬서 이어하기해도 같은 흐름
    function R() {
        S.rs = (S.rs + 0x6D2B79F5) >>> 0; let t = S.rs;
        t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    }
    const ri = (a, b) => a + Math.floor(R() * (b - a + 1));
    const pick = (arr) => arr[Math.floor(R() * arr.length)];
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

    // 구단 (지어낸 이름)
    const TEAMS = [
        ["서울", "코메츠", "#2b6cb0"], ["인천", "하버스", "#2c7a7b"], ["수원", "포트리스", "#6b46c1"],
        ["대전", "스타라이츠", "#d69e2e"], ["광주", "썬더버즈", "#c53030"], ["대구", "아이언스", "#4a5568"],
        ["부산", "웨이브스", "#3182ce"], ["창원", "엘크스", "#2f855a"], ["울산", "스파크스", "#dd6b20"],
        ["청주", "팰컨스", "#805ad5"],
    ];
    const SUR = "김이박최정강조윤장임한오서신권황안송류홍전고문양손배백허유남심노하곽성차주우구민진".split("");
    const GIV = "민준서도현우지훈재성태윤호진영수동건석찬규원빈혁상희경환철용승기준한결".split("");
    const POS_F = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"];
    const POS_KO = { P: "투수", C: "포수", "1B": "1루", "2B": "2루", "3B": "3루", SS: "유격", LF: "좌익", CF: "중견", RF: "우익", DH: "지명" };
    const DEPT = ["감독실", "전력분석", "의료팀", "스카우트", "운영팀", "홍보팀", "리그 사무국"];
    const INJ = [
        ["손목 타박상", "햄스트링 뭉침", "허리 근육통", "종아리 경련"],
        ["옆구리 근육 손상", "발목 염좌", "팔꿈치 염증", "허벅지 근육 손상"],
        ["어깨 회전근 손상", "무릎 인대 손상", "손가락 골절", "팔꿈치 인대 손상"],
    ];
    const INJ_STAGE = ["경미", "보통", "심각"];

    // ---- 날짜 (date) ----
    // 날짜는 정수(dn): 그해 1월 1일부터 지난 날 수
    function dateOf(dn, y) { const d = new Date(Date.UTC(y || S.year, 0, 1 + dn)); return d; }
    function fmt(dn) { const d = dateOf(dn); return `${d.getUTCMonth() + 1}/${d.getUTCDate()}`; }
    function dnOf(m, d) { return Math.round((Date.UTC(S.year, m - 1, d) - Date.UTC(S.year, 0, 1)) / 864e5); }
    function wday(dn) { return dateOf(dn).getUTCDay(); }          // 0 일요일 … 1 월요일
    const WD = "일월화수목금토";

    // ---- 선수 생성 ----
    let nextPid = 1;
    // ---- 제미나이가 쓴 글 묶음 (games/baseball/lines.js → BB_LINES). 없으면 예전 문장을 씀 ----
    const LROOT = () => (typeof window !== "undefined" ? window : globalThis).BB_LINES || null;
    const lnT = (x) => (x && typeof x === "object" ? x.t : x);
    const lnHash = (t) => { let h = 5381; for (let i = 0; i < t.length; i++) h = ((h << 5) + h + t.charCodeAt(i)) | 0; return h; };
    const lnSeen = (t) => !!(S && S.lnUsed && S.lnUsed.includes(lnHash(t)));
    function lnMark(t) { if (!S) return; const u = S.lnUsed || (S.lnUsed = []); u.push(lnHash(t)); if (u.length > 1200) u.splice(0, u.length - 1200); }
    // 묶음(또는 걸러 낸 목록)에서 최근에 안 쓴 문장을 먼저 고름
    function lnChoose(a, freshOnly) { if (!a || !a.length) return null; const fresh = a.filter((x) => !lnSeen(lnT(x))); if (freshOnly && !fresh.length) return null; const pool = fresh.length ? fresh : a; return lnT(pool[Math.floor(Math.random() * pool.length)]); }
    function lnPick(b) { const L = LROOT(); return lnChoose(L && L.L && L.L[b]); }
    // 받침에 따라 조사 고르기
    function jo(w, pair) { w = String(w); if (pair.indexOf("/") < 0) return w + pair; const [a, b] = pair.split("/"); const ch = w.charCodeAt(w.length - 1); const has = ch >= 0xac00 && ch <= 0xd7a3 ? (ch - 0xac00) % 28 !== 0 : /[0-9]$/.test(w) ? /[013678]$/.test(w) : /[lmnr]$/i.test(w); if (a === "으로" || b === "으로") { const rieul = ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 === 8; return w + (has && !rieul ? "으로" : "로"); } return w + (has ? a : b); }
    const JO_PAIR = { 이: "이/가", 가: "이/가", 은: "은/는", 는: "은/는", 을: "을/를", 를: "을/를", 과: "과/와", 와: "과/와", 이랑: "이랑/랑", 랑: "이랑/랑", 으로: "으로/로", 로: "으로/로" };
    // 끼움말 채우기: {선수}, {선수|이/가}, {선수}가 … 값이 없는 끼움말이 있으면 null
    function fillT(t, V) {
        if (!t) return null; let miss = false;
        const r = t.replace(/\{([^}|]+)(?:\|([^}]+))?\}(이랑|으로|이|가|은|는|을|를|과|와|랑|로)?(?=([^가-힣]|의|$))?/g, (m, k, pair, pt, after) => {
            const v = V[k]; if (v === undefined || v === null || v === "") { miss = true; return ""; }
            if (pair) return jo(v, pair) + (pt || "");
            if (pt && (after !== undefined || pt === "과" || pt === "와")) return jo(v, JO_PAIR[pt]);
            return String(v) + (pt || "");
        });
        return miss ? null : r;
    }
    function lnFill(b, V, tries) { for (let i = 0; i < (tries || 6); i++) { const raw = lnPick(b), t = fillT(raw, V); if (t) { lnMark(raw); return t; } } return null; }
    // 선수 이름: 제미나이 목록에서 아직 안 쓴 이름을 먼저 고름
    function newName() {
        const L = LROOT(); if (L && L.KOR && L.KOR.length && S && S.players) {
            const used = new Set(Object.values(S.players).map((p) => p.name));
            for (let i = 0; i < 30; i++) { const n = L.KOR[Math.floor(Math.random() * L.KOR.length)]; if (!used.has(n)) return n; }
            const left = L.KOR.filter((n) => !used.has(n)); if (left.length) return left[Math.floor(Math.random() * left.length)];
            for (let i = 0; i < 50; i++) { const n = pick(SUR) + pick(GIV) + pick(GIV); if (!used.has(n)) return n; }
        }
        return pick(SUR) + pick(GIV) + pick(GIV);
    }
    // 좌우(던지는 손 thr · 치는 쪽 bat: "R" 오른 / "L" 왼 / "S" 양쪽)와 구종 · 구속. r1~r3 는 0~1 난수
    const PITCH_KO = ["슬라이더", "커브", "체인지업", "포크", "커터", "싱커"];
    function setHand(p, r1, r2, r3) {
        const lockR = ["C", "2B", "3B", "SS"].includes(p.pos);                       // 왼손잡이가 맡지 않는 자리
        p.thr = lockR ? "R" : r1 < (p.pos === "P" ? 0.27 : 0.2) ? "L" : "R";
        p.bat = p.pos === "P" ? p.thr : (r2 < 0.06 ? "S" : r2 < (p.thr === "L" ? 0.9 : 0.3) ? "L" : "R");
        if (p.pos === "P") {
            const n = 2 + Math.floor(r3 * 3), list = [], pool = PITCH_KO.slice(); let s = Math.floor(r1 * 997 + r3 * 7919) + p.id;
            for (let k = 0; k < n && pool.length; k++) { s = (s * 1103515245 + 12345) >>> 0; list.push(pool.splice(s % pool.length, 1)[0]); }
            p.pit = ["직구"].concat(list); p.velo = Math.round(clamp(139 + (p.stf - 50) * 0.32 + (r2 - 0.5) * 8 - (p.thr === "L" ? 1.5 : 0), 126, 158));
        }
        return p;
    }
    const hash01 = (id, k) => (((id * 2654435761 + k * 40503) >>> 0) % 10007) / 10007;
    function hand(p) { if (p && !p.thr) setHand(p, hash01(p.id, 1), hash01(p.id, 2), hash01(p.id, 3)); return p; }      // 예전 저장 파일 대비
    const HAND_KO = (p) => { hand(p); return (p.thr === "L" ? "좌투" : "우투") + (p.bat === "S" ? "양타" : p.bat === "L" ? "좌타" : "우타"); };
    // 그 타석에서 타자가 서는 쪽과 좌우 상성 (+1 = 타자 유리: 반대 손, -1 = 투수 유리: 같은 손)
    function matchup(b, p) { hand(b); hand(p); const side = b.bat === "S" ? (p.thr === "L" ? "R" : "L") : b.bat; return { side, adv: side === p.thr ? -1 : 1 }; }
    function newPlayer(pos, lvl, age) {
        const q = lvl === 1 ? 44 + R() * 18 : 34 + R() * 18;
        const r = (sp) => clamp(Math.round(q + (R() - 0.5) * sp), 20, 80);
        const p = {
            id: nextPid++, name: newName(), age: age || ri(20, 34), pos,
            role: null, lvl, team: null,
            con: 0, pow: 0, eye: 0, spd: 0, def: 0,       // 타자 능력 (20~80)
            stf: 0, ctl: 0, sta: 0,                        // 투수 능력
            pot: 0, fat: 0, inj: null, rest: false, downUntil: -1,
            app: [], lastStart: -99, st: null, car: { y: 0 },
            sal: 0.3, yrs: 1, fgn: false,                  // 연봉(억원) · 남은 계약 연수 · 외국인
        };
        if (pos === "P") { p.stf = r(24); p.ctl = r(24); p.sta = r(30); p.con = 20; p.pow = 20; p.eye = 20; p.spd = r(20); p.def = r(20); }
        else { p.con = r(24); p.pow = r(28); p.eye = r(24); p.spd = r(28); p.def = r(24); if (pos === "C") p.spd = clamp(p.spd - 10, 20, 80); }
        p.pot = clamp(Math.round(q + 8 + R() * 14 - Math.max(0, p.age - 24) * 1.2), 30, 80);
        setHand(p, R(), R(), R());
        p.st = blankSt();
        p.sal = salOf(p); p.yrs = ri(1, 4);
        return p;
    }
    // 연봉 (억원) — 능력에 비례, 외국인은 최소 8억
    function salOf(p) { let v = Math.max(0.3, Math.pow(Math.max(0, ovr(p) - 35), 2) / 60); if (p.fgn) v = Math.max(v, 8); return Math.round(v * 10) / 10; }
    const FGN_F = "J.M.R.D.A.C.T.L.K.B".split(".").filter(Boolean), FGN_L = ["로페즈", "스미스", "가르시아", "존슨", "마르티네스", "브라운", "윌리엄스", "로드리게스", "데이비스", "밀러", "곤잘레스", "테일러", "헤르난데스", "앤더슨", "토머스", "카브레라"];
    function makeForeign(p) { p.fgn = true; { const L = LROOT(); p.name = pick(FGN_F) + ". " + (L && L.FGN && L.FGN.length ? L.FGN[Math.floor(Math.random() * L.FGN.length)] : pick(FGN_L)); } for (const k of (p.pos === "P" ? ["stf", "ctl", "sta"] : ["con", "pow", "eye"])) p[k] = clamp(p[k] + ri(5, 12), 20, 80); p.age = ri(26, 33); p.sal = salOf(p); p.yrs = 1; return p; }
    // 코치
    const COACH_K = { bat: "타격 코치", pit: "투수 코치", cond: "컨디셔닝 코치" };
    function newCoach(kind) { const lv = ri(35, 75); return { kind, name: newName(), lv, sal: Math.round((1 + Math.max(0, lv - 40) * 0.08) * 10) / 10 }; }
    function blankSt() { return { g: 0, pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0, gp: 0, gs: 0, outs: 0, er: 0, ph: 0, pbb: 0, pk: 0, w: 0, l: 0, sv: 0, hld: 0 }; }
    const P = (id) => S.players[id];
    const T = (id) => S.teams[id];

    function makeTeam(i) {
        const [city, nick, color] = TEAMS[i];
        const t = { id: i, city, nick, name: city + " " + nick, short: city + " " + nick, color, w: 0, l: 0, d: 0, rs: 0, ra: 0, hist: [], roster: [], rot: [], rotIdx: 0, lineup: [], sp: null,
            money: 30, fan: 50, mor: 50, ticket: 2, fin: blankFin(), coach: { bat: newCoach("bat"), pit: newCoach("pit"), cond: newCoach("cond") } };
        const add = (pos, lvl, role) => { const p = newPlayer(pos, lvl); p.team = i; p.role = role || null; if (role === "SP") { p.sta = clamp(p.sta + 15, 40, 80); } if (role === "RP" || role === "CL") p.sta = clamp(p.sta - 10, 20, 60); S.players[p.id] = p; t.roster.push(p.id); return p; };
        for (let k = 0; k < 5; k++) add("P", 1, "SP");
        for (let k = 0; k < 6; k++) add("P", 1, "RP");
        const cl = add("P", 1, "CL"); cl.stf = clamp(cl.stf + 8, 20, 80);
        for (const pos of POS_F) add(pos, 1);
        add("C", 1); add("SS", 1); add("2B", 1); add("LF", 1); add("CF", 1); add("1B", 1); add("3B", 1); add("RF", 1);
        // 2군 (퓨처스)
        for (let k = 0; k < 3; k++) add("P", 2, "SP");
        for (let k = 0; k < 4; k++) add("P", 2, "RP");
        for (const pos of POS_F) add(pos, 2);
        t.rot = t.roster.filter((id) => P(id).role === "SP" && P(id).lvl === 1);
        // 외국인 3명 (선발 2 + 타자 1)
        makeForeign(P(t.rot[0])); makeForeign(P(t.rot[1]));
        const fb = t.roster.map(P).find((p) => p.lvl === 1 && (p.pos === "1B" || p.pos === "LF")); if (fb) makeForeign(fb);
        return t;
    }
    function blankFin() { return { gate: 0, spon: 0, merch: 0, sal: 0, coach: 0, trade: 0, fa: 0 }; }

    // ---- 새 게임 ----
    function newGame(teamIdx, mgr, seed) {
        S = { v: 1, rs: (seed >>> 0) || ((Date.now() & 0x7fffffff) >>> 0), year: 2027, dn: 0, phase: "camp", my: teamIdx, mgr: mgr || "감독",
            teams: [], players: {}, sched: {}, lastDn: 0, inbox: [], news: [], mid: 1, nid: 1, games: {}, lineupOk: false,
            opt: { delegate: false, watch: "key", speed: 2, autoPause: true, view: "3d" }, post: null, champ: [], events: {}, draft: null, restSent: {}, nextPid: 1, titles: 0, sns: [], fa: [], fgnPool: [], coachPool: [], offDay: 0, v2: true };
        nextPid = 1;
        for (let i = 0; i < TEAMS.length; i++) S.teams.push(makeTeam(i));
        S.nextPid = nextPid;
        startSeason(true);
        return S;
    }

    function startSeason(first) {
        S.phase = "camp"; S.dn = dnOf(2, 1); S.post = null; S.events = {}; S.restSent = {}; S.lineupOk = false;
        for (const t of S.teams) { t.w = t.l = t.d = t.rs = t.ra = 0; t.hist = []; t.rotIdx = 0; t.fin = blankFin(); const sp = Math.round(30 + t.fan * 0.5); t.fin.spon = sp; t.money += sp; }
        for (const id in S.players) { const p = S.players[id]; carAdd(p); p.st = blankSt(); S.advFrom = 0; p.fat = 0; p.app = []; p.lastStart = -99; p.rest = false; }
        makeSchedule(); makeClass();
        for (const k in S.games) if (!k.startsWith(S.year + "-")) delete S.games[k];      // 지난 시즌 경기 기록은 지움 (저장 크기)
        for (const t of S.teams) if (t.id !== S.my && t.money < 0) t.money = 0;            // AI 구단 적자는 모기업이 메움
        S.restSwap = []; S.campCond = false;
        for (const t of S.teams) autoLineup(t.id, true);
        {
            const young = T(S.my).roster.map(P).filter((p) => p.age <= 27), nb = young.filter((p) => p.pos !== "P").length, np = young.length - nb;
            mail(0, 3, "스프링캠프 훈련 중점", "캠프 동안 무엇에 힘을 쏟을지 정합니다.\n· 타격: 만 27세 이하 타자 컨택 · 파워 +1\n· 투수: 만 27세 이하 투수 구위 · 제구 +1\n· 체력: 올 시즌 우리 선수 부상 위험 15% 감소",
                [{ label: `타격 중점 (대상 ${nb}명)`, k: "camp", v: { kind: "bat" } }, { label: `투수 중점 (대상 ${np}명)`, k: "camp", v: { kind: "pit" } }, { label: "체력 중점", k: "camp", v: { kind: "cond" } }], { rec: nb >= np ? 0 : 1, block: true });
        }
        mail(0, 2, `${S.year} 시즌 스프링캠프 시작`, `${T(S.my).name} 감독으로 ${first ? "부임을 환영합니다" : "새 시즌을 맞습니다"}.\n개막일은 ${fmt(S.openDn)}(${WD[wday(S.openDn)]})입니다.\n\n진행 단추(또는 Space)를 누르면 하루씩 넘어갑니다. 결정이 필요한 일은 수신함에 쌓이며, 각 결정에는 추천안이 붙어 있습니다.`, null);
        news(`${S.year} 시즌 스프링캠프 개막… 10개 구단 담금질 시작`);
    }

    // 일정: 10팀 원형 짝짓기 9라운드 × 16 = 144경기, 월요일 휴식, 올스타 휴식
    function makeSchedule() {
        S.sched = {};
        const n = S.teams.length, ids = S.teams.map((t) => t.id), rounds = [];
        for (let cyc = 0; cyc < 16; cyc++) {
            const arr = ids.slice();
            for (let r = 0; r < n - 1; r++) {
                const g = [];
                for (let k = 0; k < n / 2; k++) {
                    const a = arr[k], b = arr[n - 1 - k];
                    g.push((cyc + r + k) % 2 ? { h: a, a: b } : { h: b, a: a });
                }
                rounds.push(g);
                arr.splice(1, 0, arr.pop());
            }
        }
        // 날짜 배정
        let dn = dnOf(3, 28); S.openDn = dn;
        const asStart = dnOf(7, 10), asEnd = dnOf(7, 13);
        for (const g of rounds) {
            while (wday(dn) === 1 || (dn >= asStart && dn <= asEnd)) dn++;
            S.sched[dn] = g.map((x) => ({ h: x.h, a: x.a, done: false, res: null }));
            dn++;
        }
        S.lastDn = dn - 1;
        S.events = { allstar: dnOf(7, 12), deadline: dnOf(7, 31), draft: dnOf(9, 9), check: null };
    }

    // ---- 수신함 (inbox) ----
    // imp: 1 참고 · 2 보통 · 3 중요 / acts: [{label, k, v}] / rec: 추천 행동 번호 / block: 처리 전 진행 불가
    function mail(deptIdx, imp, title, body, acts, opt) {
        const m = Object.assign({ id: S.mid++, dn: S.dn, dept: DEPT[deptIdx], imp, title, body, acts: acts || null, rec: 0, block: false, done: !acts, read: false, res: "" }, opt || {});
        S.inbox.unshift(m);
        if (S.inbox.length > 300) S.inbox.length = 300;
        if (m.acts && S.opt.delegate) resolve(m.id, m.rec, true);
        return m;
    }
    function news(text, big) { S.news.unshift({ id: S.nid++, dn: S.dn, text, big: !!big }); if (S.news.length > 300) S.news.length = 300; }
    function pending() { return S.inbox.filter((m) => m.acts && !m.done); }
    function blocking() { return S.inbox.filter((m) => m.acts && !m.done && m.block); }

    // 결정 처리
    function resolve(mid, ai, auto) {
        const m = S.inbox.find((x) => x.id === mid); if (!m || m.done) return;
        const a = m.acts[ai]; if (!a) return;
        doAct(a.k, a.v);
        m.done = true; m.read = true; m.res = (auto ? "[위임] " : "") + a.label;
    }
    function resolveAllRec() { for (const m of pending()) resolve(m.id, m.rec, false); }

    function doAct(k, v) {
        const my = T(S.my);
        if (k === "callup") { swapLevels(v.down, v.up); S.lineupOk = false; }
        else if (k === "down") { demote(v.id); S.lineupOk = false; }
        else if (k === "keep") { /* 현재 유지 */ }
        else if (k === "later") { const p = P(v.id); if (p && p.inj) S.events["recheck" + p.id] = S.dn + 5; }
        else if (k === "rest") {
            const p = P(v.id);
            if (p) {
                p.rest = true; S.lineupOk = false;
                const x = my.lineup.find((y) => y.id === p.id), inLu = new Set(my.lineup.map((y) => y.id));
                const c = x && lvl1(S.my).map(P).filter((q) => canPlay(q) && !inLu.has(q.id)).sort((a, b) => (b.pos === x.pos) - (a.pos === x.pos) || ovr(b) - ovr(a))[0];
                if (c) { x.id = c.id; (S.restSwap = S.restSwap || []).push({ orig: p.id, sub: c.id }); }
            }
        }
        else if (k === "draft") { S.draft = v; }      // 예전 저장 파일
        else if (k === "draftAuto") { drOpen(); drAuto(); }
        else if (k === "draftRoom") { drOpen(); }
        else if (k === "trim") { for (const id of v.ids) if (P(id) && P(id).team === S.my) releasePlayer(id, true); }
        else if (k === "postRoster") { /* 1군 엔트리 그대로 (추천) */ }
        else if (k === "fixLineup") { autoLineup(S.my, true); S.lineupOk = false; }
        else if (k === "none") { }
        else if (k === "camp") {
            if (v.kind === "cond") S.campCond = true;
            else for (const p of my.roster.map(P)) if (p.age <= 27 && (p.pos === "P") === (v.kind === "pit")) for (const a of (v.kind === "pit" ? ["stf", "ctl"] : ["con", "pow"])) p[a] = clamp(p[a] + 1, 20, 80);
        }
        else if (k === "iv") { my.fan = clamp(my.fan + v.fan, 0, 100); my.mor = clamp(my.mor + v.mor, 0, 100); }
        else if (k === "resign") { resignMine(v.mode); }
        else if (k === "aitrade") { const a = P(v.give), b = P(v.get), r = a && b && a.team === S.my && b.team !== S.my && b.team !== null ? doTrade([v.give], [v.get]) : { msg: "선수 소속이 바뀌었습니다" }; if (!r.done) mail(4, 2, "트레이드 무산", `제안받은 트레이드가 이루어지지 않았습니다.\n${r.msg}`, null); }
        void my;
    }

    // ---- 1군/2군 ----
    function lvl1(tid) { return T(tid).roster.filter((id) => P(id).lvl === 1); }
    function lvl2(tid) { return T(tid).roster.filter((id) => P(id).lvl === 2); }
    function demote(id) { const p = P(id); if (!p || p.lvl !== 1 || p.team === null) return false; p.lvl = 2; p.downUntil = S.dn + 10; fixRotation(p.team); return true; }
    function promote(id) { const p = P(id); if (!p || p.lvl !== 2 || p.inj) return false; if (lvl1(p.team).length >= 28) return false; if (p.downUntil > S.dn) return false; p.lvl = 1; fixRotation(p.team); return true; }
    function swapLevels(downId, upId) { const d = P(downId), u = P(upId); if (!d || !u || d.team === null || d.team !== u.team) return false;      /* v0.34: 메일이 남은 사이 팀을 떠난 선수면 아무것도 하지 않음 (전에는 게임이 멈출 수 있었음) */ d.lvl = 2; d.downUntil = S.dn + 10; if (!u.inj) u.lvl = 1; if (d.role === "SP" && u.pos === "P") u.role = "SP"; fixRotation(d.team); return true; }
    function fixRotation(tid) {
        const t = T(tid);
        t.rot = t.rot.filter((id) => P(id).lvl === 1 && !P(id).inj);
        if (t.rot.length < 5) {
            const cand = lvl1(tid).filter((id) => P(id).pos === "P" && !t.rot.includes(id) && !P(id).inj && P(id).role !== "CL").sort((a, b) => P(b).sta - P(a).sta);
            while (t.rot.length < 5 && cand.length) { const c = cand.shift(); P(c).role = "SP"; t.rot.push(c); }
        }
        if (t.rotIdx >= t.rot.length) t.rotIdx = 0;
    }
    // 같은 포지션(투수는 투수)에서 2군 최고 선수 → 짝 제안
    function bestSub(id) {
        const p = P(id);
        const pool = lvl2(p.team).filter((x) => !P(x).inj && P(x).downUntil <= S.dn && (p.pos === "P" ? P(x).pos === "P" : P(x).pos !== "P"));
        const same = pool.filter((x) => P(x).pos === p.pos || (p.pos === "P" && (P(x).role === p.role || p.role === "CL")));
        const list = (same.length ? same : pool).sort((a, b) => ovr(P(b)) - ovr(P(a)));
        return list[0] || null;
    }
    function ovr(p) {
        if (p.pos === "P") return Math.round(p.stf * 0.45 + p.ctl * 0.35 + p.sta * 0.2);
        return Math.round(p.con * 0.3 + p.pow * 0.25 + p.eye * 0.2 + p.spd * 0.1 + p.def * 0.15);
    }
    function batVal(p) { return p.con * 0.38 + p.pow * 0.32 + p.eye * 0.22 + p.spd * 0.08 - Math.max(0, p.fat - 60) * 0.3; }

    // ---- 라인업 ----
    function canPlay(p) { return p && p.lvl === 1 && !p.inj && !p.rest && p.pos !== "P"; }
    function autoLineup(tid, quiet) {
        const t = T(tid), used = new Set(), lu = [];
        const avail = lvl1(tid).map(P).filter(canPlay);
        for (const pos of POS_F) {
            let c = avail.filter((p) => !used.has(p.id) && p.pos === pos).sort((a, b) => ovr(b) - ovr(a))[0];
            if (!c) c = avail.filter((p) => !used.has(p.id)).sort((a, b) => (b.def + batVal(b)) - (a.def + batVal(a)))[0];
            if (c) { used.add(c.id); lu.push({ id: c.id, pos }); }
        }
        const dh = avail.filter((p) => !used.has(p.id)).sort((a, b) => batVal(b) - batVal(a))[0];
        if (dh) lu.push({ id: dh.id, pos: "DH" });
        // 타순: 좋은 타자 순으로 정렬 후 1·2번은 출루·주력, 3·4번 장타
        const s = lu.slice().sort((a, b) => batVal(P(b.id)) - batVal(P(a.id)));
        const order = [1, 3, 0, 2, 4, 5, 6, 7, 8].map((i) => s[i]).filter(Boolean);
        t.lineup = order;
        t.sp = nextSP(tid);
        void quiet;
        return t.lineup;
    }
    function lineupProblems(tid) {
        const t = T(tid), out = [];
        if (t.lineup.length < 9) out.push("타자가 9명이 아닙니다");
        for (const x of t.lineup) { const p = P(x.id); if (!p || p.lvl !== 1) out.push(`${p ? p.name : "?"}: 1군이 아님`); else if (p.inj) out.push(`${p.name}: 부상 중 (${p.inj.name})`); }
        const sp = P(t.sp); if (!sp || sp.inj || sp.lvl !== 1 || sp.team !== tid) out.push("선발 투수를 정해야 합니다");
        else if (tid === S.my && S.dn - sp.lastStart < 5 && lvl1(tid).map(P).some((q) => q.id !== sp.id && spReady(q) && q.role === "SP")) out.push(`선발 ${sp.name}: 휴식일 부족 (다른 선발을 고르세요)`);
        return out;
    }
    // 부상 선수 대신 넣을 후보 (추천 4)
    function replaceSuggest(tid) {
        const t = T(tid), res = [];
        const inLu = new Set(t.lineup.map((x) => x.id));
        for (const x of t.lineup) {
            const p = P(x.id);
            if (p && (p.inj || p.lvl !== 1)) {
                const c = lvl1(tid).map(P).filter((q) => canPlay(q) && !inLu.has(q.id)).sort((a, b) => (b.pos === x.pos) - (a.pos === x.pos) || ovr(b) - ovr(a))[0];
                if (c) { res.push({ out: p.id, inn: c.id, pos: x.pos }); inLu.add(c.id); }
            }
        }
        return res;
    }
    function applyReplace(tid) { const t = T(tid); for (const r of replaceSuggest(tid)) { const x = t.lineup.find((y) => y.id === r.out); if (x) x.id = r.inn; } if (t.lineup.length < 9) autoLineup(tid, true); if (lineupProblems(tid).some((s) => s.includes("선발"))) t.sp = nextSP(tid); }

    function spReady(p) { return p && p.lvl === 1 && !p.inj && p.pos === "P" && S.dn - p.lastStart >= 5 && p.fat < 45; }
    function nextSP(tid) {
        const t = T(tid); fixRotation(tid);
        for (let k = 0; k < t.rot.length; k++) { const id = t.rot[(t.rotIdx + k) % t.rot.length]; if (spReady(P(id))) return id; }
        const c = lvl1(tid).map(P).filter((p) => p.pos === "P" && !p.inj && p.role !== "CL").sort((a, b) => a.fat - b.fat || b.sta - a.sta)[0];
        return c ? c.id : null;
    }
    function rpAvail(p) {
        if (!p || p.pos !== "P" || p.lvl !== 1 || p.inj || p.role === "SP") return false;
        const a = p.app; const n = a.length;
        if (n >= 3 && a[n - 1] === S.dn - 1 && a[n - 2] === S.dn - 2 && a[n - 3] === S.dn - 3) return false; // 3연투 뒤 등판 제한
        return p.fat < 70;
    }

    // ---- 경기 (game) ----
    function newMatch(h, a, post) {
        const mk = (tid) => {
            const t = T(tid);
            if (tid !== S.my || lineupProblems(tid).length) { if (tid !== S.my) autoLineup(tid, true); else applyReplace(tid); }
            if (!t.sp || !P(t.sp) || P(t.sp).inj) t.sp = nextSP(tid);
            return { lu: t.lineup.map((x) => ({ id: x.id, pos: x.pos })), bi: 0, p: t.sp, used: [t.sp], def: teamDef(t.lineup) };
        };
        const g = { h, a, post: !!post, inn: 1, top: true, outs: 0, bases: [0, 0, 0], sc: [0, 0], lines: [[], []], hits: [0, 0], err: [0, 0],
            side: [mk(a), mk(h)], pc: {}, box: {}, pbox: {}, log: [], last: "", done: false, tie: false, key: null, pitchLeft: [] };
        g.lines[0].push(0);
        for (const sd of g.side) for (const x of sd.lu) g.box[x.id] = { pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0 };
        for (const sd of g.side) startPitcher(g, sd.p);
        return g;
    }
    // 수비력: 제 포지션이 아니면 깎임 (포수 자리는 크게)
    const INF = ["1B", "2B", "3B", "SS"], OUTF = ["LF", "CF", "RF"];
    function posPenalty(p, pos) { if (pos === "DH" || p.pos === pos) return 0; if (pos === "C" || p.pos === "C") return 25; if ((INF.includes(pos) && INF.includes(p.pos)) || (OUTF.includes(pos) && OUTF.includes(p.pos))) return 8; return 15; }
    function teamDef(lu) { const f = lu.filter((x) => x.pos !== "DH" && P(x.id)); if (!f.length) return 0; return f.reduce((s, x) => s + P(x.id).def - posPenalty(P(x.id), x.pos), 0) / f.length - 50; }
    function startPitcher(g, id) { if (!g.pbox[id]) g.pbox[id] = { outs: 0, er: 0, h: 0, bb: 0, k: 0, pc: 0, start: g.inn, scoreAt: g.sc.slice() }; }
    const batSide = (g) => (g.top ? 0 : 1);
    function curBatter(g) { const sd = g.side[batSide(g)]; return sd.lu[sd.bi % 9].id; }
    function curPitcher(g) { return g.side[1 - batSide(g)].p; }

    // ---- v0.29 승부 방침: 바꿀 때까지 이어짐. 상대 성향에 맞을 때만 이득이 나도록 만듦 ----
    const PLAN_P = { mid: "보통", attack: "적극 승부", edge: "유인구 위주" }, PLAN_B = { mid: "보통", take: "기다리기", swing: "적극 타격" };
    const PLAN_R = { mid: "보통", go: "적극", safe: "안전" }, PLAN_S = { mid: "보통", pull: "당겨치기 시프트", deep: "외야 깊게" };      // v0.36 주루 방침 · 수비 위치
    const pullOf = (b) => clamp(0.32 + 0.46 * hash01(b.id, 31) + (b.pow - 50) * 0.004, 0.2, 0.9);      // 그 타자가 당겨 치는 비율 (선수 번호 · 파워로 고정)
    function planEffect(g, b, p, ps) {
        const out = { k: 0, bb: 0, hr: 0, h: 0, pc: 0 }, pl = g.plan || {}, mine = (ps === 1 ? g.h : g.a) === S.my, me = g.h === S.my || g.a === S.my;
        if (!me) return out;
        const add = (o) => { for (const k in o) out[k] += o[k]; }, f = (v) => clamp(v / 22, -1, 1);
        if (mine && pl.pit === "attack") add({ bb: -0.026 - 0.012 * f(b.eye - 50), k: -0.004, h: 0.013 + 0.014 * f(b.con - 52), hr: 0.003 + 0.013 * f(b.pow - 50), pc: -0.6 });      // 장타력 약한 타자에게 유리, 거포에게 위험
        if (mine && pl.pit === "edge") add({ bb: 0.028 + 0.032 * f(b.eye - 50) - 0.008 * f(p.ctl - 50), k: 0.012 - 0.026 * f(b.eye - 50), h: -0.010 + 0.010 * f(b.eye - 50), hr: -0.003 - 0.005 * f(b.pow - 50), pc: 0.7 });      // 선구안 나쁜 타자에게 유리
        if (mine && pl.pos === "pull") add({ h: -(pullOf(b) - 0.55) * 0.085 }); else if (mine && pl.pos === "deep") add({ h: 0.013 });      // 시프트: 당겨 치는 타자에게만 이득. 외야 깊게: 장타 ↓ 단타 ↑ (stepPA0 의 deep)
        if (!mine && pl.bat === "take") add({ bb: 0.016 - 0.036 * f(p.ctl - 56) + 0.008 * f(b.eye - 50), k: 0.016, h: -0.009, hr: -0.002, pc: 0.8 });      // 제구 나쁜 투수에게 유리, 투구 수를 늘림
        if (!mine && pl.bat === "swing") add({ bb: -0.026 + 0.014 * f(p.ctl - 57), k: -0.008, h: 0.006 + 0.024 * f(p.ctl - 57), hr: 0.001 + 0.003 * f(b.pow - 50), pc: -0.7 });      // 제구 좋은 투수의 스트라이크를 일찍 침
        return out;
    }
    function planTip(g) {      // 지금 타자 · 투수에게 맞는 방침 (지시 창의 귀띔)
        const b = P(curBatter(g)), p = P(curPitcher(g)); if (!b || !p) return null;
        const mine = ((g.top ? g.h : g.a) === S.my);
        if (mine) return b.eye <= 46 ? ["edge", `선구 ${b.eye}로 유인구에 약함`] : b.pow >= 64 && b.eye < 56 ? ["edge", `파워 ${b.pow}의 장타자`] : b.pow <= 46 && b.con <= 58 ? ["attack", `파워 ${b.pow}로 장타 위험이 적음`] : null;
        return p.ctl - (g.pbox[p.id] ? (g.pbox[p.id].shk || 0) * 2.5 : 0) <= 50 ? ["take", "투수 제구가 불안함"] : p.ctl >= 62 ? ["swing", `제구 ${p.ctl}로 볼넷을 얻기 어려움`] : null;
    }
    const visitsLeft = (g) => 2 - ((g.visits || [0, 0])[1 - batSide(g)] || 0);
    function moundVisit(g) {      // 마운드 방문: 경기에 두 번, 흔들림을 가라앉힘
        if (g.done || visitsLeft(g) <= 0) return false; const id = curPitcher(g), pb = g.pbox[id]; if (!pb.shk) return false;
        g.visits = g.visits || [0, 0]; g.visits[1 - batSide(g)]++; pb.shk = 0; g.log.push(`🗣 마운드 방문: ${P(id).name}`); g.last = `마운드 방문 — ${P(id).name}`; return true;
    }
    // 대주자: 누상의 주자를 벤치 선수로 바꿈
    function pinchRun(g, base, id) {
        const sd = g.side[batSide(g)], old = g.bases[base], slot = sd.lu.findIndex((x) => x.id === old); if (!old || slot < 0 || !P(id) || !benchFor(g).some((p) => p.id === id)) return false;
        g.gone = g.gone || []; g.gone.push(old); sd.lu[slot] = { id, pos: sd.lu[slot].pos }; g.bases[base] = id; sd.def = teamDef(sd.lu);
        if (!g.box[id]) g.box[id] = { pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0 };
        g.log.push(`🏃 대주자: ${P(old).name} → ${P(id).name}`); g.last = `대주자 — ${P(id).name}`; return true;
    }
    // 투수 교체 판단 (AI 및 추천안)
    function pitchSuggest(g) {
        const ps = 1 - batSide(g), sd = g.side[ps], p = P(sd.p), pb = g.pbox[sd.p];
        const lead = (ps === 1 ? g.sc[1] - g.sc[0] : g.sc[0] - g.sc[1]);
        const limit = p.role === "SP" ? 70 + p.sta * 0.6 : 18 + p.sta * 0.4;
        const tired = pb.pc >= limit;
        const shelled = pb.er >= (p.role === "SP" ? 5 : 3);
        const saveSit = g.inn >= 9 && lead > 0 && lead <= 3 && p.role !== "CL";
        let need = tired || shelled || saveSit;
        if (!need) return null;
        const tid = ps === 1 ? g.h : g.a;
        const cand = lvl1(tid).map(P).filter((q) => rpAvail(q) && !sd.used.includes(q.id));
        if (!cand.length) return null;
        let c;
        if (saveSit || (g.inn >= 9 && lead > 0)) c = cand.find((q) => q.role === "CL");
        if (!c) c = cand.filter((q) => q.role !== "CL" || g.inn >= 9).sort((a, b) => (b.stf + b.ctl) - (a.stf + a.ctl))[0];
        if (!c) return null;
        return { id: c.id, why: tired ? `투구 수 ${pb.pc}개` : shelled ? `${pb.er}실점` : "세이브 상황" };
    }
    function changePitcher(g, id) {
        const ps = 1 - batSide(g), sd = g.side[ps];
        if (!id || sd.used.includes(id)) return;
        sd.p = id; sd.used.push(id); startPitcher(g, id);
        g.log.push(`⚾ 투수 교체: ${P(id).name}`); g.last = `투수 교체 — ${P(id).name}`;
    }
    // 주요 상황 감지 (사용자 구단 경기에서만 의미 있음)
    function keySituation(g) {
        if (g.done) return null;
        const diff = Math.abs(g.sc[0] - g.sc[1]);
        const risp = g.bases[1] || g.bases[2];
        const ps = 1 - batSide(g);
        const myPitching = (ps === 1 ? g.h : g.a) === S.my;
        let sug = myPitching ? pitchSuggest(g) : null;
        if (sug && g.noAsk && g.noAsk[curPitcher(g)] > g.pbox[curPitcher(g)].pc) sug = null;
        if (sug) return { kind: "pitch", text: `${g.inn}회${g.top ? "초" : "말"} — ${P(curPitcher(g)).name} ${sug.why}`, sug };
        if (myPitching && (g.pbox[curPitcher(g)].shk || 0) >= 3 && visitsLeft(g) > 0 && (g.bases[0] || g.bases[1] || g.bases[2])) return { kind: "visit", text: `${g.inn}회${g.top ? "초" : "말"} — ${P(curPitcher(g)).name} 흔들림 · ${baseText(g)}`, sug: { id: curPitcher(g), why: "흔들림" } };
        const myBatting = (batSide(g) === 1 ? g.h : g.a) === S.my;
        if (myBatting && g.inn >= 7 && diff <= 2 && risp) {
            const cur = P(curBatter(g)), bn = benchFor(g)[0];
            if (bn && batVal(bn) >= batVal(cur) + 6) return { kind: "pinch", text: `${g.inn}회${g.top ? "초" : "말"} ${g.outs}사 ${baseText(g)} — 타석 ${cur.name}`, sug: { id: bn.id, why: "대타" } };
        }
        const late = g.inn >= 7 && diff <= 2, tx = `${g.inn}회${g.top ? "초" : "말"} ${g.outs}사 ${baseText(g)} · ${diff ? diff + "점 차" : "동점"}`;
        if (late && risp && g.outs < 3) return { kind: "clutch", text: tx + " 승부처", sug: null, hint: myPitching ? (g.bases[2] && g.outs < 2 ? "고의사구 · 전진 수비를 지시할 수 있습니다." : "고의사구를 지시하거나 투수를 바꿀 수 있습니다.") : myBatting ? "대타 · 번트를 지시할 수 있습니다." : "" };
        if (late && myBatting && g.bases[0] && !g.bases[1] && g.outs < 2) return { kind: "clutch", text: tx + " · 1루 주자 " + P(g.bases[0]).name, sug: null, hint: "희생번트 · 도루 · 대타를 지시할 수 있습니다." };
        return null;
    }
    function declineBand(g, band) { if (band && band.kind === "pitch") { const id = curPitcher(g); (g.noAsk = g.noAsk || {})[id] = g.pbox[id].pc + 15; } }
    function baseText(g) { const b = []; if (g.bases[0]) b.push("1"); if (g.bases[1]) b.push("2"); if (g.bases[2]) b.push("3"); return b.length ? (b.length === 3 ? "만루" : b.join(",") + "루") : "주자 없음"; }

    // ---- v0.35 구종 고르기: 우리 수비 때 공 하나하나의 구종을 감독이 정함 ----
    // 공 하나의 볼 · 스트라이크 · 파울 · 타격 확률을, 그 타석의 삼진 · 볼넷 확률(paProb)과 정확히 맞도록 거꾸로 풀어서 씀. 포수에게 맡기면 전과 같은 결과가 나옴
    const PT = {      // v 구속 차, ball 볼, str 스트라이크, hit 맞았을 때 안타, hr 장타, gb 땅볼 비율, wh 스트라이크 가운데 헛스윙 비율
        "직구": { v: 0, ball: 0.93, str: 0.97, hit: 1.03, hr: 1.10, gb: 0.45, wh: 0.35, g: 0, d: "제구가 쉬움 · 노리면 장타" },
        "커터": { v: -6, ball: 0.99, str: 0.98, hit: 0.95, hr: 0.92, gb: 0.53, wh: 0.4, g: 0, d: "빗맞은 타구 유도" },
        "싱커": { v: -5, ball: 1.00, str: 0.90, hit: 0.99, hr: 0.70, gb: 0.66, wh: 0.28, g: 0, d: "땅볼 · 병살 유도, 삼진은 적음" },
        "슬라이더": { v: -11, ball: 1.05, str: 1.06, hit: 0.98, hr: 1.00, gb: 0.48, wh: 0.6, g: 1, d: "헛스윙 유도 · 같은 손 타자에 강함" },
        "커브": { v: -22, ball: 1.06, str: 1.05, hit: 1.00, hr: 1.04, gb: 0.52, wh: 0.35, g: 1, d: "느린 공 · 타이밍 빼앗기" },
        "체인지업": { v: -14, ball: 1.03, str: 1.02, hit: 0.97, hr: 0.95, gb: 0.52, wh: 0.55, g: 2, d: "직구 다음에 효과 · 반대 손 타자에 강함" },
        "포크": { v: -12, ball: 1.13, str: 1.12, hit: 0.92, hr: 0.80, gb: 0.57, wh: 0.72, g: 2, d: "2스트라이크 결정구 · 볼이 많음" } };
    const PG = ["빠른 공", "꺾이는 공", "떨어지는 공"], PGF = 0.27;      // PGF = 파울 비율
    function batTaste(b) { const a = Math.floor(hash01(b.id, 11) * 3), c = (a + 1 + Math.floor(hash01(b.id, 12) * 2)) % 3; return { strong: a, weak: c }; }      // 타자마다 강한 공 · 약한 공 (선수 번호로 고정)
    function pitGrade(p, name) { hand(p); if (name === "직구") return p.velo >= 147 ? 1 : p.velo <= 138 ? -1 : 0; const r = hash01(p.id, 20 + PITCH_KO.indexOf(name)); return r > 0.66 ? 1 : r < 0.3 ? -1 : 0; }      // 그 투수가 그 구종을 얼마나 잘 던지나
    function paProb(g, b, p, ps) {
        const pb = g.pbox[p.id], btid = ps === 1 ? g.a : g.h;
        const ftg = Math.max(0, pb.pc - (60 + p.sta * 0.6)) * 0.15 + Math.max(0, p.fat - 40) * 0.1;
        const bf = Math.max(0, b.fat - 60) * 0.15 - (T(btid).mor - 50) * 0.04;
        const shk = pb.shk || 0, stf = p.stf - ftg - shk * 0.8, ctl = p.ctl - ftg * 0.7 - shk * 2.5;      // v0.29 흔들림: 연달아 내보내면 제구가 나빠짐 (0~3)
        const D = planEffect(g, b, p, ps);
        const mu = matchup(b, p).adv;      // 좌우 상성: 같은 손이면 삼진 ↑ 안타 · 홈런 ↓, 반대 손이면 그 반대
        return { D,
            pK: clamp(0.19 + (stf - 50) * 0.0035 - (b.con - 50) * 0.0025 + bf * 0.004 - mu * 0.012 + D.k, 0.06, 0.38),
            pBB: clamp(0.085 + (b.eye - 50) * 0.0018 - (ctl - 50) * 0.0018 + D.bb, 0.025, 0.2),
            pHR: clamp(0.018 + (b.pow - 50) * 0.0009 - (stf - 50) * 0.0004 - bf * 0.001 + mu * 0.002 + D.hr, 0.004, 0.08),
            pH: clamp(0.209 + (b.con - 50) * 0.0026 - (stf - 50) * 0.0015 - bf * 0.003 - (g.side[ps].def || 0) * 0.0009 + mu * 0.010 + D.h, 0.14, 0.34) };
    }
    function pzEnd(q, t) {      // 공 하나가 볼 q · 스트라이크 t · 파울 PGF 일 때 타석이 삼진 · 볼넷으로 끝날 확률
        const K = {}, W4 = {}; for (let b = 3; b >= 0; b--) for (let s = 2; s >= 0; s--) { const k = b * 3 + s, up = b === 3 ? [0, 1] : [K[k + 3], W4[k + 3]], n = s === 2 ? 1 / (1 - PGF) : 1, st = s === 2 ? [1, 0] : [K[k + 1], W4[k + 1]], f = s === 2 ? 0 : PGF; K[k] = (q * up[0] + t * st[0] + f * st[0]) * n; W4[k] = (q * up[1] + t * st[1] + f * st[1]) * n; if (s === 2) continue; }
        return [K[0], W4[0]];
    }
    function pzSolve(pK, pBB) {
        let q = 0.36, t = 0.26; for (let i = 0; i < 40; i++) { const [k, w] = pzEnd(q, t); if (Math.abs(k - pK) + Math.abs(w - pBB) < 1e-4) break; const e = 1e-3, [k1, w1] = pzEnd(q + e, t), [k2, w2] = pzEnd(q, t + e), a = (k1 - k) / e, b = (k2 - k) / e, c = (w1 - w) / e, d = (w2 - w) / e, det = a * d - b * c || 1e-9; q = clamp(q + ((pK - k) * d - (pBB - w) * b) / det, 0.08, 0.6); t = clamp(t + ((pBB - w) * a - (pK - k) * c) / det, 0.04, 0.6); if (q + t > 0.68) { const z = 0.68 / (q + t); q *= z; t *= z; } }
        return [q, t];
    }
    function pitchFx(g, name) {      // 고른 구종이 지금 이 공에 주는 효과와 까닭
        const p = P(curPitcher(g)), b = P(curBatter(g)), z = g.pz || { b: 0, s: 0, seq: [] }, t = PT[name], m = { ball: t.ball, str: t.str, hit: t.hit, hr: t.hr, gb: t.gb, wh: t.wh }, why = [];
        const mul = (o, good, w) => { for (const k in o) m[k] *= o[k]; if (w) why.push([good, w]); };
        const gr = pitGrade(p, name); if (gr) mul({ str: 1 + gr * 0.05, hit: 1 - gr * 0.04, hr: 1 - gr * 0.05 }, gr > 0, gr > 0 ? "잘 던지는 공" : "서툰 공");
        const ts = batTaste(b); if (t.g === ts.strong) mul({ str: 0.92, hit: 1.09, hr: 1.14 }, false, `타자가 ${PG[t.g]}에 강함`); else if (t.g === ts.weak) mul({ str: 1.09, hit: 0.92, hr: 0.88 }, true, `타자가 ${PG[t.g]}에 약함`);
        const same = matchup(b, p).adv < 0; if (t.g === 1) mul(same ? { str: 1.04, hit: 0.97 } : { str: 0.97, hit: 1.03 }, same, same ? "같은 손 타자" : ""); else if (t.g === 2 && !same) mul({ str: 1.04, hit: 0.97 }, true, "반대 손 타자");
        let run = 0; for (let i = z.seq.length - 1; i >= 0 && z.seq[i][0] === name; i--) run++;
        if (run >= 1) { const w = Math.min(3, run) * (name === "직구" ? 0.6 : 1); mul({ str: 1 - 0.055 * w, hit: 1 + 0.06 * w, hr: 1 + 0.09 * w }, false, run >= 2 ? `${run}개 연속 — 읽힘` : "같은 공 연속"); }
        else if (z.seq.length) { const pv = PT[z.seq[z.seq.length - 1][0]], gap = Math.abs(pv.v - t.v); if (gap >= 10) mul({ str: 1.05, hit: 0.94, hr: 0.92 }, true, "앞 공과 구속 차"); }
        if (z.s === 2 && (name === "포크" || name === "슬라이더")) mul({ str: 1.06 }, true, "결정구"); if (z.b === 3 && t.g) mul({ ball: 1.12 }, false, "볼넷 위험");
        for (const k of ["ball", "str", "hit", "hr"]) m[k] = Math.pow(m[k], 0.55);      // 효과의 세기: 늘 ★ 만 골라도 승률이 지나치게 오르지 않게 시험으로 맞춤
        return { m, why: why.filter((x) => x[1]) };
    }
    // 구종의 좋고 나쁨 (단추의 표시용): 삼진 · 볼넷 · 안타 · 장타 효과를 하나로 묶음
    const fxScore = (m) => (m.str - 1) * 0.8 - (m.ball - 1) * 0.7 - (m.hit - 1) * 1.1 - (m.hr - 1) * 0.35 + (m.gb - 0.5) * 0.12;
    function pitchMenu(g) { const p = hand(P(curPitcher(g))), l = p.pit.map((n) => { const f = pitchFx(g, n); return { n, kmh: p.velo + PT[n].v, grade: pitGrade(p, n), why: f.why, sc: fxScore(f.m), d: PT[n].d }; }), mx = Math.max(...l.map((x) => x.sc)); for (const x of l) x.best = x.sc === mx; return l; }
    function pitchStart(g) { g.pz = { b: 0, s: 0, n: 0, seq: [], bat: curBatter(g) }; return g.pz; }
    // 공 하나. name 이 없으면 포수가 고름(효과 없이 원래 확률 그대로). 타석이 끝나면 g.force 에 결과를 남기고, 이어서 부르는 stepPA 가 그 결과로 진행
    function pitchThrow(g, name, look) {
        const z = g.pz || pitchStart(g), b = P(curBatter(g)), p = hand(P(curPitcher(g))), ps = 1 - batSide(g), pr = paProb(g, b, p, ps), [q0, t0] = pzSolve(pr.pK, pr.pBB); if (!p.pit.includes(name)) name = null;
        let nm0 = null; if (look) { let x = R(); const d = pitchDist(g); nm0 = d[d.length - 1][0]; for (const [k, w] of d) { if (x < w) { nm0 = k; break; } x -= w; } }      // 노리는 공을 고른 타석: 상대 배터리는 볼카운트에 맞춰 던짐
        const take = look === "지켜보기", fx = name ? pitchFx(g, name).m : lookFx(nm0, take ? null : look, b), nm = name || nm0 || (R() < 0.52 ? "직구" : p.pit[1 + Math.floor(R() * (p.pit.length - 1))]) || "직구";
        const q = take ? clamp(q0 + 0.14, 0.2, 0.75) : clamp(q0 * fx.ball, 0.04, 0.7), t = take ? 1 - q : clamp(t0 * fx.str, 0.03, 0.62), kmh = Math.round(p.velo + PT[nm].v + (R() - 0.5) * 4), r = R(); z.n++; let k, done = null, wh = false;
        if (r < q) { k = "B"; z.b++; if (z.b === 4) done = "BB"; else if (R() < 0.006) { done = "HBP"; z.b--; } }
        else if (r < q + t) { wh = !take && R() < fx.wh; k = wh ? "W" : "S"; z.s++; if (z.s === 3) done = "K"; }
        else if (r < q + t + PGF) { k = "F"; if (z.s < 2) z.s++; }
        else { k = "X"; const rest = Math.max(0.2, 1 - pr.pK - pr.pBB), hr = clamp(pr.pHR / rest * fx.hr, 0, 0.3), h = clamp(pr.pH / rest * fx.hit, 0.05, 0.6) + (g.dtac === "inf" && g.bases[2] && g.outs < 2 ? 0.035 : 0), x = R(); done = x < hr ? "HR" : x < hr + h ? "H" : R() < fx.gb ? "GO" : "FO"; }
        const label = { B: "볼", S: "스트라이크", W: "헛스윙", F: "파울", X: "타격" }[k] + ` · ${Math.min(3, z.b)}볼 ${Math.min(2, z.s)}스트라이크`, pit = { name: nm, kmh }; z.seq.push([nm, kmh, k]);
        if (done) g.force = { ev: done, n: z.n, wh };
        return { k, label, done: !!done, wh, pit };
    }
    function pitchFinish(g) { let n = 0; while (g.pz && !g.force && n++ < 60) pitchThrow(g, null); }      // 도중에 맡기면 지금 볼카운트에서 끝까지
    // 폭투 · 견제사 · 상대 작전만 먼저 확인 (공을 고르기 전). 일이 생기면 그 결과, 아니면 null
    function stepMisc(g, autoPitch) { g.miscOnly = true; const ev = stepPA(g, autoPitch); g.miscOnly = false; return ev; }

    // ---- v0.36 아슬아슬한 판정과 비디오 판독 (내 경기에서만) ----
    // good = 실제로 공격 쪽에 유리한 결과인가. 접전이면 가끔 심판이 반대로 부름. 판독하면 타석 앞 상태로 되돌려 같은 난수로 다시 진행(g.flip)하므로 나머지 결과는 그대로
    function judge(g, kind, good, pc) {
        if (!g.rec) return good; const a = R(), b = R(); if (g.flip || a >= pc) return good;
        const call = b < 0.32 ? !good : good; if (!g.tight) g.tight = { kind, call, good, hurt: call ? 1 - batSide(g) : batSide(g) }; else return good; return call;
    }
    const KEEPG = ["entry", "log", "hl", "wpl"];
    function rvSnap(g) { const o = {}; for (const k in g) if (!KEEPG.includes(k)) o[k] = g[k]; return { j: JSON.stringify(o), rs: S.rs, log: g.log.length, hl: g.hl && g.hl.slice(), wpl: g.wpl && g.wpl.length }; }
    function rvRedo(g, sn, ap) {
        const used = g.rvUsed || [0, 0]; for (const k in g) if (!KEEPG.includes(k)) delete g[k]; Object.assign(g, JSON.parse(sn.j)); S.rs = sn.rs; g.log.length = sn.log; if (sn.hl) g.hl = sn.hl.slice(); if (sn.wpl && g.wpl) g.wpl.length = sn.wpl;
        g.flip = true; const ev = stepPAx(g, ap); g.flip = false; g.tight = null; g.rvUsed = used; return ev;
    }
    const rvLeft = (g) => 2 - ((g.rvUsed || [0, 0])[g.h === S.my ? 1 : 0]);
    function review(g) {      // 감독이 판독을 신청. 번복이면 횟수를 돌려받음
        const v = g.rv; if (!v) return null; g.rv = null; const wrong = v.t.call !== v.t.good;
        if (wrong) { const plan = g.plan; rvRedo(g, v.sn, v.ap); g.plan = plan; g.miscOnly = false; g.log.push(`📺 비디오 판독: 번복! ${g.last}`); } else { g.rvUsed = g.rvUsed || [0, 0]; g.rvUsed[g.h === S.my ? 1 : 0]++; g.log.push("📺 비디오 판독: 원심 유지"); }
        return { over: wrong, text: wrong ? `판독 결과 번복 · ${g.last.split(" — ")[1] || g.last}` : "판독 결과 원심 유지" };
    }
    function stepPA(g, ap) {
        g.rv = null; g.tight = null; if (!g.rec || g.done) return stepPAx(g, ap);
        const sn = rvSnap(g); let ev = stepPAx(g, ap); const t = g.tight; g.tight = null; if (!t) return ev;
        const wrong = t.call !== t.good, mine = (t.hurt === 1 ? g.h : g.a) === S.my;
        if (wrong && (g.done || ((!mine || !g.live) && Math.random() < 0.6))) ev = rvRedo(g, sn, ap);      // 상대의 판독 · 경기를 끝내는 오심은 바로 바로잡힘
        else if (mine && g.live && !g.done && rvLeft(g) > 0) g.rv = { sn, t, ap };
        return ev;
    }
    const TIGHT_KO = { home: "홈 태그", steal: "도루 태그", first: "1루" };
    // ---- v0.36 홈 승부: 주루 방침에 따라 뛰고, 늦으면 태그아웃 ----
    function tryHome(g, id, p0) {      // "score" · "stay" · "out"
        const pl = (g.plan || {}).run, mine = (batSide(g) === 1 ? g.h : g.a) === S.my && g.rec, k = mine ? pl : 0, go = clamp(p0 + (k === "go" ? 0.30 : k === "safe" ? -0.14 : 0.06), 0.02, 0.985), sc = Math.min(go, clamp(p0 + (k === "go" ? 0.17 : k === "safe" ? -0.14 : 0.015), 0.02, 0.97));
        const x = R(); if (x >= go) return "stay"; return judge(g, "home", x < sc, 0.22) ? "score" : "out";
    }
    // ---- v0.36 대수비 ----
    function benchOf(g, side) { const tid = side === 1 ? g.h : g.a, inLu = new Set(g.side[side].lu.map((x) => x.id)); g.gone = g.gone || []; return lvl1(tid).map(P).filter((p) => canPlay(p) && !inLu.has(p.id) && !g.gone.includes(p.id)); }
    function subCand(g, side) { const out = []; for (const x of g.side[side].lu) { if (x.pos === "DH") continue; const o = P(x.id), d0 = o.def - posPenalty(o, x.pos); let best = null; for (const q of benchOf(g, side)) { const d = q.def - posPenalty(q, x.pos); if (d > d0 && (!best || d > best.d)) best = { pos: x.pos, old: x.id, id: q.id, d0, d, bat: batVal(q) - batVal(o) }; } if (best) out.push(best); } return out.sort((a, b) => (b.d - b.d0) - (a.d - a.d0)); }
    function fieldSub(g, pos, id) {
        const side = 1 - batSide(g), sd = g.side[side], sl = sd.lu.findIndex((x) => x.pos === pos); if (sl < 0 || !benchOf(g, side).some((p) => p.id === id)) return false; const old = sd.lu[sl].id;
        g.gone.push(old); sd.lu[sl] = { id, pos }; sd.def = teamDef(sd.lu); if (!g.box[id]) g.box[id] = { pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0 };
        g.log.push(`🧤 대수비: ${P(old).name} → ${P(id).name} (${POS_KO[pos]})`); g.last = `대수비 — ${P(id).name}`; return true;
    }
    // ---- v0.36 노리는 공: 우리 공격 때 공 하나마다 무엇을 노릴지 고름 ----
    function pitchDist(g) {      // 상대 배터리가 고를 확률: 볼카운트 · 앞 공 · 타자의 약점에 따라 달라짐
        const p = hand(P(curPitcher(g))), z = g.pz || { b: 0, s: 0, seq: [] }, ts = batTaste(P(curBatter(g))), n = z.seq.length; let f = 0.52 + (z.b >= 2 && z.b > z.s ? 0.15 : 0) - (z.s === 2 ? 0.16 : 0); if (n && z.seq[n - 1][0] === "직구") f -= n > 1 && z.seq[n - 2][0] === "직구" ? 0.14 : 0.05; else if (n) f += 0.06;
        const o = p.pit.slice(1).map((k) => [k, PT[k].g === ts.weak ? 1.5 : PT[k].g === ts.strong ? 0.7 : 1]), sm = o.reduce((a, x) => a + x[1], 0) || 1; if (ts.weak === 0) f += 0.06; if (ts.strong === 0) f -= 0.06;
        return [["직구", o.length ? f : 1]].concat(o.map(([k, w]) => [k, (1 - f) * w / sm]));
    }
    function lookMenu(g) {
        const d = pitchDist(g), ts = batTaste(P(curBatter(g))), z = g.pz || { b: 0, s: 0 }, l = [0, 1, 2].map((i) => ({ n: PG[i], i, pr: d.reduce((a, [k, w]) => a + (PT[k].g === i ? w : 0), 0), strong: ts.strong === i, weak: ts.weak === i })).filter((x) => x.pr > 0);
        for (const x of l) x.sc = x.pr * (x.strong ? 1.12 : x.weak ? 0.9 : 1); const mx = Math.max(...l.map((x) => x.sc)); for (const x of l) x.best = x.sc === mx && z.b < 3; l.push({ n: "지켜보기", i: 9, best: z.b === 3 && z.s < 2 }); return l;
    }
    function lookFx(name, look, b) {
        const m = { ball: 1, str: 1, hit: 1, hr: 1, gb: 0.5, wh: 0.45 }; if (!look) return m; const hitG = PG[PT[name].g] === look, ts = batTaste(b), gi = PG.indexOf(look);
        if (hitG) Object.assign(m, { str: gi === ts.strong ? 0.86 : 0.91, hit: gi === ts.strong ? 1.13 : 1.08, hr: gi === ts.strong ? 1.28 : 1.18, gb: 0.46 }); else Object.assign(m, { str: 1.13, hit: 0.86, hr: 0.72, gb: 0.56, wh: 0.6 });
        return m;
    }

    // 한 타석 (plate appearance)
    // ---- 통산 기록 (입단 뒤 누적 = car + 올 시즌 st). 처음 볼 때 나이 · 능력으로 지난 기록을 어림해 채움 ----
    const CAR_K = ["g", "ab", "h", "hr", "rbi", "w", "pk", "sv"];
    const MILES = { hr: [100, 150, 200, 250, 300, 350, 400, 450, 500], h: [500, 1000, 1500, 2000, 2500, 3000], rbi: [500, 1000, 1500], w: [50, 100, 150, 200], pk: [500, 1000, 1500, 2000, 2500], sv: [50, 100, 150, 200, 300] };
    const MILE_KO = { hr: ["홈런", "개"], h: ["안타", "개"], rbi: ["타점", "개"], w: ["승", ""], pk: ["탈삼진", "개"], sv: ["세이브", ""] };
    function seedCar(p) {
        const c = p.car || (p.car = { y: 0 }); if (c.h !== undefined) return c;
        const rnd = (k) => ((p.id * 9301 + k * 49297) % 233280) / 233280, yrs = clamp(p.age - 21, 0, 16) * (p.lvl === 1 ? 0.75 + rnd(1) * 0.2 : 0.2 + rnd(1) * 0.2);
        for (const k of CAR_K) c[k] = 0;
        if (p.pos === "P") { const sp = p.role === "SP" || p.sta >= 58; c.g = Math.round(yrs * (sp ? 26 : 48)); c.w = Math.round(yrs * Math.max(0, (ovr(p) - 42) * (sp ? 0.42 : 0.12))); c.pk = Math.round(yrs * Math.max(15, (p.stf - 25) * (sp ? 3.2 : 1.3))); c.sv = sp ? 0 : Math.round(yrs * Math.max(0, (ovr(p) - 55) * 0.9) * rnd(2)); }
        else { c.g = Math.round(yrs * 118); c.h = Math.round(yrs * Math.max(25, (p.con - 22) * 3.0)); c.ab = Math.round(c.h / 0.272); c.hr = Math.round(yrs * Math.max(0, (p.pow - 34) * 0.62)); c.rbi = Math.round(c.hr * 2.5 + yrs * 28); }
        p.ms = {}; for (const k in MILES) p.ms[k] = MILES[k].filter((v) => v <= c[k] + ((p.st || {})[k] || 0)).pop() || 0;
        return c;
    }
    function carTot(p, k) { const c = seedCar(p); return (c[k] || 0) + ((p.st || {})[k] || 0); }
    function carAdd(p) { const c = seedCar(p); for (const k of CAR_K) c[k] = (c[k] || 0) + ((p.st || {})[k] || 0); }
    // 라이벌 구단 짝 (서울-인천 · 수원-울산 · 대전-청주 · 광주-대구 · 부산-창원)
    const RIVAL = { 0: 1, 1: 0, 2: 8, 8: 2, 3: 9, 9: 3, 4: 5, 5: 4, 6: 7, 7: 6 };
    const rivalOf = (tid) => RIVAL[tid];
    function addMile(text, big) { (S.miles = S.miles || []).unshift({ y: S.year, dn: S.dn, text }); if (S.miles.length > 120) S.miles.length = 120; news("[기록] " + text, big !== false); }
    // 경기 뒤: 통산 기념 기록 · 한 경기 진기록
    function checkMiles(g) {
        const me = S.my, mi = g.h === me ? 1 : 0, ids = new Set(Object.keys(g.box).concat(Object.keys(g.pbox)).map(Number)), got = [];
        for (const id of ids) { const p = P(id); if (!p || p.team !== me) continue; seedCar(p); p.ms = p.ms || {};
            for (const k of p.pos === "P" ? ["w", "pk", "sv"] : ["hr", "h", "rbi"]) { const tot = carTot(p, k), top = MILES[k].filter((v) => v <= tot).pop() || 0;
                if (top > (p.ms[k] || 0)) { p.ms[k] = top; addMile(`${p.name}, 통산 ${top}${MILE_KO[k][0]} 달성`); got.push({ name: p.name, text: `통산 ${top}${MILE_KO[k][0]}` }); } } }
        const oi = 1 - mi, win = g.sc[mi] > g.sc[oi], sp = P(g.side[mi].used[0]), spb = sp && g.pbox[sp.id];
        if (win && g.hits[oi] === 0) { addMile(`${T(me).short}, ${T(g.h === me ? g.a : g.h).short} 상대 노히트 경기${g.side[mi].used.length === 1 && sp ? ` (${sp.name} 완투)` : ""}`); got.push({ name: sp ? sp.name : T(me).short, text: "노히트 경기" }); }
        else if (win && g.sc[oi] === 0 && spb && spb.outs >= 27) { addMile(`${sp.name}, 완봉승 (${spb.k}탈삼진)`); got.push({ name: sp.name, text: "완봉승" }); }
        for (const id of ids) { const p = P(id), b = g.box[id]; if (!p || p.team !== me || !b) continue;
            if (b.hr >= 3) { addMile(`${p.name}, 한 경기 ${b.hr}홈런`); got.push({ name: p.name, text: `한 경기 ${b.hr}홈런` }); }
            else if (b.hr >= 1 && (b.d3 || 0) >= 1 && (b.d2 || 0) >= 1 && b.h - b.hr - (b.d3 || 0) - (b.d2 || 0) >= 1) { addMile(`${p.name}, 사이클링 히트`); got.push({ name: p.name, text: "사이클링 히트" }); }
            else if (b.h >= 5) { addMile(`${p.name}, 한 경기 ${b.h}안타`, false); got.push({ name: p.name, text: `한 경기 ${b.h}안타` }); } }
        for (const x of got.slice(0, 2)) { const ra = jo(x.text, "이라니/라니"); const pr = pick([[`${x.name} ${x.text}! 이 순간을 직접 봤다`, `${x.name} ${x.text}! 이걸 직접 보다니 존나 미쳤다`], [`${x.name} ${x.text} 축하합니다. 오래오래 뛰어 주세요`, `${x.name} ${x.text} 씨발 축하한다. 오래오래 뛰어라`], [`${ra}… ${x.name} 진짜 대단하다`, `${ra}… ${x.name} 미쳤다 진짜 ㅅㅂ`], [`오늘은 ${x.name}의 날. ${x.text} 달성!`, `오늘은 ${x.name}의 날 ㅋㅋ ${x.text} 존나 멋있다`]]); sns("기록", pr[0], pr[1]); }      // [보통 글, 욕설판]
        return got;
    }
    // 시즌이 끝날 때: 구단 역대 시즌 · 단일 시즌 구단 기록 · 역대 우승팀
    function seasonRecords() {
        const me = T(S.my), rank = standings().findIndex((x) => x.t.id === S.my) + 1, mine = Object.values(S.players).filter((p) => p.team === S.my);
        (S.clubHist = S.clubHist || []).push({ y: S.year, w: me.w, l: me.l, d: me.d, rank, champ: S.post && S.post.champ === S.my });
        (S.champs = S.champs || []).push({ y: S.year, team: S.post ? S.post.champ : null });
        const R0 = S.clubRec = S.clubRec || {}, up = (k, label, v, name, low, show) => { if (v === null || !isFinite(v)) return; const c = R0[k]; if (!c || (low ? v < c.v : v > c.v)) R0[k] = { label, v, show: show || String(v), name, y: S.year }; };
        for (const p of mine) { const st = p.st;
            if (p.pos !== "P") { up("hr", "홈런", st.hr, p.name); up("h", "안타", st.h, p.name); up("rbi", "타점", st.rbi, p.name); if (st.pa >= 400) up("avg", "타율", st.h / Math.max(1, st.ab), p.name, false, avg(p)); }
            else { up("w", "승리", st.w, p.name); up("pk", "탈삼진", st.pk, p.name); up("sv", "세이브", st.sv, p.name); if (st.outs >= 400) up("era", "평균자책점", st.er * 27 / st.outs, p.name, true, era(p)); } }
        up("wins", "팀 최다승", me.w, `${S.year} 시즌`);
    }
    // 통산 순위 (현역 + 은퇴한 주요 선수)
    function careerLeaders(k, n) {
        const act = Object.values(S.players).filter((p) => p.team !== null && p.team !== undefined && (k === "w" || k === "pk" || k === "sv" ? p.pos === "P" : p.pos !== "P")).map((p) => ({ name: p.name, team: p.team, v: carTot(p, k) }));
        const old = (S.legends || []).map((x) => ({ name: x.name, team: x.team, v: x[k] || 0, ret: x.y }));
        return act.concat(old).filter((x) => x.v > 0).sort((a, b) => b.v - a.v).slice(0, n || 10);
    }
    // 하이라이트: 내 경기의 타석마다 직전 상태를 적어 두었다가 중요한 장면만 남김 (경기 뒤 3D 로 다시 봄)

    // ---- v0.32 세부 기록 (타구 속도 · 발사각 · 기대 wOBA · 승리 확률) ----
    const HARD = 153, ADV_B = ["es", "bi", "hh", "br", "xw", "xp", "wpa", "lp", "la", "lh", "lhr"], ADV_P = ["pes", "pbi", "phh", "pbr", "pxw", "pbf", "phr", "fo", "fbb", "fk", "pwpa"];
    const add1 = (o, k, v) => { o[k] = (o[k] || 0) + v; };
    const gauss = () => { let a = 0; for (let i = 0; i < 6; i++) a += Math.random(); return (a - 3) / 0.707; };
    // 타구 질: 결과에 맞는 범위 안에서 타자 파워 · 투수 구위로 정함 (경기 결과에는 영향 없음)
    const BIP = { GO: [133, 14, -12, 9], FO: [138, 13, 42, 11], E: [138, 14, 0, 14], "1B": [146, 13, 9, 9], "2B": [156, 9, 17, 6], "3B": [157, 8, 19, 6], HR: [167, 6, 28, 4] };
    function batted(ev, b, p) {
        const d = BIP[ev]; if (!d) return null;
        const v = Math.round(clamp(d[0] + (b.pow - 50) * 0.3 - (p.stf - 50) * 0.12 + gauss() * d[1], ev === "HR" ? 150 : 70, 192));
        let a = Math.round(d[2] + gauss() * d[3]); a = ev === "HR" ? clamp(a, 19, 42) : ev === "GO" ? clamp(a, -50, 9) : ev === "FO" ? clamp(a, 18, 78) : clamp(a, -20, 38);
        return { v, a, hard: v >= HARD, brl: v >= 158 && a >= 24 - Math.min(12, (v - 158) * 0.7) && a <= 32 + Math.min(14, (v - 158) * 0.8) };
    }
    const W = { bb: 0.69, s: 0.89, d: 1.27, t: 1.62, hr: 2.1 };
    const wobaOf = (s) => (s.pa ? (W.bb * s.bb + W.s * (s.h - s.d2 - s.d3 - s.hr) + W.d * s.d2 + W.t * s.d3 + W.hr * s.hr) / s.pa : 0);
    // 승리 확률: 리그 평균 타석 결과로 반 이닝 득점 분포를 구하고, 회 · 초말 · 점수 차별 확률을 뒤에서부터 계산 (두 팀 전력은 같다고 봄)
    let WPT = null;
    function wpTable() {
        if (WPT) return WPT;
        const N = 24, K = 16, nx = [];
        for (let st = 0; st < N; st++) {
            const o = Math.floor(st / 8), a = st & 1, b = (st >> 1) & 1, c = (st >> 2) & 1, L = [], ad = (pr, o2, a2, b2, c2, r) => { if (pr > 0) L.push([pr, o2 >= 3 ? -1 : o2 * 8 + a2 + b2 * 2 + c2 * 4, r]); };
            const pBB = 0.089, pK = 0.187, pHR = 0.021, pH = 0.214, pO = 1 - pBB - pK - pHR - pH;
            ad(pBB, o, 1, a ? 1 : b, a && b ? 1 : c, a && b && c ? 1 : 0); ad(pK, o + 1, a, b, c, 0); ad(pHR, o, 0, 0, 0, 1 + a + b + c);
            ad(pH * 0.05, o, 0, 0, 1, a + b + c); { const q = pH * 0.24; if (a) { ad(q * 0.55, o, 0, 1, 0, 1 + b + c); ad(q * 0.45, o, 0, 1, 1, b + c); } else ad(q, o, 0, 1, 0, b + c); }
            { const q = pH * 0.71; for (const [w, sc] of b ? [[0.65, 1], [0.35, 0]] : [[1, 0]]) { const t3 = b && !sc ? 1 : 0; if (a && !t3) { ad(q * w * 0.35, o, 1, 0, 1, c + sc); ad(q * w * 0.65, o, 1, 1, 0, c + sc); } else ad(q * w, o, 1, a, t3, c + sc); } }
            { let q = pO / 2; if (a && o < 2) { const dp = q * 0.42; q -= dp; if (o === 0) ad(dp, 2, 0, 0, b, c); else ad(dp, 3, 0, 0, 0, 0); } if (o < 2) for (const [w, sc] of c ? [[0.5, 1], [0.5, 0]] : [[1, 0]]) { const c1 = c && !sc ? 1 : 0, b1 = b && c1 ? 1 : 0, c2 = c1 || b ? 1 : 0; ad(q * w, o + 1, a && b1 ? 1 : 0, b1 || a ? 1 : 0, c2, sc); } else ad(q, 3, 0, 0, 0, 0); }
            { const q = pO / 2; if (c && o < 2) { ad(q * 0.55, o + 1, a, b, 0, 1); ad(q * 0.45, o + 1, a, b, c, 0); } else ad(q, o + 1, a, b, c, 0); }
            nx.push(L);
        }
        let D = Array.from({ length: N }, () => new Float64Array(K));
        for (let it = 0; it < 80; it++) { const E2 = Array.from({ length: N }, () => new Float64Array(K)); for (let st = 0; st < N; st++) for (const [pr, to, r] of nx[st]) { if (to < 0) E2[st][Math.min(K - 1, r)] += pr; else for (let k = 0; k < K; k++) E2[st][Math.min(K - 1, k + r)] += pr * D[to][k]; } D = E2; }
        const T0 = [], B0 = [], cl = (d) => Math.max(-20, Math.min(20, d)) + 20;
        const bot = (i, d, st) => { let v = 0; for (let k = 0; k < K; k++) { const e = d + k; v += D[st][k] * (i >= 9 ? (e > 0 ? 1 : e < 0 ? 0 : 0.5) : T0[i + 1][cl(e)]); } return v; };
        const top = (i, d, st) => { let v = 0; for (let k = 0; k < K; k++) { const e = d - k; v += D[st][k] * (i >= 9 && e > 0 ? 1 : B0[i][cl(e)]); } return v; };
        for (let i = 9; i >= 1; i--) { B0[i] = []; T0[i] = []; for (let d = -20; d <= 20; d++) B0[i][d + 20] = i >= 9 && d > 0 ? 1 : bot(i, d, 0); for (let d = -20; d <= 20; d++) T0[i][d + 20] = top(i, d, 0); }
        return (WPT = { top, bot });
    }
    function winProb(g) {      // 홈팀 승리 확률 (무승부는 반)
        const d = g.sc[1] - g.sc[0]; if (g.done) return d > 0 ? 1 : d < 0 ? 0 : 0.5;
        const t = wpTable(), st = g.outs * 8 + (g.bases[0] ? 1 : 0) + (g.bases[1] ? 2 : 0) + (g.bases[2] ? 4 : 0), i = Math.min(9, g.inn);
        return g.top ? t.top(i, d, st) : t.bot(i, d, st);
    }
    const myWP = (g) => (g.h === S.my ? winProb(g) : 1 - winProb(g));
    // 타석 하나를 진행하고 승리 확률 변화(WPA)를 타자 · 투수에게 나눠 적음
    function stepPAx(g, autoPitch) {
        if (g.done) return stepPA1(g, autoPitch);
        if (g.wp === undefined) { g.wp = winProb(g); if (g.rec) g.wpl = [[g.inn, g.top ? 1 : 0, g.wp, "", 0]]; }
        const inn = g.inn, top = g.top, b = curBatter(g), ev = stepPA1(g, autoPitch); if (!ev) return ev;
        const p = g.lastPit, w1 = winProb(g), dh = w1 - g.wp, db = top ? -dh : dh; g.wp = w1;
        if (ev !== "SB" && ev !== "WP" && ev !== "PO") { if (g.box[b]) add1(g.box[b], "wpa", db); if (g.pbox[p]) add1(g.pbox[p], "pwpa", -db); }
        if (g.rec) g.wpl.push([inn, top ? 1 : 0, Math.round(w1 * 1000) / 1000, g.last, Math.round(dh * 1000) / 1000]);
        return ev;
    }
    // 리그 평균 · 선수별 세부 기록
    let advC = null;
    function lgAvg() {
        const key = S.year + "-" + S.dn + "-" + S.phase + "-" + T(S.my).hist.length; if (advC && advC.key === key && advC.S === S) return advC;
        const t = { pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, r: 0 }, f = { fo: 0, fbb: 0, fk: 0, phr: 0 }; let outs = 0, er = 0;
        for (const id in S.players) { const x = S.players[id].st; if (!x) continue; for (const k in t) t[k] += x[k]; for (const k in f) f[k] += x[k] || 0; outs += x.outs; er += x.er; }
        const ip = f.fo / 3, eraL = outs ? er * 27 / outs : 4.5;
        return (advC = { S, key, woba: wobaOf(t) || 0.33, rpa: t.pa ? t.r / t.pa : 0.12, era: eraL, cF: ip ? eraL - (13 * f.phr + 3 * f.fbb - 2 * f.fk) / ip : 3.2, pct: {} });
    }
    const POS_ADJ = { C: 11, SS: 7, "2B": 2.5, "3B": 2.5, CF: 2.5, LF: -7, RF: -7, "1B": -11 };
    function adv(p, st) {      // 세부 기록 묶음. 값이 없으면 null
        const s = st || p.st, L = lgAvg(), n = (v, d) => (d ? v / d : null);
        if (p.pos === "P") {
            const ipn = s.outs / 3, ff = (s.fo || 0) / 3, fip = ff ? (13 * (s.phr || 0) + 3 * (s.fbb || 0) - 2 * (s.fk || 0)) / ff + L.cF : null, rel = s.gp && s.gs / s.gp < 0.5;
            return { ip: ipn, era: n(s.er * 9, ipn), fip, whip: n(s.ph + s.pbb, ipn), k9: n(s.pk * 9, ipn), bb9: n(s.pbb * 9, ipn), hr9: n((s.phr || 0) * 9, ff), ev: n(s.pes || 0, s.pbi), hard: n(s.phh || 0, s.pbi), brl: n(s.pbr || 0, s.pbi), xwoba: n(s.pxw || 0, s.pbf), wpa: s.pwpa || 0,
                war: fip === null ? null : ((L.era + (rel ? 0.35 : 1.05) - fip) * ipn / 9) / 10 };
        }
        const w = wobaOf(s), raa = s.pa ? (w - L.woba) / 1.2 * s.pa : 0, obp = n(s.h + s.bb, s.pa), tb = s.h + s.d2 + 2 * s.d3 + 3 * s.hr;
        return { pa: s.pa, avg: n(s.h, s.ab), obp, slg: n(tb, s.ab), iso: n(tb - s.h, s.ab), babip: n(s.h - s.hr, s.ab - s.so - s.hr), bbp: n(s.bb, s.pa), kp: n(s.so, s.pa), woba: s.pa ? w : null, xwoba: n(s.xw || 0, s.xp), wrc: s.pa ? ((raa / s.pa + L.rpa) / L.rpa) * 100 : null,
            ev: n(s.es || 0, s.bi), hard: n(s.hh || 0, s.bi), brl: n(s.br || 0, s.bi), wpa: s.wpa || 0,
            war: s.pa ? (raa + ((p.def - 50) * 0.45 + (POS_ADJ[p.pos] || 0)) * s.g / 144 + 20 * s.pa / 600) / 10 : null };
    }
    const LOW_GOOD = { kp: 1, era: 1, fip: 1, whip: 1, bb9: 1, hr9: 1 };
    function pctile(p, k) {      // 규정의 절반 이상 뛴 선수들 가운데 백분위 (100 = 가장 좋음)
        const L = lgAvg(), pit = p.pos === "P", ck = (pit ? "P" : "B") + k;
        if (!L.pct[ck]) { const G = Math.max(1, ...S.teams.map((t) => t.w + t.l + t.d)); L.pct[ck] = Object.values(S.players).filter((q) => q.team !== null && (q.pos === "P") === pit && (pit ? q.st.outs >= G * 0.9 : q.st.pa >= G * 1.5)).map((q) => adv(q)[k]).filter((v) => v !== null && isFinite(v)); }
        const a = L.pct[ck], v = adv(p)[k]; if (v === null || a.length < 10) return null;
        const lo = a.filter((x) => x < v).length + a.filter((x) => x === v).length / 2, r = lo / a.length * 100; const bad = pit ? LOW_GOOD[k] || k === "ev" || k === "hard" || k === "brl" || k === "xwoba" : LOW_GOOD[k];
        return Math.round(bad ? 100 - r : r);
    }
    function yearLog() {      // 시즌이 끝날 때 선수마다 한 줄씩 남김 (최근 12시즌)
        for (const id in S.players) { const p = S.players[id], s = p.st; if (!s || (!s.g && !s.gp)) continue; const a = adv(p), r1 = (v, d) => (v === null ? null : Math.round(v * d) / d);
            (p.log = p.log || []).push(p.pos === "P" ? [S.year, p.team, p.age, ovr(p), s.gp, s.outs, s.w, s.l, s.sv, s.er, s.pk, r1(a.fip, 100), r1(a.war, 10)] : [S.year, p.team, p.age, ovr(p), s.g, s.pa, s.ab, s.h, s.hr, s.rbi, r1(ops(p), 1000), r1(a.wrc, 1), r1(a.war, 10)]); if (p.log.length > 12) p.log.shift(); }
    }
    // ---- v0.32 육성 연구소: 최대 4명, 6주 과정. 나이 · 잠재력 · 코치에 따라 결과가 갈림 ----
    const LAB = { con: ["정확한 타격", 0], pow: ["장타력", 0], eye: ["선구안", 0], spd: ["주루", 0], def: ["수비", 0], stf: ["구위", 1], ctl: ["제구", 1], sta: ["체력", 1], pit: ["새 구종", 1] }, LAB_MAX = 4, LAB_DAYS = 42, LAB_COST = 1.5;
    const labOf = (id) => (S.lab || []).find((x) => x.id === id);
    function labOdds(p, k) {      // [크게 성공, 성공, 변화 없음]
        const lv = T(p.team).coach[p.pos === "P" ? "pit" : "bat"].lv, gap = p.pot - ovr(p), cur = k === "pit" ? 40 + (hand(p).pit.length - 2) * 14 : p[k];
        const x = clamp(0.5 + (27 - p.age) * 0.03 + (lv - 50) * 0.006 + clamp(gap, -6, 14) * 0.012 - Math.max(0, cur - 60) * 0.015, 0.08, 0.88);
        return [x * 0.25, x * 0.75, 1 - x];
    }
    function labStart(id, k) {
        const p = P(id), L = (S.lab = S.lab || []); if (!p || p.team !== S.my || !LAB[k] || (LAB[k][1] === 1) !== (p.pos === "P")) return "맡길 수 없는 과정입니다";
        if (p.inj) return "부상 중인 선수는 맡길 수 없습니다"; if (labOf(id)) return "이미 훈련 중입니다"; if (L.length >= LAB_MAX) return `한 번에 ${LAB_MAX}명까지입니다`; if (k === "pit" && hand(p).pit.length >= 6) return "더 배울 구종이 없습니다"; if (T(S.my).money < LAB_COST) return "자금이 모자랍니다";
        T(S.my).money -= LAB_COST; T(S.my).fin.ops = (T(S.my).fin.ops || 0) + LAB_COST; L.push({ id, k, left: LAB_DAYS }); return "";
    }
    function labStop(id) { S.lab = (S.lab || []).filter((x) => x.id !== id); }
    function labDaily() {
        for (const x of (S.lab || []).slice()) {
            const p = P(x.id); if (!p || p.team !== S.my) { labStop(x.id); continue; }
            if (p.inj) continue;                                       // 다치면 멈췄다가 이어서
            p.fat = clamp(p.fat + 0.8, 0, 100); if (--x.left > 0) continue;
            const o = labOdds(p, x.k), r = R(), n = r < o[0] ? 3 : r < o[0] + o[1] ? ri(1, 2) : 0; labStop(x.id); let t = "눈에 띄는 변화는 없었습니다.";
            if (n && x.k === "pit") { const c = PITCH_KO.filter((q) => !hand(p).pit.includes(q)); if (c.length) { const q = pick(c); p.pit.push(q); p.stf = clamp(p.stf + n, 20, 80); t = `${q}을(를) 익혔습니다. 구위 +${n}`.replace("을(를)", jo(q, "을/를").slice(q.length)); } }
            else if (n) { const b = p[x.k]; p[x.k] = clamp(b + n, 20, 80); t = `${LAB[x.k][0]} ${b} → ${p[x.k]}`; }
            mail(1, 2, `육성 결과: ${p.name} (${LAB[x.k][0]}) ${n >= 3 ? "— 크게 성공" : n ? "— 성공" : "— 변화 없음"}`, `${p.name}의 6주 과정이 끝났습니다.\n${t}\n\n코치진 탭에서 다른 선수를 맡길 수 있습니다.`, null);
        }
    }
    // ---- v0.32 트레이드: 구단마다 처지와 약한 자리가 달라 같은 선수도 값을 다르게 봄 ----
    let tmC = null; const DIFF = [["쉬움", 1, 0.1], ["보통", 1.08, 0], ["어려움", 1.2, -0.1]], diffOf = () => DIFF[S.opt.diff === undefined ? 1 : S.opt.diff];
    const slotOf = (p) => (p.pos === "P" ? (p.role === "SP" ? "SP" : "RP") : p.pos);
    function teamView() {
        const key = S.year + "-" + S.dn + "-" + S.phase; if (tmC && tmC.key === key && tmC.S === S) return tmC;
        const slots = ["SP", "RP"].concat(POS_F), val = S.teams.map((t) => { const o = {}; for (const k of slots) { const a = t.roster.map(P).filter((p) => slotOf(p) === k).map(ovr).sort((x, y) => y - x).slice(0, k === "SP" ? 5 : k === "RP" ? 6 : 1); o[k] = a.length ? a.reduce((x, y) => x + y, 0) / a.length : 30; } return o; });
        const mean = {}; for (const k of slots) mean[k] = val.reduce((x, o) => x + o[k], 0) / val.length;
        const pow = val.map((o) => slots.reduce((x, k) => x + (o[k] - mean[k]) * (k === "SP" ? 3 : 1), 0)), rank = pow.map((v) => pow.filter((x) => x > v).length);
        return (tmC = { S, key, need: val.map((o) => { const d = {}; for (const k of slots) d[k] = o[k] - mean[k]; return d; }), mode: S.teams.map((t, i) => { const n = t.w + t.l; if (n < 40) return rank[i] < 3 ? "win" : rank[i] > 6 ? "young" : "mid"; const q = t.w / n; return q >= 0.53 ? "win" : q <= 0.46 ? "young" : "mid"; }) });
    }
    const MODE_KO = { win: "우승 도전", mid: "중위권 유지", young: "젊은 팀 만들기" }, SLOT_KO = (k) => (k === "SP" ? "선발" : k === "RP" ? "불펜" : POS_KO[k]);
    function teamInfo(tid) { const v = teamView(), d = v.need[tid], e = Object.entries(d).sort((a, b) => a[1] - b[1]); return { mode: v.mode[tid], ko: MODE_KO[v.mode[tid]], weak: e.filter((x) => x[1] < -3).slice(0, 3).map((x) => SLOT_KO(x[0])), strong: e.filter((x) => x[1] > 3).slice(-3).reverse().map((x) => SLOT_KO(x[0])) }; }
    function tvalFor(p, tid) {      // tid 구단이 보는 가치
        const v = teamView(), m = v.mode[tid], d = v.need[tid][slotOf(p)] || 0; let x = 1;
        if (m === "young") x *= p.age <= 25 ? 1.2 : p.age >= 30 ? 0.75 : 1; else if (m === "win") x *= p.age >= 27 && ovr(p) >= 55 ? 1.1 : p.age <= 22 ? 0.85 : 1;
        return tval(p) * clamp(x * (p.team !== tid && d < -3 ? 1.12 : d > 3 ? 0.92 : 1), 0.82, 1.28);      // 처지가 달라도 헐값에는 내놓지 않음
    }
    function shopAround(id) {      // 내 선수 한 명을 내놓고 모든 구단의 제안을 받음
        const p = P(id), out = []; if (!p || p.team !== S.my || !tradeOpen()) return out;
        for (const t of S.teams) { if (t.id === S.my) continue; const c = t.roster.map(P).filter((q) => !q.inj && tradeEval([id], [q.id]).ok).sort((a, b) => tval(b) - tval(a))[0]; if (c) out.push({ tid: t.id, get: c.id, v: tval(c) }); }
        return out.sort((a, b) => b.v - a.v);
    }
    function aiOffer() {      // 다른 구단이 먼저 제안 (약한 자리를 메우려고)
        const ts = S.teams.filter((t) => t.id !== S.my), t = pick(ts), d = teamView().need[t.id];
        const want = T(S.my).roster.map(P).filter((p) => p.lvl === 1 && !p.inj && !p.fgn && d[slotOf(p)] < -2).sort((a, b) => tvalFor(b, t.id) - tvalFor(a, t.id)).slice(0, 6); if (!want.length) return false;
        const p = pick(want), c = t.roster.map(P).filter((q) => !q.inj && !q.fgn && tradeEval([p.id], [q.id]).ok).sort((a, b) => tval(b) - tval(a))[0]; if (!c || tval(c) < tval(p) * 0.7) return false;
        const L = (q) => `${q.name} (${SLOT_KO(slotOf(q))}, ${q.age}세, 종합 ${scoutRange(q, ovr(q))}, ${q.sal}억 · ${q.yrs}년)`, i = teamInfo(t.id);
        mail(4, 2, `트레이드 제안: ${t.short}`, `${t.short}에서 먼저 제안이 왔습니다.\n\n보낼 선수: ${L(p)}\n받을 선수: ${L(c)}\n\n${t.short} 상황: ${i.ko}${i.weak.length ? ` · 약한 자리 ${i.weak.join(", ")}` : ""}`, [{ label: "받아들이기", k: "aitrade", v: { give: p.id, get: c.id } }, { label: "거절", k: "keep", v: {} }], { rec: 1 }); return true;
    }
    function stepPA1(g, autoPitch) {
        if (!g.rec || g.done) return stepPA0(g, autoPitch);
        const before = { bases: g.bases.slice(), outs: g.outs, sc: g.sc.slice(), inn: g.inn, top: g.top }, r0 = {}; for (const id in g.box) r0[id] = g.box[id].r;
        const bat = curBatter(g), hl = g.hl, lg = g.log, wl = g.wpl; g.hl = undefined; g.wpl = undefined; g.log = []; const snap = JSON.stringify(g); g.hl = hl; g.log = lg; g.wpl = wl;
        const ev = stepPA0(g, autoPitch); if (!ev) return ev;
        const scored = Object.keys(g.box).filter((id) => g.box[id].r > (r0[id] || 0)).map(Number), runs = scored.length;
        let txt = g.last.split(" — ")[1] || g.last; if (ev === "HR") txt = txt.replace(/ · \d+점/, "");
        const mine = (g.top ? g.a : g.h) === S.my, mi = g.h === S.my ? 1 : 0, d0 = before.sc[mi] - before.sc[1 - mi], d1 = g.sc[mi] - g.sc[1 - mi];
        let sc = 0;
        if (mine && runs) { sc = 30 + runs * 8 + (ev === "HR" ? 30 : 0); if (d0 <= 0 && d1 > 0) sc += 35; else if (d0 < 0 && d1 === 0) sc += 20; if (g.done && d1 > 0) sc += 60; if (before.inn >= 7) sc += 10; }
        else if (!mine && ev === "K" && before.outs === 2 && (before.bases[1] || before.bases[2]) && d0 >= 0 && d0 <= 2) sc = 28 + (before.inn >= 7 ? 15 : 0);      // 위기를 삼진으로 막음
        else if (!mine && g.done && d1 > 0 && d1 <= 3) sc = 40;                                                                                  // 승리를 지킨 마지막 아웃
        if (sc) { hl.push({ sc, snap, info: { x: g.x || {}, ev, txt, before, after: { bases: g.bases.slice(), outs: g.outs, sc: g.sc.slice(), inn: g.inn, top: g.top }, scored, runs, done: g.done, batId: bat },
            cap: `${before.inn}회${before.top ? "초" : "말"} · ${P(bat) ? P(bat).name : ""} ${txt}${runs && ev !== "HR" ? "" : ""}` });
            if (hl.length > 6) { const low = hl.reduce((m, x, i) => (x.sc < hl[m].sc ? i : m), 0); hl.splice(low, 1); } }
        return ev;
    }
    function stepPA0(g, autoPitch) {
        if (g.done) return null;
        g.x = {}; if ((g.tac === "bunt" || g.tac === "hitrun") && !g.force) g.pz = null; if (g.dtac === "ibb") { g.pz = null; g.force = null; } else if (g.pz && !g.miscOnly) { if (g.pz.bat !== curBatter(g)) { g.pz = null; g.force = null; } else if (!g.force) pitchFinish(g); }
        const fo = g.miscOnly ? null : g.force;
        const bs = batSide(g), ps = 1 - bs;
        const ptid = ps === 1 ? g.h : g.a;
        if (!fo && (autoPitch !== false || ptid !== S.my)) { const s = pitchSuggest(g); if (s) changePitcher(g, s.id); else if ((g.pbox[curPitcher(g)].shk || 0) >= 3 && (g.bases[0] || g.bases[1] || g.bases[2])) moundVisit(g); }
        const sd = g.side[bs];
        const btid = bs === 1 ? g.h : g.a;
        // AI 작전 (도루 · 번트)
        if (btid !== S.my && !g.tac && !g.force) {
            const r1 = g.bases[0] && P(g.bases[0]);
            const diff = Math.abs(g.sc[0] - g.sc[1]);
            if (r1 && !g.bases[1] && g.outs < 2 && r1.spd >= 65 && R() < 0.12) g.tac = "steal";
            else if (r1 && !g.bases[1] && g.outs === 0 && g.inn >= 7 && diff <= 1 && batVal(P(curBatter(g))) < 50 && R() < 0.4) g.tac = "bunt";
            else if (r1 && !g.bases[1] && g.outs < 2 && r1.spd >= 55 && R() < 0.05) g.tac = "hitrun";
            else if (g.bases[1] && !g.bases[2] && g.outs < 2 && P(g.bases[1]).spd >= 72 && R() < 0.05) g.tac = "steal";
        }
        if (g.rec && ptid !== S.my && g.inn >= 8 && !g.aiSub && !fo && g.sc[ps] > g.sc[bs]) { g.aiSub = true; const c = subCand(g, ps)[0]; if (c && c.d - c.d0 >= 10) fieldSub(g, c.pos, c.id); }      // 상대도 앞선 8회부터 대수비
        if (g.tac === "steal") { g.tac = null; if ((g.bases[0] && !g.bases[1]) || (g.bases[1] && !g.bases[2])) return stealTry(g); }
        if (g.tac === "bunt" && !((g.bases[0] || g.bases[1]) && g.outs < 2)) g.tac = null;   // 번트 조건이 안 되면 취소
        const b = P(curBatter(g)), p = P(curPitcher(g)); g.lastPit = p.id; g.bip = null;
        const pb = g.pbox[p.id], bb = g.box[b.id];
        if ((g.bases[0] || g.bases[1] || g.bases[2]) && !g.noMisc && !fo) {
            const x = R(), pWP = clamp(0.010 + (50 - p.ctl) * 0.0003, 0.003, 0.03), pPO = g.bases[0] && !g.bases[1] ? 0.004 : 0;
            if (x < pWP) {            // 폭투: 주자가 한 베이스씩
                const B0 = g.bases; let runs = 0; if (B0[2]) { runs++; if (g.box[B0[2]]) g.box[B0[2]].r++; B0[2] = 0; } if (B0[1]) { B0[2] = B0[1]; B0[1] = 0; } if (B0[0]) { B0[1] = B0[0]; B0[0] = 0; }
                pb.pc++; g.pc[p.id] = pb.pc; pb.er += runs; pb.wp = (pb.wp || 0) + 1; g.sc[bs] += runs; g.lines[bs][g.lines[bs].length - 1] += runs;
                g.log.push(`${g.inn}회${g.top ? "초" : "말"} ${p.name}: 폭투${runs ? ` (+${runs})` : ""}`); g.last = `${p.name} — 폭투${runs ? ` · ${runs}점` : ""}`; g.lastEv = "WP"; g.noMisc = true;
                if (!g.top && g.inn >= 9 && g.sc[1] > g.sc[0]) { endGame(g); g.last += " · 끝내기!"; }
                return "WP";
            }
            if (x < pWP + pPO) {      // 견제사: 1루 주자 아웃
                const rn = P(g.bases[0]); g.bases[0] = 0; g.outs++; pb.outs++; pb.pc++; g.pc[p.id] = pb.pc;
                g.log.push(`${g.inn}회${g.top ? "초" : "말"} ${rn.name}: 견제사`); g.last = `${rn.name} — 견제사`; g.lastEv = "PO"; g.noMisc = true;
                if (g.outs >= 3) halfEnd(g);
                return "PO";
            }
        }
        if (g.tac === "hitrun" && !(g.bases[0] && !g.bases[1] && g.outs < 2)) g.tac = null;
        if (g.miscOnly && g.tac !== "bunt" && g.tac !== "hitrun") { g.noMisc = true; return null; }
        g.noMisc = false; g.pz = null; g.force = null;
        let { D, pK, pBB, pHR, pH } = paProb(g, b, p, ps);
        const hnr = g.tac === "hitrun"; if (hnr) { g.tac = null; g.x.hnr = true; pK = Math.max(0.05, pK - 0.035); pBB = Math.max(0.02, pBB - 0.035); pHR *= 0.75; pH += 0.014; }      // 치고 달리기: 무조건 맞히려 함
        const deep = (ptid === S.my && g.rec && (g.plan || {}).pos === "deep") ? 0.6 : 1, xb = (x) => (x < (0.03 + b.spd * 0.0004) * deep ? "3B" : x < (0.24 + b.pow * 0.001) * deep ? "2B" : "1B");
        let pcs = Math.max(1, 3 + Math.floor(R() * 3) + (D.pc && R() < Math.abs(D.pc) ? Math.sign(D.pc) : 0)); g.lastPcs = pcs;      // v0.26: 경기 전체 보기에서 공 하나하나를 보여 줄 때 씀
        // 희생번트
        if (g.tac === "bunt") {
            g.tac = null;
            const B0 = g.bases; bb.pa++; pb.pc += 3; g.pc[p.id] = pb.pc; g.lastPcs = 3;
            let txt, sqz = 0;
            if ((B0[0] || B0[1]) && g.outs < 2 && R() < 0.62 + (b.con - 50) * 0.006) {
                if (B0[1] && B0[2]) { if (g.box[B0[2]]) g.box[B0[2]].r++; B0[2] = 0; sqz = 1; }      // v0.37 앞이 막혀 있으면 3루 주자가 홈으로 (스퀴즈)
                if (B0[1] && !B0[2]) { B0[2] = B0[1]; B0[1] = 0; }
                if (B0[0] && !B0[1]) { B0[1] = B0[0]; B0[0] = 0; }
                txt = sqz ? "스퀴즈 번트 성공" : "희생번트 성공"; if (sqz) { bb.rbi++; pb.er++; g.sc[batSide(g)]++; g.lines[batSide(g)][g.lines[batSide(g)].length - 1]++; } cnt(g, "bunt", batSide(g));
            } else {      // 실패: 가장 앞선 주자가 아웃, 타자는 1루
                bb.ab++;
                if (B0[1] && B0[0]) { B0[1] = B0[0]; }          // 2루 주자 아웃, 1루 주자 → 2루
                else if (B0[1]) { B0[1] = 0; }                  // 2루 주자 아웃
                B0[0] = b.id; txt = "번트 실패 (선행 주자 아웃)"; pb.row = 0;
            }
            g.outs++; pb.outs++; sd.bi++;
            g.log.push(`${g.inn}회${g.top ? "초" : "말"} ${b.name}: ${txt}${sqz ? " (+1)" : ""}`); g.last = `${b.name} — ${txt}${sqz ? " · 1점" : ""}`; g.lastEv = "BUNT";
            if (sqz && !g.top && g.inn >= 9 && g.sc[1] > g.sc[0]) { endGame(g); g.last += " · 끝내기!"; return "BUNT"; }
            if (g.outs >= 3) halfEnd(g);
            return "BUNT";
        }
        const ibb = g.dtac === "ibb", inf = g.dtac === "inf" && g.bases[2] && g.outs < 2; if (g.dtac === "ibb" || g.dtac === "inf") g.dtac = null;      // 수비 작전은 한 타석만
        const r = R(); let ev;
        if (ibb) { ev = "BB"; pcs = 4; g.lastPcs = 0; }
        else if (fo) { ev = fo.ev; pcs = fo.n; g.lastPcs = 0; if (ev === "H") ev = xb(R()); else if ((ev === "GO" || ev === "FO") && R() < clamp(0.016 - (g.side[ps].def || 0) * 0.0004, 0.004, 0.035)) ev = "E"; }      // 감독이 구종을 고른 타석
        else if (r < pBB) { ev = "BB"; pcs += 2; }
        else if (r < pBB + pK) ev = "K";
        else if (r < pBB + pK + pHR) ev = "HR";
        else if (r < pBB + pK + pHR + pH + (inf ? 0.025 : 0)) ev = xb(R());
        else { ev = R() < 0.5 ? "GO" : "FO"; if (R() < clamp(0.016 - (g.side[ps].def || 0) * 0.0004, 0.004, 0.035)) ev = "E"; }      // 실책: 수비력이 낮을수록 잦음
        // v0.36 몸에 맞는 볼 · 낫아웃 · 내야안타 · 접전 판정
        if (ev === "BB" && !ibb && !fo && R() < 0.09) { ev = "HBP"; pcs = Math.max(1, pcs - 3); g.lastPcs = pcs; }
        else if (ev === "K" && !hnr && (!g.bases[0] || g.outs === 2) && R() < 0.025) { ev = "KD"; g.x.safe = R() < 0.3; }
        else if (ev === "1B" && !hnr && R() < 0.10) { g.x.infh = true; if (!judge(g, "first", true, 0.6)) { ev = "GO"; g.x.infh = false; g.x.solo = true; } }
        else if (ev === "GO" && !hnr && !g.bases[0] && R() < 0.10 && judge(g, "first", false, 0.6)) { ev = "1B"; g.x.infh = true; }
        // 호수비: 아웃 가운데 일부를 그 자리 수비수의 능력에 따라 다이빙 · 담장 앞 포구로 보여 줌 (안타 확률에는 이미 팀 수비력이 들어 있음)
        if ((ev === "FO" || ev === "GO") && g.rec) { const x = R(), pos = ev === "GO" ? ["SS", "2B", "3B"][Math.floor(R() * 3)] : ["LF", "CF", "RF"][Math.floor(R() * 3)], f = g.side[ps].lu.find((q) => q.pos === pos), df = f ? P(f.id).def : 50, pr = clamp(0.05 + (df - 50) * 0.002, 0.01, 0.12); if (f && x < pr) g.x.fine = { k: "dive", pos, id: f.id }; else if (f && ev === "FO" && x < pr + 0.05) g.x.fine = { k: "wall", pos, id: f.id }; }
        pb.pc += pcs; g.pc[p.id] = pb.pc; if (!ibb && !fo && ev === "BB") g.lastPcs = pcs;
        bb.pa++;
        {      // v0.32 세부 기록 (결과에는 영향 없음)
            const q = g.bip = batted(ev, b, p);
            if (q) { add1(bb, "es", q.v); add1(bb, "bi", 1); add1(pb, "es", q.v); add1(pb, "bi", 1); if (q.hard) { add1(bb, "hh", 1); add1(pb, "hh", 1); } if (q.brl) { add1(bb, "br", 1); add1(pb, "br", 1); } }
            if (!ibb) { const p3 = 0.03 + b.spd * 0.0004, x = pBB * W.bb + pHR * W.hr + pH * (p3 * W.t + (0.24 + b.pow * 0.001 - p3) * W.d + (0.76 - b.pow * 0.001) * W.s); add1(bb, "xw", x); add1(bb, "xp", 1); add1(pb, "xw", x); add1(pb, "bf", 1); }
            if (ev === "HR") add1(pb, "hr", 1);
            if (hand(p).thr === "L") { add1(bb, "lp", 1); if (ev !== "BB" && ev !== "HBP") add1(bb, "la", 1); if (ev === "HR" || ev === "1B" || ev === "2B" || ev === "3B") add1(bb, "lh", 1); if (ev === "HR") add1(bb, "lhr", 1); }
        }
        const onB = ev !== "K" && ev !== "GO" && ev !== "FO" && !(ev === "KD" && !g.x.safe); if (!ibb) pb.shk = clamp((pb.shk || 0) + (onB ? 1 : -1), 0, 3); pb.row = onB ? 0 : (pb.row || 0) + 1;      // 흔들림 · 연속 범타 수
        (g.pas = g.pas || {})[b.id] = ((g.pas[b.id] || []).concat(ibb ? "IBB" : ev)).slice(-6);      // 그 타자의 오늘 타석 결과 (해설이 씀)
        let runs = 0, outsAdd = 0, txt = "";
        const scoreR = (id) => { if (ev !== "HR" && !g.top && g.inn >= 9 && g.sc[1] + runs > g.sc[0]) return;      /* v0.35 끝내기는 이기는 점수까지만 (홈런은 모두) */ runs++; if (id && g.box[id]) g.box[id].r++; };
        const B = g.bases;
        const tagOut = (id, from, to, t) => { if (!g.top && g.inn >= 9 && g.sc[1] + runs > g.sc[0]) return;      /* 이미 끝내기 */ outsAdd++; g.x.tag = { id, from, to }; tagTx = t; }; let tagTx = "";
        if (ev === "BB" || ev === "HBP" || (ev === "KD" && g.x.safe)) {
            if (ev === "BB") { bb.bb++; pb.bb++; } else if (ev === "HBP") add1(bb, "hbp", 1); else { bb.ab++; bb.so++; pb.k++; }
            if (B[0]) { if (B[1]) { if (B[2]) scoreR(B[2]); B[2] = B[1]; } B[1] = B[0]; }
            B[0] = b.id; txt = ev === "HBP" ? "몸에 맞는 볼" : ev === "KD" ? "낫아웃 · 1루 출루" : ibb ? "고의사구" : "볼넷"; if (ibb) cnt(g, "ibb", 1 - batSide(g));
        } else if (ev === "K" || ev === "KD") { bb.ab++; bb.so++; pb.k++; outsAdd = 1; txt = ev === "KD" ? "낫아웃 · 1루 송구 아웃" : "삼진";
            if (hnr) { const rn = P(B[0]); if (judge(g, "steal", R() < clamp(0.42 + (rn.spd - 50) * 0.012, 0.15, 0.85), 0.25)) { B[1] = B[0]; B[0] = 0; g.x.adv = true; txt = "삼진 · 주자는 2루 세이프"; } else { tagOut(B[0], 0, 2, "주자도 2루 태그아웃"); B[0] = 0; } } }
        else if (ev === "HR") {
            bb.ab++; bb.h++; bb.hr++; pb.h++; g.hits[bs]++;
            for (let k = 2; k >= 0; k--) if (B[k]) { scoreR(B[k]); B[k] = 0; }
            scoreR(b.id); txt = runs === 4 ? "만루 홈런!" : `${runs}점 홈런!`;
        } else if (ev === "1B" || ev === "2B" || ev === "3B") {
            bb.ab++; bb.h++; pb.h++; g.hits[bs]++;
            if (ev === "3B") { for (let k = 2; k >= 0; k--) if (B[k]) { scoreR(B[k]); B[k] = 0; } B[2] = b.id; txt = "3루타"; bb.d3++; }
            else if (ev === "2B") {
                if (B[2]) { scoreR(B[2]); B[2] = 0; } if (B[1]) { scoreR(B[1]); B[1] = 0; }
                if (B[0]) { const h = hnr ? "score" : tryHome(g, B[0], 0.35 + P(B[0]).spd * 0.004); if (h === "score") scoreR(B[0]); else if (h === "out") tagOut(B[0], 0, 4, "홈 태그아웃"); else B[2] = B[0]; B[0] = 0; }
                B[1] = b.id; txt = "2루타"; bb.d2++;
            } else {
                if (B[2] && !(g.x.infh && g.outs < 2 && !(B[0] && B[1]) && R() < 0.6)) { scoreR(B[2]); B[2] = 0; }
                if (g.x.infh) { if (B[1] && !B[2]) { B[2] = B[1]; B[1] = 0; } }
                else if (B[1]) { const h = tryHome(g, B[1], 0.45 + P(B[1]).spd * 0.004); if (h === "score") scoreR(B[1]); else if (h === "out") tagOut(B[1], 1, 4, "홈 태그아웃"); else B[2] = B[1]; B[1] = 0; }
                if (B[0]) { if (!B[2] && !g.x.infh && (hnr || R() < 0.2 + P(B[0]).spd * 0.003)) B[2] = B[0]; else B[1] = B[0]; B[0] = 0; }
                B[0] = b.id; txt = g.x.infh ? "내야안타" : "안타";
            }
        } else if (ev === "E") {      // 실책으로 출루: 주자는 한 베이스씩. 자책점으로 세지 않음
            bb.ab++; g.err[ps]++;
            if (B[2]) { scoreR(B[2]); B[2] = 0; } if (B[1]) { B[2] = B[1]; B[1] = 0; } if (B[0]) { B[1] = B[0]; B[0] = 0; }
            B[0] = b.id; txt = "수비 실책으로 출루"; pb.er -= runs;
        } else if (ev === "GO") {
            bb.ab++;
            if (B[0] && g.outs < 2 && !hnr && !g.x.solo && R() < 0.42) { outsAdd = 2; B[0] = 0; txt = "병살타"; cnt(g, "dp", batSide(g)); if (g.outs + 2 < 3) { if (B[2]) { scoreR(B[2]); B[2] = 0; } if (B[1]) { B[2] = B[1]; B[1] = 0; } } }
            else { outsAdd = 1; txt = "땅볼 아웃"; if (g.outs < 2) { if (B[2] && R() < (inf ? 0.12 : 0.5)) { scoreR(B[2]); B[2] = 0; } if (B[1] && !B[2]) { B[2] = B[1]; B[1] = 0; } if (B[0] && !B[1]) { B[1] = B[0]; B[0] = 0; } } }
        } else {
            bb.ab++; outsAdd = 1; txt = "뜬공 아웃";
            if (hnr && R() < 0.12) { tagOut(B[0], 0, 1, "1루 주자도 귀루 실패"); B[0] = 0; }
            else if (B[2] && g.outs < 2 && !(g.x.fine && g.x.fine.k === "dive")) { const h = tryHome(g, B[2], 0.41 + P(B[2]).spd * 0.0028); if (h === "score") { scoreR(B[2]); B[2] = 0; txt = "희생플라이"; bb.ab--; if (hand(p).thr === "L") bb.la--; } else if (h === "out") { tagOut(B[2], 2, 4, "홈 태그아웃"); B[2] = 0; } }
        }
        if (tagTx) txt += ` · ${tagTx}`; if (g.x.fine && !/병살|희생/.test(txt)) txt = `${g.x.fine.k === "dive" ? (ev === "GO" ? "다이빙 호수비" : "다이빙 캐치") : "담장 앞 포구"}! ${txt}`;
        if ((runs && ev !== "GO" && ev !== "E" && ev !== "KD") || (ev === "GO" && runs && outsAdd === 1)) bb.rbi += runs;
        if (txt === "병살타") { /* 병살 중 득점은 타점 없음 */ }
        pb.outs += outsAdd; pb.er += runs;
        g.outs += outsAdd; g.sc[bs] += runs; g.lines[bs][g.lines[bs].length - 1] += runs;
        const line = `${g.inn}회${g.top ? "초" : "말"} ${b.name}: ${txt}${runs ? ` (+${runs})` : ""}${g.bip ? ` · ${g.bip.v}km/h` : ""}`;
        g.log.push(line); g.last = `${b.name} — ${txt}${runs ? ` · ${runs}점` : ""}`;
        g.lastEv = ev;
        sd.bi++;
        // 끝내기
        if (!g.top && g.inn >= 9 && g.sc[1] > g.sc[0]) { endGame(g); g.last += " · 끝내기!"; return ev; }
        if (g.outs >= 3) halfEnd(g);
        return ev;
    }
    // 도루 시도
    function stealTry(g) {
        const B = g.bases, fr = B[0] && !B[1] ? 0 : B[1] && !B[2] ? 1 : -1; if (fr < 0) return null;      // v0.36 3루 도루: 포수가 던지기 가까워 조금 더 어려움
        const rn = P(B[fr]), c = g.side[1 - batSide(g)].lu.find((x) => x.pos === "C"), cat = c ? P(c.id) : null; g.x = { steal: fr };
        const ok = judge(g, "steal", R() < clamp(0.45 - fr * 0.07 + (rn.spd - 50) * 0.012 - ((cat ? cat.def : 50) - 50) * 0.006, 0.15, 0.92), 0.25), w = fr ? "3루 " : "";
        let txt;
        if (ok) { B[fr + 1] = B[fr]; B[fr] = 0; txt = w + "도루 성공"; cnt(g, "sb", batSide(g)); if (fr && B[0]) { B[1] = B[0]; B[0] = 0; txt = "이중 도루 성공"; } } else { g.x.tag = { id: B[fr], from: fr, to: fr + 2 }; B[fr] = 0; g.outs++; g.pbox[curPitcher(g)].outs++; txt = w + "도루 실패"; cnt(g, "cs", batSide(g)); if (fr && B[0]) { B[1] = B[0]; B[0] = 0; } }
        g.log.push(`${g.inn}회${g.top ? "초" : "말"} ${rn.name}: ${txt}`); g.last = `${rn.name} — ${txt}`; g.lastEv = "SB";
        if (g.outs >= 3) halfEnd(g);
        return "SB";
    }
    // 경기 중 사건 세기 (편 0 = 원정, 1 = 홈)
    function cnt(g, k, side) { g.cnt = g.cnt || {}; (g.cnt[k] = g.cnt[k] || [0, 0])[side]++; }
    // 대타
    function benchFor(g) {
        const bs = batSide(g), tid = bs === 1 ? g.h : g.a, sd = g.side[bs];
        const inLu = new Set(sd.lu.map((x) => x.id)); g.gone = g.gone || [];
        return lvl1(tid).map(P).filter((p) => canPlay(p) && !inLu.has(p.id) && !g.gone.includes(p.id)).sort((a, b) => batVal(b) - batVal(a));
    }
    function pinchHit(g, id) {
        const sd = g.side[batSide(g)], slot = sd.bi % 9, old = sd.lu[slot].id;
        if (!P(id)) return;
        g.gone = g.gone || []; g.gone.push(old);
        if (g.pz) g.pz.bat = id; sd.lu[slot] = { id, pos: sd.lu[slot].pos }; sd.def = teamDef(sd.lu);      // v0.29: 바뀐 선수의 수비력을 반영 (전에는 처음 라인업 값 그대로였음)
        if (!g.box[id]) g.box[id] = { pa: 0, ab: 0, h: 0, d2: 0, d3: 0, hr: 0, bb: 0, so: 0, rbi: 0, r: 0 };
        g.log.push(`🔄 대타: ${P(old).name} → ${P(id).name}`); g.last = `대타 — ${P(id).name}`;
        cnt(g, "pinch", batSide(g)); g.pinchNew = { id, old, side: batSide(g), pa: (g.box[id] || {}).pa || 0 };      // 해설 · 기사가 쓰는 대타 기록
    }
    function halfEnd(g) {
        g.outs = 0; g.bases = [0, 0, 0]; g.tac = null; g.dtac = null; g.pz = null; g.force = null;
        const cap = g.post ? 15 : 12;
        if (g.top) {
            if (g.inn >= 9 && g.sc[1] > g.sc[0]) { endGame(g); return; }
            g.top = false; g.lines[1].push(0);
        } else {
            if (g.inn >= 9 && g.sc[0] !== g.sc[1]) { endGame(g); return; }
            if (g.inn >= cap && !g.post) { g.tie = true; endGame(g); return; }
            g.inn++; g.top = true; g.lines[0].push(0);
        }
        if (g.post && g.inn > cap) { const sd = g.side[batSide(g)]; g.bases = [sd.lu[(sd.bi + 8) % 9].id, sd.lu[(sd.bi + 7) % 9].id, 0]; if (g.top) g.log.push(`${g.inn}회 승부치기 — 무사 1, 2루에서 시작`); }      // v0.29: 전에는 15회가 끝나면 홈팀에 1점을 그냥 줬음
    }
    function endGame(g) { g.done = true; }
    function simToEnd(g) { let n = 0; while (!g.done && n++ < 400) stepPA(g); if (!g.done) { g.tie = true; g.done = true; } }

    // 경기 결과를 기록 (통계 · 순위 · 피로 · 부상)
    function commitMatch(g, entry) {
        const H = T(g.h), A = T(g.a);
        const hs = g.sc[1], as = g.sc[0];
        if (!g.post) {
            H.rs += hs; H.ra += as; A.rs += as; A.ra += hs;
            if (g.tie || hs === as) { H.d++; A.d++; H.hist.push("D"); A.hist.push("D"); }
            else if (hs > as) { H.w++; A.l++; H.hist.push("W"); A.hist.push("L"); }
            else { A.w++; H.l++; A.hist.push("W"); H.hist.push("L"); }
        }
        // 타자 기록 · 피로
        for (const id in g.box) {
            const p = P(id), b = g.box[id]; if (!p) continue;
            if (!g.post) { const s = p.st; s.g++; s.pa += b.pa; s.ab += b.ab; s.h += b.h; s.d2 += b.d2; s.d3 += b.d3; s.hr += b.hr; s.bb += b.bb; s.so += b.so; s.rbi += b.rbi; s.r += b.r; for (const k of ADV_B) if (b[k]) s[k] = Math.round(((s[k] || 0) + b[k]) * 1000) / 1000; }
            p.fat = clamp(p.fat + 4 + R() * 4 + (p.age >= 33 ? 1.5 : 0) + (p.pos === "C" ? 1.5 : 0), 0, 100); p.pd = S.dn;   // 포수 · 노장은 더 빨리 지침
            injuryRoll(p, 1);
        }
        // 투수 기록 · 승패
        const winSide = g.tie || hs === as ? -1 : hs > as ? 1 : 0;
        for (let sd = 0; sd < 2; sd++) {
            const side = g.side[sd];
            for (const id of side.used) {
                const p = P(id), pb = g.pbox[id]; if (!p || !pb) continue;
                if (!g.post) { const s = p.st; s.gp++; s.outs += pb.outs; s.er += pb.er; s.ph += pb.h; s.pbb += pb.bb; s.pk += pb.k; if (id === side.used[0]) s.gs++; const M = { pes: pb.es, pbi: pb.bi, phh: pb.hh, pbr: pb.br, pxw: pb.xw, pbf: pb.bf, phr: pb.hr, fo: pb.outs, fbb: pb.bb, fk: pb.k, pwpa: pb.pwpa }; for (const k of ADV_P) if (M[k]) s[k] = Math.round(((s[k] || 0) + M[k]) * 1000) / 1000; }
                p.fat = clamp(p.fat + pb.pc * (p.role === "SP" ? 0.6 : 1.4), 0, 100);
                p.app.push(S.dn); if (p.app.length > 6) p.app.shift();
                if (id === side.used[0]) p.lastStart = S.dn;
                injuryRoll(p, pb.pc > 100 ? 1.6 : 1);
            }
            if (!g.post && winSide >= 0) {
                const won = winSide === sd;
                const st = side.used[0];
                let dec;
                if (won) dec = g.pbox[st].outs >= 15 ? st : side.used.slice(1).sort((a, b) => g.pbox[b].outs - g.pbox[a].outs)[0] || st;
                else dec = side.used.slice().sort((a, b) => g.pbox[b].er - g.pbox[a].er)[0];
                if (won) P(dec).st.w++; else P(dec).st.l++;
                const fin = side.used[side.used.length - 1];
                const margin = Math.abs(hs - as);
                if (won && fin !== dec && margin <= 3 && g.pbox[fin].outs >= 3) P(fin).st.sv++;
            }
        }
        // 재정 · 팬 · 사기
        const gate = attendance(H) * H.ticket / 1e4 * (g.post ? 2 : 1) * (RIVAL[g.h] === g.a ? 1.15 : 1);      // 라이벌전은 관중이 더 옴   // 억원
        H.fin.gate += gate; H.money += gate; H.fan = clamp(H.fan + (2 - H.ticket) * 0.02, 0, 100);
        for (const t of [H, A]) {
            const won = (t === H ? hs > as : as > hs), lost = (t === H ? hs < as : as < hs);
            if (!g.post) { const pay = (payroll(t.id) + coachCost(t)) / 144 + 0.5; t.money -= pay; t.fin.sal += payroll(t.id) / 144; t.fin.coach += coachCost(t) / 144; t.fin.ops = (t.fin.ops || 0) + 0.5; }
            const m = won ? 0.25 + t.fan * 0.004 : 0.08; t.money += m; t.fin.merch += m;
            t.fan = clamp(t.fan + (won ? 0.07 : lost ? -0.07 : 0) + (50 - t.fan) * 0.004, 0, 100);
            t.mor = clamp(t.mor + (won ? 1.2 : lost ? -1.2 : 0) + (50 - t.mor) * 0.12, 0, 100);
        }
        // 선발 로테이션 다음 차례로
        for (const tid of [g.h, g.a]) { const t = T(tid), sp = g.side[tid === g.h ? 1 : 0].used[0]; const i = t.rot.indexOf(sp); if (i >= 0) t.rotIdx = (i + 1) % t.rot.length; }
        if (entry) { entry.done = true; entry.res = { sc: g.sc.slice(), tie: !!g.tie, lines: g.lines.map((l) => l.slice()), hits: g.hits.slice() }; }
        if (g.h === S.my || g.a === S.my) gameNews(g);
    }

    function injuryRoll(p, mul) {
        if (p.inj) return;
        const cc = p.team !== null && T(p.team) ? T(p.team).coach.cond.lv : 50;
        const risk = 0.0018 * mul * (1 + Math.max(0, p.fat - 50) / 30) * (p.age > 32 ? 1.3 : 1) * (1 - (cc - 50) / 100) * (p.team === S.my && S.campCond ? 0.85 : 1);
        if (R() >= risk) return;
        const x = R(), stage = x < 0.6 ? 0 : x < 0.9 ? 1 : 2;
        const days = stage === 0 ? ri(3, 9) : stage === 1 ? ri(10, 30) : ri(35, 80);
        p.inj = { name: pick(INJ[stage]), stage, days, ret: S.dn + days };
        if (p.team === S.my) injuryMail(p);
        else if (p.lvl === 1) { const sub = bestSub(p.id); if (sub) swapLevels(p.id, sub); else demote(p.id); }
    }
    // 부상 알림 + 콜업 짝 제안 (추천 1·3)
    function injuryMail(p) {
        const sub = p.lvl === 1 ? bestSub(p.id) : null;
        const st = INJ_STAGE[p.inj.stage];
        let body = `${p.name} (${POS_KO[p.pos]}, ${p.age}세)\n진단: ${p.inj.name} · ${st} 단계\n복귀 예상: ${fmt(p.inj.ret)} (약 ${p.inj.days}일)`;
        if (p.lvl !== 1) { mail(2, 1, `[2군] ${p.name} 부상 (${st})`, body, null); return; }
        const acts = [];
        if (sub) {
            const q = P(sub);
            body += `\n\n대체 후보 (2군): ${q.name} (${POS_KO[q.pos]}, ${q.age}세)\n` + compareText(p, q);
            acts.push({ label: `${p.name} 말소 · ${q.name} 등록`, k: "callup", v: { down: p.id, up: q.id } });
        }
        acts.push({ label: `${p.name} 말소만`, k: "down", v: { id: p.id } });
        if (p.inj.stage === 0) acts.push({ label: "1군에 두고 회복 기다리기", k: "keep", v: {} });
        acts.push({ label: "5일 뒤 다시 판단", k: "later", v: { id: p.id } });
        const rec = p.inj.stage === 0 && p.inj.days <= 5 ? acts.findIndex((a) => a.k === "keep") : 0;
        mail(2, 3, `${p.name} 부상 — ${st} (${p.inj.name})`, body, acts, { rec: Math.max(0, rec), block: true });
        if (p.inj.stage >= 1) { const V = { 선수: p.name, 내팀: T(S.my).short }; const h = lnFill("NEWS_INJURY", V); if (h) news(h); snsS("INJURY", "부상", V); if (R() < 0.3) ivMail("INJURY", V, p.name + " 부상"); }
    }
    function compareText(a, b) {
        const row = (k, n) => `  ${n.padEnd(4, "　")} ${String(a[k]).padStart(2)}  →  ${String(b[k]).padStart(2)}`;
        const rows = a.pos === "P" ? [row("stf", "구위"), row("ctl", "제구"), row("sta", "체력")] : [row("con", "컨택"), row("pow", "파워"), row("eye", "선구"), row("spd", "주력"), row("def", "수비")];
        const sl = (p) => p.pos === "P" ? `ERA ${era(p)} · ${ip(p)}이닝` : `타율 ${avg(p)} · ${p.st.hr}홈런 · ${p.st.pa}타석`;
        return `능력 비교 (지금 → 후보)\n${rows.join("\n")}\n기록: ${a.name} ${sl(a)} / ${b.name} ${sl(b)}`;
    }

    // ---- 재정 ----
    function payroll(tid) { return T(tid).roster.reduce((s, id) => s + (P(id) ? P(id).sal : 0), 0); }
    function coachCost(t) { return Object.values(t.coach).reduce((s, c) => s + c.sal, 0); }
    function attendance(t) { const pc = t.w + t.l ? t.w / (t.w + t.l) : 0.5; return Math.round(clamp((7000 + t.fan * 140 + (pc - 0.5) * 12000) * (1.6 - 0.3 * t.ticket), 1500, 24000)); }
    let lowCashSent = -99;
    function cashCheck() { const t = T(S.my); if (t.money < 0 && S.dn - lowCashSent > 30) { lowCashSent = S.dn; mail(4, 3, "구단 자금 적자", `${((t) => (t ? t + "\n\n" : ""))(lnFill("MAIL_FINANCE_LOW", {}))}보유 자금이 ${t.money.toFixed(1)}억원입니다. 연봉 지출을 줄이거나(트레이드 · 방출) 입장권 가격을 조정하세요.\n적자가 계속되면 FA · 외국인 영입을 할 수 없습니다.`, null); } }

    // ---- 트레이드 ----
    function tval(p) {      // 트레이드 가치: 능력이 높을수록 가파르게 (스타 1명 > 평범한 선수 여럿)
        const o = ovr(p); let v = Math.pow(Math.max(0, o - 30), 1.5) / 3;
        if (p.age <= 25) v += Math.max(0, p.pot - o) * 0.5; if (p.age >= 31) v *= Math.max(0.3, 1 - (p.age - 30) * 0.09);
        if (p.inj) v *= [0.9, 0.7, 0.45][p.inj.stage]; v -= p.sal * 0.15; return Math.max(1, v);
    }
    function tradeOpen() { return S.phase === "off" || S.phase === "camp" || (S.phase === "season" && S.dn <= S.events.deadline); }
    function tradeEval(give, get) {
        if (!tradeOpen()) return { ok: false, msg: "트레이드 마감 이후입니다 (시즌 뒤에 다시 열림)" };
        if (!give.length || !get.length) return { ok: false, msg: "주고받을 선수를 고르세요" };
        const other = P(get[0]).team;
        if (get.some((id) => P(id).team !== other) || give.some((id) => P(id).team !== S.my)) return { ok: false, msg: "선수 소속이 맞지 않습니다" };
        const fg = (tid, ins, outs) => T(tid).roster.filter((id) => P(id).fgn && !outs.includes(id)).length + ins.filter((id) => P(id).fgn).length;
        if (fg(S.my, get, give) > 3) return { ok: false, msg: "외국인 선수는 3명까지입니다" };
        const wsum = (ids) => ids.map((id) => tvalFor(P(id), other)).sort((a, b) => b - a).reduce((s, v, i) => s + v * ([1, 0.5, 0.25][i] || 0), 0);
        const gv = wsum(give), rv = get.reduce((s, id) => s + tvalFor(P(id), other), 0);      // 주는 쪽 묶음은 2번째 50% · 3번째 25% 만 셈
        const need = rv * diffOf()[1] + 1;
        const dsal = get.reduce((s, id) => s + P(id).sal, 0) - give.reduce((s, id) => s + P(id).sal, 0);
        return { ok: gv >= need, gv, rv, need, dsal, other, msg: gv >= need ? `${T(other).short}: 수락 가능` : `${T(other).short}: 거절 — 가치 ${gv.toFixed(0)} / 요구 ${need.toFixed(0)}` };
    }
    function doTrade(give, get) {
        const ev = tradeEval(give, get); if (!ev.ok) return ev;
        moveAll(give, S.my, ev.other); moveAll(get, ev.other, S.my);
        const txt = `${T(S.my).short} ↔ ${T(ev.other).short} 트레이드: ${give.map((id) => P(id).name).join(", ")} ↔ ${get.map((id) => P(id).name).join(", ")}`;
        { const V = { 내팀: T(S.my).short, 상대: T(ev.other).short, 선수: P(get[0]).name }, h = lnFill("NEWS_TRADE", V); news(h ? `${h} — ${txt}` : txt, true); snsS(ev.gv > ev.rv * 1.4 ? "TRADE_BAD" : "TRADE_GOOD", "트레이드", V); if (R() < 0.5) ivMail("TRADE", V, "트레이드"); }
        mail(4, 1, "트레이드 완료", txt + `\n연봉 변화: ${ev.dsal >= 0 ? "+" : ""}${ev.dsal.toFixed(1)}억원`, null);
        S.lineupOk = false; return Object.assign(ev, { done: true });
    }
    function moveAll(ids, from, to) {
        const a = T(from), b = T(to); tmC = null;
        for (const id of ids) { a.roster = a.roster.filter((x) => x !== id); a.rot = a.rot.filter((x) => x !== id); a.lineup = a.lineup.filter((x) => x.id !== id); if (a.sp === id) a.sp = null; b.roster.push(id); P(id).team = to; }
        balance(from); balance(to); if (from !== S.my) autoLineup(from, true); if (to !== S.my) autoLineup(to, true);
        if (from === S.my || to === S.my) { const t = T(S.my); if (t.lineup.length < 9) autoLineup(S.my, true); if (!P(t.sp) || P(t.sp).team !== S.my) t.sp = nextSP(S.my); }
    }
    // 1군 28명 · 투수 11명 이상 · 야수 13명 이상 맞추기
    function balance(tid) {
        const t = T(tid);
        const one = () => lvl1(tid).map(P), two = () => lvl2(tid).map(P).filter((p) => !p.inj);
        let guard = 0;
        while (guard++ < 60) {
            const l1 = one(), np = l1.filter((p) => p.pos === "P").length, nb = l1.length - np;
            if (l1.length > 28) { const pool = l1.filter((p) => (p.pos === "P" ? np > 11 : nb > 13)); const w = (pool.length ? pool : l1).sort((a, b) => ovr(a) - ovr(b))[0]; w.lvl = 2; continue; }
            if (l1.length < 28 || np < 11 || nb < 13) {
                const wantP = np < 11 || (nb >= 13 && np <= nb - 2);
                const c = two().filter((p) => (p.pos === "P") === wantP).sort((a, b) => ovr(b) - ovr(a))[0] || two().sort((a, b) => ovr(b) - ovr(a))[0];
                if (!c) break;
                if (l1.length >= 28) { const pool = l1.filter((p) => (p.pos === "P") !== wantP); const w = pool.sort((a, b) => ovr(a) - ovr(b))[0]; if (!w) break; w.lvl = 2; }
                c.lvl = 1; continue;
            }
            break;
        }
        // 2군이 너무 적으면 신인 보충
        while (t.roster.length < 40) { const p = newPlayer(R() < 0.45 ? "P" : pick(POS_F), 2, ri(19, 22)); p.team = tid; p.role = p.pos === "P" ? "RP" : null; p.sal = 0.3; p.yrs = 3; S.players[p.id] = p; t.roster.push(p.id); }
        fixRotation(tid);
        if (!lvl1(tid).some((id) => P(id).role === "CL")) { const c = lvl1(tid).map(P).filter((p) => p.pos === "P" && p.role !== "SP").sort((a, b) => b.stf - a.stf)[0]; if (c) c.role = "CL"; }
    }
    // 원하는 선수에 맞춰 내 쪽 카드 추천 (가치가 조금 넘는 가장 작은 조합)
    function tradeSuggest(get) {
        const other = P(get[0]).team, tv = (p) => tvalFor(p, other), rv = get.reduce((s, id) => s + tv(P(id)), 0), need = rv * diffOf()[1] + 1;
        const mine = T(S.my).roster.map(P).filter((p) => !p.inj).sort((a, b) => tv(a) - tv(b));
        let best = null;
        const ok = (ids) => tradeEval(ids, get).ok;
        for (const a of mine) { const v = tv(a); if (v >= need && (!best || v < best.v) && ok([a.id])) best = { ids: [a.id], v }; }
        const top = mine.slice(-30);
        for (let i = 0; i < top.length; i++) for (let j = i + 1; j < top.length; j++) { const v = Math.max(tv(top[i]), tv(top[j])) + Math.min(tv(top[i]), tv(top[j])) * 0.5; if (v >= need && (!best || v < best.v - 0.5) && ok([top[i].id, top[j].id])) best = { ids: [top[i].id, top[j].id], v }; }
        return best ? best.ids : null;
    }
    // AI 구단끼리 트레이드 (가끔)
    function aiTrade() {
        const ai = S.teams.filter((t) => t.id !== S.my); const a = pick(ai), b = pick(ai); if (a === b) return;
        const pa = pick(a.roster.map(P).filter((p) => p.lvl === 1 && !p.fgn)), pb = b.roster.map(P).filter((p) => p.lvl === 1 && !p.fgn && (p.pos === "P") === (pa.pos === "P")).sort((x, y) => Math.abs(tval(x) - tval(pa)) - Math.abs(tval(y) - tval(pa)))[0];
        if (!pa || !pb || Math.abs(tval(pa) - tval(pb)) > 4) return;
        moveAll([pa.id], a.id, b.id); moveAll([pb.id], b.id, a.id);
        news(`${a.short} ↔ ${b.short} 트레이드: ${pa.name} ↔ ${pb.name}`);
    }

    // ---- 재계약 · FA · 외국인 · 코치 시장 (오프시즌 14일) ----
    function expiring(tid) { return T(tid).roster.map(P).filter((p) => p.yrs <= 0); }
    function toFA(p) {
        const t = T(p.team); t.roster = t.roster.filter((x) => x !== p.id); t.rot = t.rot.filter((x) => x !== p.id); t.lineup = t.lineup.filter((x) => x.id !== p.id); if (t.sp === p.id) t.sp = null;
        p.prev = p.team; p.team = null; p.lvl = 0; p.ask = Math.round(salOf(p) * 1.15 * 10) / 10; p.offer = null; S.fa.push(p.id);
    }
    function resignMine(mode) {
        const ex = expiring(S.my); const med = ex.map(ovr).sort((a, b) => a - b)[Math.floor(ex.length / 2)] || 0;
        for (const p of ex) {
            const keep = mode === "all" || (mode === "core" && (ovr(p) >= med || p.age <= 27) && p.age < 36);
            if (keep && !p.fgn) { p.yrs = ri(1, 3); p.sal = Math.round(salOf(p) * 1.05 * 10) / 10; }
            else if (p.fgn) { if (keep) { p.yrs = 1; p.sal = salOf(p); } else { releasePlayer(p.id, true); } }
            else toFA(p);
        }
        balance(S.my);
    }
    function releasePlayer(id, quiet) { const p = P(id); if (!p || p.team === null) return; const t = T(p.team); t.roster = t.roster.filter((x) => x !== id); t.rot = t.rot.filter((x) => x !== id); t.lineup = t.lineup.filter((x) => x.id !== id); if (t.sp === id) t.sp = null; if (!quiet) news(`${t.short}, ${p.name} 방출`); delete S.players[id]; balance(t.id); S.lineupOk = false; }
    function faOffer(id, ratio, yrs) { const p = P(id); if (!p || p.team !== null) return false; if (T(S.my).money < 0) return false; p.offer = { sal: Math.round(p.ask * ratio * 10) / 10, yrs }; return true; }
    function faCount() { return S.fa.filter((id) => P(id) && P(id).team === null).length; }
    function signTo(p, tid, sal, yrs) { p.team = tid; p.lvl = 1; p.sal = sal; p.yrs = yrs; p.offer = null; T(tid).roster.push(p.id); S.fa = S.fa.filter((x) => x !== p.id); S.fgnPool = S.fgnPool.filter((x) => x !== p.id); balance(tid); }
    function fgnSign(id) {
        const p = P(id), t = T(S.my);
        if (!p || p.team !== null) return "이미 계약한 선수입니다";
        if (t.roster.filter((x) => P(x).fgn).length >= 3) return "외국인 선수는 3명까지입니다 (먼저 방출)";
        const bonus = Math.round(p.sal * 0.2 * 10) / 10;
        if (t.money < bonus) return "계약금이 부족합니다";
        t.money -= bonus; t.fin.fa += bonus;
        signTo(p, S.my, p.sal, 1); news(`${t.short}, 외국인 선수 ${p.name} 영입 (연봉 ${p.sal}억)`); snsS("FOREIGN", "외국인", { 선수: p.name, 내팀: t.short }, null, null);
        return "";
    }
    function hireCoach(kind, i) {
        const c = S.coachPool[i], t = T(S.my); if (!c || c.kind !== kind) return "후보가 없습니다";
        if (t.money < c.sal) return "자금이 부족합니다";
        const old = t.coach[kind]; t.coach[kind] = c; S.coachPool.splice(i, 1, old);
        news(`${t.short}, ${COACH_K[kind]} ${c.name} 선임`); return "";
    }
    function startOffseason() {
        S.phase = "off"; S.offDay = 0; S.fa = []; S.fgnPool = []; S.coachPool = [];
        for (const t of S.teams) for (const id of t.roster.slice()) { const p = P(id); p.yrs--; }
        for (const t of S.teams) if (t.id !== S.my) for (const p of expiring(t.id)) {
            if (p.fgn) { if (ovr(p) >= 58 && R() < 0.7) { p.yrs = 1; p.sal = salOf(p); } else releasePlayer(p.id, true); }
            else if (p.age < 35 && R() < 0.62) { p.yrs = ri(1, 3); p.sal = Math.round(salOf(p) * 1.05 * 10) / 10; }
            else toFA(p);
        }
        const ex = expiring(S.my);
        if (ex.length) mail(4, 3, `재계약 대상 ${ex.length}명`, "계약이 끝난 선수 (요구 연봉)\n" + ex.map((p) => `${p.fgn ? "[외국인] " : ""}${p.name} (${POS_KO[p.pos]}, ${p.age}세) 종합 ${ovr(p)} · ${salOf(p)}억`).join("\n") + "\n\n재계약하지 않은 국내 선수는 FA 시장에 나갑니다.",
            [{ label: "핵심 선수만 재계약", k: "resign", v: { mode: "core" } }, { label: "모두 재계약", k: "resign", v: { mode: "all" } }, { label: "모두 내보내기", k: "resign", v: { mode: "none" } }], { rec: 0, block: true });
        for (let k = 0; k < 9; k++) { const p = makeForeign(newPlayer(k < 5 ? "P" : pick(["1B", "LF", "RF", "3B"]), 1)); p.team = null; p.lvl = 0; p.role = p.pos === "P" ? "SP" : null; S.players[p.id] = p; S.fgnPool.push(p.id); }
        for (const k of ["bat", "pit", "cond", "bat", "pit", "cond"]) S.coachPool.push(newCoach(k));
        mail(4, 2, "오프시즌 시장 개장", "14일 동안 FA · 외국인 선수 · 코치 시장이 열립니다.\n'시장' 탭에서 FA에게 제안하면 다음 날 답이 옵니다. 다른 구단도 매일 영입합니다.\n트레이드도 오프시즌에 다시 열립니다.", null);
    }
    function offDaily() {
        const me = T(S.my), out = [];
        for (const id of S.fa.slice()) {
            const p = P(id); if (!p || p.team !== null || !p.offer) continue;
            const ratio = p.offer.sal / p.ask, pr = clamp(0.25 + (ratio - 1) * 2.2 + (me.fan - 50) / 200 + (p.offer.yrs >= 3 && p.age >= 30 ? 0.15 : 0) + diffOf()[2], 0.02, 0.95);
            if (R() < pr) { signTo(p, S.my, p.offer.sal, p.offer.yrs); out.push(`✔ ${p.name} 계약 (${p.sal}억 × ${p.yrs}년)`); { const h = lnFill("NEWS_FA", { 선수: p.name, 내팀: me.short }); news(`${h ? h + " — " : ""}FA ${p.name}, ${me.short}와 계약 (${p.sal}억 × ${p.yrs}년)`, true); } snsS("FA", "FA", { 선수: p.name, 내팀: me.short }, `${p.name} 영입 실화냐!`, `${p.name} 영입 씨발 실화냐!`); }
            else { p.offer = null; out.push(`✘ ${p.name}: 제안 거절 (다시 제안 가능)`); }
        }
        if (out.length) mail(4, 2, "FA 협상 결과", out.join("\n"), null);
        for (const t of S.teams) if (t.id !== S.my) {
            if (R() < 0.35) { const c = S.fa.map(P).filter((p) => p && p.team === null).sort((a, b) => ovr(b) - ovr(a))[0]; if (c && t.money > c.ask * 2) { signTo(c, t.id, c.ask, ri(1, 4)); news(`FA ${c.name}, ${t.short}와 계약 (${c.sal}억)`); } }
            const nf = t.roster.filter((id) => P(id).fgn).length;
            if (nf < 3 && R() < 0.3) { const c = S.fgnPool.map(P).filter((p) => p && p.team === null).sort((a, b) => ovr(b) - ovr(a))[0]; if (c) { signTo(c, t.id, c.sal, 1); news(`${t.short}, 외국인 ${c.name} 영입`); } }
        }
        S.offDay++;
        if (S.offDay >= 14) {
            const left = S.fa.filter((id) => P(id) && P(id).team === null);
            for (const id of left) delete S.players[id];
            for (const id of S.fgnPool) if (P(id) && P(id).team === null) delete S.players[id];
            S.fa = []; S.fgnPool = [];
            mail(4, 1, "오프시즌 시장 마감", `계약하지 못한 FA ${left.length}명은 은퇴했습니다.`, null);
        }
    }

    // ---- 인터뷰 · SNS ----
    const HANDLE = ["직관러", "야구는인생", "외야석요정", "불펜걱정", "9회말2사", "치맥파", "스코어북", "응원단장", "타율계산기", "전광판"];
    // x = 같은 글의 욕설판 (설정 "SNS 욕설"을 켰을 때만 보임)
    // 상황 묶음(SNS_xxx / SNSX_xxx)에서 고름. 없으면 예전 문장(ft, fx)
    function lnPair(b, V, f) {
        const L = LROOT(), a = L && L.L && L.L[b]; if (!a || !a.length) return null; const ok = a.filter((x) => itemOk(x, f || null) && (!f || factOk(x.t, f) && factOk(x.x, f)) && !lnSeen(x.t));      // 짝 글은 두 문장 모두 경기 사실과 맞아야 씀
        for (let i = 0; i < 6 && ok.length; i++) { const it = ok[Math.floor(Math.random() * ok.length)], t = fillT(it.t, V), x = fillT(it.x, V); if (t && x) { lnMark(it.t); return { t, x }; } }
        return null;
    }
    function snsS(sit, tag, V, ft, fx, f) {
        { const pr = lnPair("SNSP_" + sit, V, f); if (pr) return sns(tag, pr.t, pr.x); } const t = (f ? lnFact("SNS_" + sit, V, f) : lnFill("SNS_" + sit, V)) || ft, x = LROOT() ? lnFact("SNSX_" + sit, V, f || null, true) : fx || null; if (t) sns(tag, t, x); }
    function sns(tag, text, x) { const o = { dn: S.dn, who: "@" + pick(HANDLE) + ri(1, 99), tag, text, like: ri(3, 400) }; if (x) o.x = x; S.sns.unshift(o); if (S.sns.length > 200) S.sns.length = 200; }
    // 기자 인터뷰 (IV_xxx: 질문 하나 + 답 세 가지). 답의 성격에 따라 팬 관심 · 사기가 달라짐
    const IV_EFF = { "선수 감싸기": { fan: 0.3, mor: 4 }, "냉정한 평가": { fan: 0.2, mor: -3 }, "농담으로 넘김": { fan: 0.7, mor: 1 } };
    function ivMail(kind, V, title, F) {
        const L = LROOT(), arr = L && L.IV && L.IV["IV_" + kind]; if (!arr || !arr.length) return false;
        for (let i = 0; i < 40; i++) {
            const it = arr[Math.floor(Math.random() * arr.length)]; if (i < 25 && lnSeen(it.q)) continue; if (F && !(itemOk(it.qc ? { t: it.q, c: it.qc } : it.q, F) && it.a.every((x) => itemOk(x[2] ? { t: x[1], c: x[2] } : x[1], F)))) continue;
            const q = fillT(it.q, V), ans = it.a.map((x) => [x[0], fillT(x[1], V)]);
            if (!q || ans.some((x) => !x[1])) continue;
            const acts = ans.map((x) => ({ label: x[1], k: "iv", v: Object.assign({}, IV_EFF[x[0]] || { fan: 0.3, mor: 0 }), kind: x[0] })).sort(() => Math.random() - 0.5);
            lnMark(it.q);
            mail(5, 1, `기자 인터뷰${title ? ` (${title})` : ""}`, `기자: "${q}"\n\n답변에 따라 팬 관심과 선수단 사기가 달라집니다.\n(선수 감싸기: 사기 ↑ · 냉정한 평가: 사기 ↓ · 농담: 팬 관심 ↑)`, acts, { rec: acts.findIndex((a) => a.kind === "선수 감싸기") });
            return true;
        }
        return false;
    }
    // 경기 사실 (기사 · SNS 문장 고르기에 씀)
    function gameFacts(g) {
        const me = S.my, isH = g.h === me, mi = isH ? 1 : 0, oi = 1 - mi, ms = g.sc[mi], os = g.sc[oi], c = g.cnt || {};
        let a = 0, h = 0, led = false, trailed = false, ledLate = false, trailedLate = false; const n = Math.max(g.lines[0].length, g.lines[1].length);
        for (let i = 0; i < n; i++) for (const k of [0, 1]) { if (k === 0) a += g.lines[0][i] || 0; else h += g.lines[1][i] || 0; const m = isH ? h - a : a - h; if (m > 0) { led = true; if (i >= 6) ledLate = true; } if (m < 0) { trailed = true; if (i >= 6) trailedLate = true; } }
        const li = g.lines[1].length - 1, myL = g.lines[mi];
        let firstUs = null; for (let i = 0; i < n && firstUs === null; i++) { const aw = g.lines[0][i] || 0, hm = g.lines[1][i] || 0; if (aw) firstUs = !isH; else if (hm) firstUs = isH; }
        const sum = (side, f) => g.side[side].used.reduce((t, id) => t + (g.pbox[id] ? f(g.pbox[id]) : 0), 0);
        const spId = g.side[mi].used[0], spb = g.pbox[spId] || { outs: 0, er: 0 }, ospb = g.pbox[g.side[oi].used[0]] || { outs: 0, er: 0 };
        const myIds = Object.keys(g.box).filter((id) => P(id) && P(id).team === me), opIds = Object.keys(g.box).filter((id) => P(id) && P(id).team !== me);
        const bsum = (ids, k) => ids.reduce((t, id) => t + (g.box[id][k] || 0), 0);
        const hv = (id) => g.box[id].h * 2 + g.box[id].hr * 3 + g.box[id].rbi * 2; const hero = myIds.filter((id) => g.box[id].pa > 0).sort((x, y) => hv(y) - hv(x))[0];
        return {
            win: ms > os, lose: ms < os, draw: ms === os, ms, os, m: Math.abs(ms - os), tot: ms + os, home: isH, post: !!g.post,
            walkoff: isH && ms > os && li >= 8 && g.lines[1][li] > 0 && ms - g.lines[1][li] <= os, extra: g.lines[0].length > 9,
            comeback: ms > os && trailed, blown: ms < os && led, lateCome: ms > os && trailedLate, lateBlown: ms < os && ledLate,
            hits: g.hits[mi], ohits: g.hits[oi], hr: bsum(myIds, "hr"), ohr: bsum(opIds, "hr"), bb: bsum(myIds, "bb"), obb: sum(mi, (x) => x.bb), k: sum(mi, (x) => x.k),
            err: (g.err || [0, 0])[mi], oerr: (g.err || [0, 0])[oi], pinch: (c.pinch || [0, 0])[mi], sb: (c.sb || [0, 0])[mi], bunt: (c.bunt || [0, 0])[mi],
            spIn: spb.outs / 3, spEr: spb.er, spK: spb.k || 0, bpEr: sum(mi, (x) => x.er) - spb.er, relievers: g.side[mi].used.length - 1, ospIn: ospb.outs / 3, ospEr: ospb.er,
            first: myL[0] || 0, early: (myL[0] || 0) + (myL[1] || 0) + (myL[2] || 0), late: myL.slice(6).reduce((t, v) => t + (v || 0), 0), oLate: g.lines[oi].slice(6).reduce((t, v) => t + (v || 0), 0),
            bigInn: Math.max(0, ...myL.map((v) => v || 0)), multiHr: myIds.some((id) => g.box[id].hr >= 2), prev: T(me).hist[T(me).hist.length - 2] || "", rank: (standings().findIndex((x) => x.t.id === me) + 1) || 5, firstUs: firstUs === true, firstThem: firstUs === false, cs: (c.cs || [0, 0])[mi], dp: (c.dp || [0, 0])[mi], odp: (c.dp || [0, 0])[oi], spErZero: spb.er === 0, rookie: hero ? P(hero).age <= 22 : false, heroHr: hero ? g.box[hero].hr : 0,
        };
    }
    // 글에 나오는 구체적인 말 → 그 말이 맞으려면 필요한 사실. 하나라도 어긋나면 그 문장은 쓰지 않음
    const FACT_RULES = [
        [/대타|대수비|대주자/, (f) => f.pinch > 0],
        [/끝내기|굿바이/, (f) => f.walkoff],
        [/역전|뒤집|기사회생|따라잡|추격전|열세를 딛|뒤지던|끌려가던|끌려가다/, (f) => f.comeback || f.blown],
        [/역전승|뒤집어|기사회생|열세를 딛|뒤지던|끌려가던|끌려가다/, (f) => f.comeback],
        [/역전패|뒤집혔|뒤집히|리드를 (지키지|날|내주)|다 잡은|다 이긴|승리를 놓|헌납한 역전/, (f) => f.blown],
        [/연장/, (f) => f.extra], [/9회말|9회 말/, (f) => f.home], [/9회초|9회 초/, (f) => !f.home],
        [/원정/, (f) => !f.home], [/안방|홈 ?팬|홈구장|홈 경기|홈에서/, (f) => f.home],
        [/완봉|영봉|무실점|한 점도 (안|주지|허용)|0점으로 (막|묶)|셧아웃|꽁꽁 묶/, (f) => (f.win && f.os === 0) || (f.lose && f.ms === 0)],
        [/영패|무득점|한 점도 (못|뽑지|내지)|0점에 그|침묵 속|빈공|0의 행진/, (f) => f.ms === 0],
        [/빈타|물방망이|타선 침묵|타선이 침묵|방망이가 침묵|안타 가뭄|산발/, (f) => f.hits <= 5],
        [/홈런|대포|아치|담장을 넘|담장 밖|장타쇼|한 방/, (f) => f.hr > 0], [/홈런 ?(쇼|퍼레이드|군단|잔치)|대포 군단|홈런포 세 방|아치 세/, (f) => f.hr >= 3],
        [/피홈런|홈런을 (맞|허용)|한 방에 (울|무너)/, (f) => f.ohr > 0],
        [/실책|수비 붕괴|수비가 무너|자멸|어이없는 수비|포구 실수|송구 실수|알을 깠/, (f) => f.err > 0],
        [/상대 실책|상대 수비 (실수|붕괴)|실책을 틈타/, (f) => f.oerr > 0],
        [/볼넷 (남발|헌납)|사사구 남발|제구 난조|밀어내기/, (f) => f.obb >= 5],
        [/선구안|볼넷을 (골라|얻)|끈질긴 승부/, (f) => f.bb >= 4],
        [/도루|발야구|기동력|베이스를 훔/, (f) => f.sb > 0], [/번트|작전|스몰볼|용병술|승부수|카드|벤치의 (선택|판단|결단)/, (f) => f.bunt > 0 || f.sb > 0 || f.pinch > 0],
        [/주루사|주루 (미스|실수)|견제사|횡사/, (f) => f.cs > 0],
        [/불펜|계투|필승조|구원|뒷문|마무리 투수|클로저|셋업/, (f) => f.relievers > 0 && (f.win ? f.bpEr <= 1 : f.lose ? f.bpEr >= 2 : true)],
        [/볼넷|사사구|제구/, (f) => f.win ? f.obb <= 2 : f.lose ? f.obb >= 5 : true],
        [/마운드 높이|마운드의 힘|투수진 (호투|힘|덕)|짠물|철벽 마운드|마운드가 (빛|버텨|지켜|든든)|투수력/, (f) => f.os <= 3],
        [/(한|1) ?점 (차|승부|싸움|을 지)|신승|판정승|진땀/, (f) => f.m === 1],
        [/연타석|멀티 ?홈런|두 방|2홈런|홈런 두/, (f) => f.multiHr],
        [/주루/, (f) => f.sb > 0], [/반전|분위기 쇄신|연패 (탈출|끊|사슬)|연패의 (사슬|늪)|부진 (탈출|털)|침체 (탈출|털)/, (f) => f.prev === "L"],
        [/완파|대파|크게 (이|꺾)|낙승|여유 있게/, (f) => f.win && f.m >= 4],
        [/(견고|철벽|탄탄|든든|높은|안정된|짠물)한? (마운드|투수진)|마운드 (높이|의 힘|가 (빛|버텨|지켜|든든))/, (f) => f.os <= 3], [/병살/, (f) => f.dp > 0 || f.odp > 0], [/병살타 (뼈아|자멸|찬물|에 울|로 흐름)|병살로 (흐름|찬스)|찬스마다 병살/, (f) => f.dp > 0],
        [/강공|맹공|난타|대량 실점|무너지며|무너졌|와르르/, (f) => f.os >= 6 || (f.spIn < 5 && f.spEr >= 4)],
        [/득점 지원 (적|부족|없|못)|타선 (도움|지원)(을| ?이)? (없|부족|못)|불운의|패전의 멍에/, (f) => f.ms <= 3],
        [/실점 없이|무실점|노히트|퍼펙트|0실점/, (f) => f.spErZero || f.os === 0 || f.ms === 0], [/노히트/, (f) => f.win && f.ohits === 0], [/퍼펙트/, () => false],
        [/수비 (집중력 )?(개박살|붕괴|엉망|개판|불안|구멍)|땅볼(을|도)? .*(놓|빠뜨)|놓치냐|알 ?까|글러브 (구멍|장식)/, (f) => f.err > 0],
        [/역전(포|타|홈런|의 발판| 발판| 드라마| 쓰리런| 투런| 결승| 적시타)|재역전/, (f) => f.comeback],
        [/호수비|다이빙 캐치|슈퍼 캐치|명품 수비|그림 같은 수비|수비 시프트|병살 (처리|플레이)|더블 플레이/, () => false],
        [/선두|1위|정상|맨 (위|윗자리)|꼭대기/, (f) => f.post || f.rank <= 2],
        [/하위권|꼴찌|최하위|바닥|탈꼴찌/, (f) => f.rank >= 8], [/중위권|중상위권|상위권 (도약|진입|추격)|중위/, (f) => f.rank >= 3 && f.rank <= 7],
        [/승리|이겼|이기니|이긴 |이겨서|승전|연승|웃었|웃은/, (f) => f.win], [/패배|졌다|졌네|졌어|진 경기|무릎|연패|고개를 숙|쓴잔/, (f) => f.lose],
        [/무승부|비겼|비긴/, (f) => f.draw],
        [/비(가|를|만|도)? ?(맞|오|내리|속)|빗속|빗줄기|우산|우천/, () => false],
        [/실수/, (f) => f.err > 0 || f.oerr > 0],
        [/추격 (잠재|뿌리|따돌|을 뿌리|을 잠재)|막판 추격|끈질긴 추격 (뿌리|따돌)/, (f) => f.win && f.oLate > 0],
        [/침묵|헛방망이|무기력한 타선/, (f) => f.hits <= 5 || f.ms <= 2],
        [/선취점|먼저 (점수|득점|앞서)|기선 제압/, (f) => (f.win || f.draw) ? f.firstUs : f.firstUs || f.firstThem],
        [/선취점 (내주|허용|빼앗)|먼저 (실점|점수를 내주)|기선을 (빼앗|제압당)/, (f) => f.firstThem],
        [/선취점 (지키지|못 지|날)/, (f) => f.firstUs && f.lose],
        [/에이스|호투|역투|완투|선발 (승리|쾌투|호투)|무너지지 않|퀄리티 ?스타트|쾌투|철벽 선발|마운드를 지배/, (f) => f.spIn >= 6 && f.spEr <= 3],
        [/완투/, (f) => f.spIn >= 9], [/조기 강판|선발 (붕괴|난조|부진|조기)|일찍 무너|초반에 무너|강판/, (f) => f.spIn < 5 && f.spEr >= 4],
        [/탈삼진|삼진 (쇼|퍼레이드|행진)|K/, (f) => f.k >= 9],
        [/불펜 (방화|붕괴|난조|불안)|뒷문이 (열|무너)|불을 질|필승조 (붕괴|난조)|마무리 (난조|붕괴|불안)|블론/, (f) => f.bpEr >= 2],
        [/불펜 (호투|철벽|완벽)|필승조|뒷문을 (잠|단단|틀어)|철벽 (불펜|계투)|계투진|마무리.*(완벽|깔끔|지켜)|세이브/, (f) => f.relievers > 0 && f.bpEr === 0 && f.win],
        [/투수전|0의 행진|팽팽한 투수/, (f) => f.tot <= 4], [/타격전|난타전|난타|화력 대결|점수 쟁탈/, (f) => f.tot >= 12],
        [/대승|완승|압승|대파|대폭발|맹폭|폭발|화력|불방망이|융단 폭격|초토화|대량 득점|빅이닝|두들겨|맹타/, (f) => f.win && (f.m >= 5 || f.ms >= 8)],
        [/대패|참패|완패|굴욕|무기력|난타당|대량 실점|맥없이/, (f) => f.lose && f.m >= 5],
        [/접전|진땀|신승|한 점 차|1점 차|석패|분패|아쉽게|아깝게|박빙|간발|살얼음|혈투|피 말리는|팽팽/, (f) => f.m <= 2],
        [/1점 차|한 점 차/, (f) => f.m === 1],
        [/선취점|기선 제압|1회부터|초반부터|초반 (기세|리드|대량)|경기 초반/, (f) => f.early > 0], [/1회/, (f) => f.first > 0],
        [/후반|막판|뒷심|경기 막판|8회|7회|9회/, (f) => f.late > 0 || f.oLate > 0],
        [/신인|루키|막내|2군에서 올라온|프로 데뷔/, (f) => f.rookie],
        [/포스트시즌|가을 ?야구|한국시리즈|플레이오프|준플레이오프|와일드카드/, (f) => f.post],
        // 알 수 없는 사실 (요일 · 날씨 · 관중 수 · 특정 수비 위치 등)은 쓰지 않음
        [/월요일|화요일|수요일|목요일|금요일|토요일|일요일|주말|주중|평일|비 ?(맞|오|속)|우천|폭염|추위|만원 관중|매진|만석|사직|잠실|문학|라이온즈|트윈스|자이언츠|베어스|타이거즈|다이노스|위즈|이글스|히어로즈|랜더스/, () => false],
    ];
    // 제미나이 조건 태그 → 경기 사실 (조건-01~05, 08)
    const TAG_OK = {
        대타: (f) => f.pinch > 0, "1점차": (f) => f.m === 1, 도루: (f) => f.sb > 0, 번트: (f) => f.bunt > 0, 작전: (f) => f.pinch + f.sb + f.bunt > 0, 주루사: (f) => f.cs > 0, 병살: (f) => f.dp > 0, 병살유도: (f) => f.odp > 0,
        끝내기: (f) => f.walkoff, 연장: (f) => f.extra, 역전승: (f) => f.comeback, 역전패: (f) => f.blown, 홈: (f) => f.home, 원정: (f) => !f.home,
        무실점승: (f) => f.win && f.os === 0, 무득점패: (f) => f.ms === 0, 빈타: (f) => f.hits <= 5, 득점많음: (f) => f.ms >= 8, 득점적음: (f) => f.ms <= 3, 실점적음: (f) => f.os <= 3, 실점많음: (f) => f.os >= 6,
        홈런: (f) => f.hr > 0, 홈런3: (f) => f.hr >= 3, 연타석: (f) => f.multiHr, 피홈런: (f) => f.ohr > 0, 실책: (f) => f.err > 0, 상대실책: (f) => f.oerr > 0,
        볼넷많음: (f) => f.obb >= 5, 볼넷적음: (f) => f.obb <= 2, 볼넷얻음: (f) => f.bb >= 4, 탈삼진: (f) => f.k >= 9,
        선발호투: (f) => f.spIn >= 6 && f.spEr <= 3, 선발무실점: (f) => f.spErZero, 선발완투: (f) => f.spIn >= 9, 선발붕괴: (f) => f.spIn < 5 && f.spEr >= 4,
        불펜호투: (f) => f.relievers > 0 && f.bpEr <= 1, 불펜방화: (f) => f.relievers > 0 && f.bpEr >= 2, 투수전: (f) => f.tot <= 4, 타격전: (f) => f.tot >= 12,
        대승: (f) => f.win && f.m >= 5, 대패: (f) => f.lose && f.m >= 5, 접전: (f) => f.m <= 2,
        선취점: (f) => f.firstUs, 선취점허용: (f) => f.firstThem, 초반득점: (f) => f.early > 0, 후반득점: (f) => f.late > 0, 상대후반득점: (f) => f.oLate > 0,
        앞경기패: (f) => f.prev === "L", 신인: (f) => f.rookie, "1위권": (f) => f.rank <= 2, 중위권: (f) => f.rank >= 3 && f.rank <= 7, 하위권: (f) => f.rank >= 8,
    };
    // 태그를 단 문장에도 꼭 걸러야 하는 글자 그대로의 말 (제미나이가 빠뜨린 경우 대비)
    const HARD_RULES = [[/대타/, (f) => f.pinch > 0], [/끝내기/, (f) => f.walkoff], [/연장/, (f) => f.extra], [/(1|한) ?점 차/, (f) => f.m === 1], [/역전 (허용|당|패)|뒤집혔|뒤집히/, (f) => f.blown], [/역전승|역전타|역전 (드라마|발판)|뒤집어/, (f) => f.comeback]];
    function itemOk(x, f) {
        if (!f) return true; if (typeof x === "string") return factOk(x, f);
        for (const k of x.c || []) { const ok = TAG_OK[k]; if (ok && !ok(f)) return false; }
        const raw = x.t.replace(/\{[^}]*\}/g, ""); for (const [re, ok] of HARD_RULES) if (re.test(raw) && !ok(f)) return false; return true;
    }
    function factOk(t, f) { if (!f) return true; const raw = t.replace(/\{[^}]*\}/g, ""); if (/[0-9]/.test(raw.replace(/1점 차|한 점 차|1회/g, ""))) return false; for (const [re, ok] of FACT_RULES) if (re.test(raw) && !ok(f)) return false; return true; }
    // 사실에 맞는 문장만 골라 채움
    // freshOnly: 최근(약 한 시즌)에 쓴 문장뿐이면 null → 부르는 쪽이 사실만 적은 기본 문장을 씀
    function lnFact(b, V, f, freshOnly) { const L = LROOT(), a = L && L.L && L.L[b]; if (!a || !a.length) return null; const ok = a.filter((x) => itemOk(x, f)); for (let i = 0; i < 8 && ok.length; i++) { const raw = lnChoose(ok, freshOnly); if (!raw) return null; const t = fillT(raw, V); if (t) { lnMark(raw); return t; } } return null; }
    // 경기 내용 → SNS 상황 목록 [묶음, 태그, 끼움말, 예전 보통 글, 예전 욕설판]
    function gameSits(g) {
        const me = S.my, isH = g.h === me, mi = isH ? 1 : 0, oi = 1 - mi, ms = g.sc[mi], os = g.sc[oi], win = ms > os, lose = ms < os, df = Math.abs(ms - os), out = [];
        // 이닝마다 점수 흐름 (원정 초 → 홈 말)
        let a = 0, h = 0, led = false, trailed = false, lateLost = false; const n = Math.max(g.lines[0].length, g.lines[1].length);
        for (let i = 0; i < n; i++) { a += g.lines[0][i] || 0; const m1 = isH ? h - a : a - h; if (m1 > 0) led = true; if (m1 < 0) trailed = true; h += g.lines[1][i] || 0; const m2 = isH ? h - a : a - h; if (m2 > 0) { led = true; } if (m2 < 0) { trailed = true; if (i >= 6) lateLost = lateLost || led; } }
        const li = g.lines[1].length - 1, walkoff = isH && win && li >= 8 && g.lines[1][li] > 0 && ms - g.lines[1][li] <= os, extra = g.lines[0].length > 9;
        const myIds = Object.keys(g.box).filter((id) => P(id) && P(id).team === me);
        const hrs = myIds.filter((id) => g.box[id].hr > 0), hrN = hrs.reduce((t, id) => t + g.box[id].hr, 0);
        const hv = (id) => g.box[id].h * 2 + g.box[id].hr * 3 + g.box[id].rbi * 2; const heroId = myIds.filter((id) => g.box[id].pa > 0).sort((x, y) => hv(y) - hv(x))[0];
        const sp = P(g.side[mi].used[0]), spb = sp && g.pbox[sp.id], errs = (g.err || [0, 0])[oi];
        const st = streak(T(me).hist), sn = parseInt(st) || 0;
        const hrName = hrs.length ? P(pick(hrs)).name : "";
        if (walkoff) out.push(["WALKOFF", "끝내기", { 선수: heroId ? P(heroId).name : "" }, `끝내기라니… 오늘은 집에 못 가겠다`, `끝내기 미쳤다 씨발 ㅋㅋㅋ 오늘 집에 못 간다`]);
        if (win && trailed && !walkoff) out.push(["COMEBACK_WIN", "역전승", null]);
        const F = gameFacts(g);
        if (lose && F.lateBlown && F.bpEr >= 2 && F.relievers > 0) out.push(["BULLPEN_BLOWN", "불펜", null, `오늘 불펜 왜 그래`, null]);
        else if (lose && led) out.push(["COMEBACK_LOSE", "역전패", null]);
        if (extra && win) out.push(["EXTRA_WIN", "연장", null]); if (extra && lose) out.push(["EXTRA_LOSE", "연장", null]);
        if (win && df >= 6) out.push(["BLOWOUT_WIN", "대승", null, `${ms}-${os} 대승, 오늘은 편하게 봤다`, `${ms}-${os} 개박살 냈다 ㅋㅋ 존나 편하게 봤다`]);
        if (lose && df >= 6) out.push(["BLOWOUT_LOSE", "대패", null, `${os}점 주고 지는 건 너무했다`, `${os}점 처먹고 지는 건 씨발 너무하잖아`]);
        if (win && df === 1 && !walkoff) out.push(["ONERUN_WIN", "진땀승", null, `1점 차 지키느라 심장 떨렸다`, `1점 차 지키는데 씨발 심장 터지는 줄`]);
        if (lose && df === 1) out.push(["ONERUN_LOSE", "석패", null, `1점 차 패배가 제일 아프다`, `1점 차로 지는 게 제일 좆같다`]);
        if (win && os === 0) out.push(["SHUTOUT_WIN", "영봉승", null, `한 점도 안 줬다. 투수진 최고`, `한 점도 안 줬다. 투수진 존나 미쳤다`]);
        if (lose && ms === 0) out.push(["SHUTOUT_LOSE", "영봉패", null, `한 점도 못 내다니 타선 뭐 하냐`, `한 점도 못 내냐 타선 새끼들 뭐 하냐 씨발`]);
        if (lose && g.hits[mi] <= 3 && ms > 0) out.push(["NO_HIT_BATS", "타선침묵", null]);
        if (hrN >= 3 && win) out.push(["MULTI_HR", "홈런쇼", null]);
        else if (hrs.length) out.push(["HR", "홈런", { 선수: hrName }, `${hrName} 홈런 넘어가는 순간 소리 질렀다`, `${hrName} 홈런 넘어가는 순간 씨발 소리 질렀다`]);
        if (lose && errs >= 2) out.push(["ERROR", "실책", null]);
        if (spb && spb.outs >= 18 && spb.er <= 2) out.push(["ACE", "선발", { 선수: sp.name }, `${sp.name} ${Math.floor(spb.outs / 3)}이닝 ${spb.er}실점, 선발은 제 몫 했다`, `${sp.name} ${Math.floor(spb.outs / 3)}이닝 ${spb.er}실점, 선발은 존나 제 몫 했다`]);
        else if (spb && spb.outs < 12 && spb.er >= 4) out.push(["SP_EARLY", "선발", { 선수: sp.name }, `${sp.name} 오늘은 일찍 무너졌네…`, `${sp.name} 오늘 개같이 털렸네 씨발…`]);
        if (!g.post && sn >= 3 && /연승/.test(st)) out.push(["WIN_STREAK", "연승", { 연승: sn }]);
        if (!g.post && sn >= 3 && /연패/.test(st)) out.push(["LOSE_STREAK", "연패", { 연승: sn }]);
        if (lose && R() < 0.15) out.push(["MANAGER", "감독", null]);
        if (win && heroId && P(heroId).age <= 22 && hv(heroId) >= 6) out.push(["ROOKIE", "신인", { 선수: P(heroId).name }]);
        // 앞에서부터 쓰되 같은 경기에서 너무 몰리지 않게 섞음 (끝내기 · 역전은 항상 앞)
        const head = out.filter((x) => /WALKOFF|COMEBACK|BULLPEN/.test(x[0])), rest = out.filter((x) => !head.includes(x)).sort(() => Math.random() - 0.5);
        return { list: head.concat(rest), streak: sn, hero: heroId ? P(heroId).name : "", heroId, sp, spb, hrs, rookie: heroId && P(heroId).age <= 22 && hv(heroId) >= 6 };
    }
    // 입장권 값을 바꿨을 때 팬 반응 (하루에 한 번만)
    function ticketSns(up) { if (S.ticketSnsDn === S.dn) return; S.ticketSnsDn = S.dn; snsS(up ? "TICKET_UP" : "TICKET_DOWN", "입장권", { 내팀: T(S.my).short }); }
    function afterMyGame(g) {
        const me = S.my, isH = g.h === me, ms = isH ? g.sc[1] : g.sc[0], os = isH ? g.sc[0] : g.sc[1];
        const opp = T(isH ? g.a : g.h).short, win = ms > os, lose = ms < os;
        // [보통 글, 욕설판] — 제미나이 글이 없을 때 쓰는 예전 문장
        const W = [[`${opp} 잡았다! 오늘 타선 미쳤음`, `${opp} 씹어먹었다 ㅋㅋ 오늘 타선 존나 미쳤음`], [`이 맛에 야구 본다 ${ms}-${os}`, `씨발 이 맛에 야구 본다 ${ms}-${os}`], [`감독 용병술 오늘은 인정`, `감독 용병술 오늘은 존나 인정`], [`연승 가자!!`, `연승 가자 씨발!!`]];
        const L = [[`${os}점이나 주면 어떡함…`, `${os}점을 처주고 앉았네 씨발…`], [`오늘 불펜 왜 그래`, `불펜 새끼들 오늘 왜 저 지랄이냐`], [`감독님 라인업 좀…`, `감독 라인업 꼬라지 좀 봐라 씨발`], [`내일은 이기자 제발`, `내일은 좀 이겨라 제발 존나 답답하네`]];
        const D = [[`무승부라니 찝찝하다`, `무승부라니 좆같이 찝찝하다`], [`연장까지 가서 무승부…`, `연장까지 처가서 무승부냐 씨발…`]];
        const sit = gameSits(g), F = gameFacts(g), V = { 상대: opp, 내팀: T(me).short, 내점수: ms, 상대점수: os, 감독: S.mgr || "감독", 연승: sit.streak, 선수: sit.hero };
        const p1 = pick(win ? W : lose ? L : D);
        snsS(win ? "WIN" : lose ? "LOSE" : "DRAW", win ? "승리" : lose ? "패배" : "무승부", V, p1[0], p1[1], F);
        // 그날 경기 내용에 맞춘 팬 반응 (최대 3개)
        for (const x of sit.list.slice(0, 3)) snsS(x[0], x[1], Object.assign({}, V, x[2] || {}), x[3], x[4], F);
        // 순위가 바뀌었을 때
        const rk = standings().findIndex((x) => x.t.id === me) + 1;
        if (!g.post && S.lastRank && rk !== S.lastRank && R() < 0.4) snsS(rk < S.lastRank ? "RANK_UP" : "RANK_DOWN", "순위", Object.assign({}, V, { 순위: rk }), null, null, F);
        if (!g.post && S.lastRank && rk !== S.lastRank && (rk === 1 || rk === 10)) { const h = lnFill(rk === 1 ? "NEWS_FIRST" : "NEWS_LAST", V); if (h) news(h, rk === 1); }
        S.lastRank = rk;
        // 라이벌전: 팬 관심이 더 크게 움직임
        if (!g.post && RIVAL[g.h] === g.a) { const t = T(me), rr = S.rivalRec = S.rivalRec || { w: 0, l: 0, d: 0 }; rr[win ? "w" : lose ? "l" : "d"]++; t.fan = clamp(t.fan + (win ? 0.5 : lose ? -0.3 : 0), 0, 100);
            const pr = win || lose ? lnPair(win ? "SNSP_RIVAL_WIN" : "SNSP_RIVAL_LOSE", V, F) : null; if (pr) sns("라이벌전", pr.t, pr.x); else sns("라이벌전", pick(win ? [`${opp} 잡는 날은 기분이 두 배다`, `라이벌전 승리! 이 맛에 응원한다`, `${opp}한테만큼은 지면 안 되지. 잘했다`] : lose ? [`다른 데는 몰라도 ${opp}한테 지는 건 못 참겠다`, `라이벌전 패배는 유독 쓰리다…`, `다음 ${opp}전은 꼭 갚아 주자`] : [`라이벌전 무승부, 승부는 다음으로`, `${opp}과의 승부는 오늘도 팽팽했다`])); }
        g.miles = checkMiles(g);
        if (g.miles && g.miles.length) { const m0 = g.miles[0]; snsS("MILESTONE", "기록", Object.assign({}, V, { 선수: m0.name }), `${m0.name} ${m0.text}, 축하합니다`, `${m0.name} ${m0.text} 실화냐 존나 축하한다`, F); }      // 통산 기념 기록 팬 반응
        if (g.post || R() < 0.3) {
            const kind = g.post ? "POST" : sit.streak >= 4 && /연승/.test(streak(T(me).hist)) ? "STREAK_W" : sit.streak >= 4 && /연패/.test(streak(T(me).hist)) ? "STREAK_L" : sit.rookie && R() < 0.5 ? "ROOKIE" : win ? "WIN" : "LOSE";
            if (!ivMail(kind, Object.assign({}, V, kind === "ROOKIE" ? { 선수: sit.hero } : {}), `${opp}전 ${ms}-${os}`, F)) {
                const acts = win ? [{ label: "선수들이 잘해 줬습니다", k: "iv", v: { fan: 0.3, mor: 4 } }, { label: "우승까지 멈추지 않겠습니다", k: "iv", v: { fan: 1, mor: 1 } }, { label: "오늘 작전이 통했습니다", k: "iv", v: { fan: 0.3, mor: -2 } }]
                    : [{ label: "책임은 감독인 제게 있습니다", k: "iv", v: { fan: 0.6, mor: 3 } }, { label: "선수들이 더 집중해야 합니다", k: "iv", v: { fan: 0, mor: -5 } }, { label: "판정이 아쉬웠습니다", k: "iv", v: { fan: -0.6, mor: 1 } }];
                mail(5, 1, `기자 인터뷰 (${opp}전 ${ms}-${os})`, `기자: "${win ? "오늘 승리의 원동력은 무엇입니까?" : lose ? "오늘 패배를 어떻게 보십니까?" : "무승부를 어떻게 보십니까?"}"\n\n답변에 따라 팬 관심과 선수단 사기가 달라집니다.`, acts, { rec: 0 });
            }
        }
    }

    // ---- 기록 표시 ----
    const avg = (p) => (p.st.ab ? (p.st.h / p.st.ab).toFixed(3).replace(/^0/, "") : ".000");
    const ops = (p) => { const s = p.st; if (!s.pa) return 0; const obp = (s.h + s.bb) / s.pa, tb = s.h + s.d2 + 2 * s.d3 + 3 * s.hr, slg = s.ab ? tb / s.ab : 0; return obp + slg; };
    const era = (p) => (p.st.outs ? ((p.st.er * 27) / p.st.outs).toFixed(2) : "-.--");
    const ip = (p) => `${Math.floor(p.st.outs / 3)}${p.st.outs % 3 ? "." + (p.st.outs % 3) : ""}`;

    // ---- 순위 ----
    function standings() {
        const arr = S.teams.slice().sort((a, b) => pct(b) - pct(a) || (b.rs - b.ra) - (a.rs - a.ra));
        const top = arr[0];
        return arr.map((t, i) => ({ t, rank: i + 1, pct: pct(t), gb: i ? ((top.w - top.l) - (t.w - t.l)) / 2 : 0, l10: t.hist.slice(-10), strk: streak(t.hist) }));
    }
    const pct = (t) => (t.w + t.l ? t.w / (t.w + t.l) : 0);
    function streak(h) { if (!h.length) return "-"; const last = h[h.length - 1]; let n = 0; for (let i = h.length - 1; i >= 0 && h[i] === last; i--) n++; return n + (last === "W" ? "연승" : last === "L" ? "연패" : "무"); }

    // ---- 뉴스 문장 틀 (추천: 자동 생성) ----
    function gameNews(g) {
        const me = S.my, isH = g.h === me, ms = isH ? g.sc[1] : g.sc[0], os = isH ? g.sc[0] : g.sc[1];
        const opp = T(isH ? g.a : g.h);
        const mySide = isH ? 1 : 0;
        const ids = g.side[mySide].lu.map((x) => x.id);
        const hero = ids.slice().sort((a, b) => (g.box[b].h * 2 + g.box[b].hr * 3 + g.box[b].rbi * 2) - (g.box[a].h * 2 + g.box[a].hr * 3 + g.box[a].rbi * 2))[0];
        const hb = g.box[hero];
        const sp = P(g.side[mySide].used[0]), spb = g.pbox[sp.id];
        const tag = g.post ? `[${S.post ? S.post.cur.name : "포스트시즌"}] ` : RIVAL[g.h] === g.a ? "[라이벌전] " : "";
        const V = { 내팀: T(me).short, 상대: opp.short, 점수: `${ms}-${os}` }, F = gameFacts(g);
        if (g.tie || ms === os) news(`${tag}${lnFact("NEWS_DRAW", V, F, true) || `${T(me).short}, ${opp.short}와 ${ms}-${os} 무승부`}`);      // 무승부 기사 제목 (제미나이 글, 없으면 사실 문장)
        else if (ms > os) news(`${tag}${lnFact("NEWS_WIN", V, F, true) || `${T(me).short}, ${opp.short}에 ${ms}-${os} 승리`}… ${P(hero).name} ${hb.h}안타${hb.hr ? ` ${hb.hr}홈런` : ""} ${hb.rbi}타점`, g.post);
        else news(`${tag}${lnFact("NEWS_LOSE", V, F, true) || `${T(me).short}, ${opp.short}에 ${ms}-${os} 패배`}… 선발 ${sp.name} ${Math.floor(spb.outs / 3)}이닝 ${spb.er}실점`, g.post);
        const s = streak(T(me).hist), sn = parseInt(s) || 0;
        if (!g.post && /^[5-9]|^1\d/.test(s)) news(lnFact(/연승/.test(s) ? "NEWS_STREAK_W" : /연패/.test(s) ? "NEWS_STREAK_L" : "-", Object.assign({ 연승: sn }, V), F) || `${T(me).short} ${s} 행진`);
        // 우리 선수 홈런 · 선발 호투 기사 (가끔)
        for (const id of ids) { const b = g.box[id]; if (b && b.hr > 0 && P(id).st.hr >= 10 && R() < 0.35) { const h = lnFact("NEWS_HR", { 선수: P(id).name, 호: P(id).st.hr + "호" }, F); if (h) { news(h); break; } } }
        if (spb && spb.outs >= 21 && spb.er <= 1 && R() < 0.6) { const h = lnFact("NEWS_PITCH", { 선수: sp.name }, F); if (h) news(`${h} (${Math.floor(spb.outs / 3)}이닝 ${spb.er}실점)`); }
    }

    // ---- 하루 진행 ----
    function todayGames() { return S.sched[S.dn] || []; }
    function myGameToday() {
        if (S.phase === "post") { const e = S.post && S.post.today; return e && !e.done && (e.h === S.my || e.a === S.my) && S.post.playedDn !== S.dn ? e : null; }
        return todayGames().find((x) => !x.done && (x.h === S.my || x.a === S.my)) || null;
    }

    // 다음에 할 일 → 진행 단추 이름
    function nextAction() {
        if (S.phase === "off" && !blocking().length) return S.offDay >= 14 ? { k: "newSeason", label: "다음 시즌 시작" } : { k: "next", label: `오프시즌 ${S.offDay + 1}/14일` };
        if (blocking().length) return { k: "decide", label: `결정 필요 (${blocking().length})` };
        if (S.droom && !S.droom.done) return { k: "draft", label: "드래프트 진행 중" };
        const mg = myGameToday();
        if (mg && !S.lineupOk && S.opt.autoLu && !lineupProblems(S.my).length) S.lineupOk = true;     // 설정: 문제 없으면 자동 확정
        if (mg) {
            if (!S.lineupOk) return { k: "lineup", label: "경기 준비 (라인업 확인)" };
            return { k: "play", label: "경기 시작" };
        }
        if (S.phase === "camp") return { k: "skip", label: "개막전까지 진행" };
        if (S.phase === "post") return myAlive() ? { k: "next", label: "포스트시즌 다음 날" } : { k: "skip", label: "포스트시즌 끝까지 진행" };
        return { k: "next", label: "다음 날로" };
    }

    function myAlive() { const pr = S.post; if (!pr || pr.over) return false; for (let i = pr.ri; i < pr.rounds.length; i++) { const r = pr.rounds[i]; if (r.hi === S.my || r.lo === S.my) return true; } return false; }
    // 여러 날을 한 번에 (캠프 · 탈락 뒤 포스트시즌 · 오프시즌)
    function skipDays() {
        const ph = S.phase; let n = 0;
        while (n++ < 80 && S.phase === ph && !blocking().length && !myGameToday()) {
            if (ph === "off" && S.offDay >= 14) break;
            if (ph === "post" && myAlive()) break;
            endDay();
        }
        save();
    }
    // 하루를 끝냄 (내 경기 이외 경기 진행 · 회복 · 사건)
    function endDay() {
        if (S.phase === "season") {
            for (const e of todayGames()) if (!e.done) {
                if (R() < 0.025 && S.dn < S.lastDn - 3) { rainout(e); continue; }
                const g = newMatch(e.h, e.a); simToEnd(g); commitMatch(g, e);
            }
        } else if (S.phase === "post") postDay();
        else if (S.phase === "off") { offDaily(); labDaily(); S.dn++; S.lineupOk = false; return; }
        daily(); labDaily();
        S.dn++;
        S.lineupOk = false;
        const mt = T(S.my); if (!spReady(P(mt.sp))) mt.sp = nextSP(S.my);       // 내 구단 선발도 로테이션대로
        dayStart();
    }
    function rainout(e) {
        e.done = true; e.res = { rain: true };
        let d = S.lastDn + 1; while (wday(d) === 1) d++;
        (S.sched[d] = S.sched[d] || []).push({ h: e.h, a: e.a, done: false, res: null });
        S.lastDn = Math.max(S.lastDn, d);
        if (e.h === S.my || e.a === S.my) mail(6, 2, `우천 취소: ${T(e.h).short} - ${T(e.a).short}`, `오늘 경기는 비로 취소되었습니다.\n재편성 일자: ${fmt(d)}`, null);
    }
    // 매일 처리: 피로 회복, 부상 회복, 복귀 알림
    function daily() {
        const off = !todayGames().some((x) => x.h === S.my || x.a === S.my);
        // 어제 쉬게 한 선수를 라인업에 되돌림
        for (const rs of S.restSwap || []) { const lu = T(S.my).lineup, x = lu.find((y) => y.id === rs.sub), o = P(rs.orig); if (x && o && o.team === S.my && o.lvl === 1 && !o.inj && !lu.some((y) => y.id === rs.orig)) x.id = rs.orig; }
        S.restSwap = [];
        for (const id in S.players) {
            const p = S.players[id];
            const cb = p.team !== null && T(p.team) ? (T(p.team).coach.cond.lv - 50) / 25 : 0;
            // 야수: 오늘 뛰었으면 조금, 쉬었으면 많이 회복 (피로가 높을수록 회복 폭도 큼)
            p.fat = clamp(p.fat - (p.pos === "P" ? (p.role === "SP" ? 14 : 22) : p.pd === S.dn ? 2 + p.fat * 0.04 : 8 + p.fat * 0.1) - cb, 0, 100);
            p.rest = false;
            if (p.inj && S.dn + 1 >= p.inj.ret) {
                const was = p.inj; p.inj = null;
                if (p.team === S.my) {
                    const acts = p.lvl === 2 ? [{ label: `${p.name} 1군 등록`, k: "callup", v: { down: weakestSame(p), up: p.id } }, { label: "2군에서 실전 감각 더 쌓기", k: "keep", v: {} }] : null;
                    mail(2, 2, `${p.name} 부상 회복 (${was.name})`, `${p.name}이(가) 훈련에 정상 합류했습니다.` + (acts ? `\n1군 복귀를 원하면 함께 내려갈 선수를 추천했습니다: ${P(acts[0].v.down) ? P(acts[0].v.down).name : "-"}` : ""), acts && acts[0].v.down ? acts : null, { rec: 0 });
                } else if (p.lvl === 2 && R() < 0.8) { const w = weakestSame(p); if (w && P(w).downUntil <= S.dn) swapLevels(w, p.id); }
            }
        }
        for (const k in S.events) if (k.startsWith("recheck") && S.events[k] === S.dn + 1) { const p = P(+k.slice(7)); delete S.events[k]; if (p && p.inj && p.lvl === 1) injuryMail(p); }
    }
    function weakestSame(p) {
        const pool = lvl1(p.team).map(P).filter((q) => (p.pos === "P") === (q.pos === "P") && q.id !== p.id);
        const same = pool.filter((q) => q.pos === p.pos);
        const l = (same.length ? same : pool).sort((a, b) => ovr(a) - ovr(b));
        return l[0] ? l[0].id : null;
    }

    // 날이 밝으면: 단계 전환 · 고정 사건 · 휴식 권고
    function dayStart() {
        // 급하지 않은 결정은 3일 지나면 닫음
        for (const m of S.inbox) if (m.acts && !m.done && !m.block && S.dn - m.dn >= 3) { m.done = true; m.res = "기한 지남"; }
        if (S.phase === "camp" && S.dn >= S.openDn) {
            S.phase = "season";
            news(`${S.year} 시즌 개막! 10개 구단 144경기 대장정`, true);
            const opp = myGameToday();
            mail(1, 2, "개막 전력 분석", openingReport(), null);
            void opp;
        }
        if (S.phase === "season") {
            const ev = S.events;
            if (S.dn === ev.allstar) { const st = standings(); news(`올스타전 개최 — 전반기 1위 ${st[0].t.short} (${st[0].t.w}승 ${st[0].t.l}패)`, true); mail(6, 1, "올스타 휴식기", "7월 10일부터 13일까지 리그 경기가 없습니다. 선수단 피로가 크게 회복됩니다.", null); for (const id in S.players) S.players[id].fat = Math.max(0, S.players[id].fat - 30); }
            if (S.dn === ev.deadline) mail(4, 2, "트레이드 마감일", "오늘이 트레이드 마감일입니다. 이후에는 다른 구단과 선수 교환을 할 수 없습니다.\n트레이드는 포스트시즌이 끝난 뒤 오프시즌에 다시 열립니다.", null);
            if (S.dn === ev.draft) draftMail(); else if (wday(S.dn) === 1) drWeek();
            const myG = T(S.my).w + T(S.my).l + T(S.my).d;
            if (myG === 125 && !ev.check) { ev.check = true; mail(1, 2, "125경기 점검 보고", checkReport(), null); }
            if (wday(S.dn) === 1) for (const t of S.teams) if (t.id !== S.my && lvl1(t.id).length < 28) balance(t.id);   // AI 구단 1군 채우기
            if (wday(S.dn) === 1) { const nx = nextOppName(); const an = nx ? lnFill("MAIL_ANALYSIS", { 상대: nx }) : null; mail(1, 1, `주간 보고 (${fmt(S.dn)})`, (an ? an + "\n\n" : "") + weeklyReport(), null); }
            if (myG > 0 && myG % 30 === 0 && S.ownerSent !== myG) { S.ownerSent = myG; const t = T(S.my), pc = t.w / Math.max(1, t.w + t.l);
                const o = pc >= 0.55 ? lnFill("MAIL_OWNER_GOOD", {}) : pc <= 0.45 ? lnFill("MAIL_OWNER_BAD", {}) : null; if (o) mail(0, 2, "구단주 메시지", o + `\n\n지금 성적: ${t.w}승 ${t.l}패 ${t.d}무`, null);
                const f = t.money >= 0 ? lnFill("MAIL_FINANCE_OK", {}) : null; if (f) mail(4, 1, "월간 재정 보고", f + `\n\n보유 자금: ${t.money.toFixed(1)}억원`, null);
                if (t.fan >= 55) { const pr = lnFill("MAIL_PR", {}); if (pr) mail(5, 1, "홍보팀 보고", pr + `\n\n팬 관심도: ${t.fan.toFixed(0)}`, null); } }
            const mine = todayGames().find((x) => !x.done && (x.h === S.my || x.a === S.my));
            if (mine && R() < 0.025 && S.dn < S.lastDn - 3) rainout(mine);
            restAdvice(); cashCheck();
            if (S.dn <= ev.deadline && wday(S.dn) === 2 && R() < 0.25) aiTrade();
            if (S.dn < ev.deadline && wday(S.dn) === 4 && R() < 0.3) aiOffer();
            if (seasonOver()) startPost();
        }
        if (S.phase === "post" && S.post && S.post.over) endSeason();
    }
    function seasonOver() { for (const d in S.sched) for (const e of S.sched[d]) if (!e.done) return false; return true; }

    function restAdvice() {
        const t = T(S.my);
        for (const x of t.lineup) {
            const p = P(x.id); if (!p || p.inj) continue;
            const last = S.restSent[p.id] || -99;
            if (p.fat >= 68 && S.dn - last >= 10) {
                S.restSent[p.id] = S.dn;
                mail(2, 2, `휴식 권고: ${p.name} (피로 ${Math.round(p.fat)})`, `${lnFill("MAIL_MEDICAL_REST", { 선수: p.name }) || `${p.name}의 피로가 높습니다. 오늘 하루 쉬게 하면 부상 위험이 줄어듭니다.`}\n피로 ${Math.round(p.fat)} · 지금 기록: 타율 ${avg(p)} · ${p.st.hr}홈런`, [{ label: "오늘 휴식 (선발 제외)", k: "rest", v: { id: p.id } }, { label: "그대로 출전", k: "keep", v: {} }], { rec: 0 });
            }
        }
    }
    function teamSummary(tid) {
        const t = T(tid), st = standings().find((x) => x.t.id === tid);
        const bats = lvl1(tid).map(P).filter((p) => p.pos !== "P" && p.st.pa >= 20).sort((a, b) => ops(b) - ops(a)).slice(0, 3);
        const pits = lvl1(tid).map(P).filter((p) => p.pos === "P" && p.st.outs >= 15).sort((a, b) => parseFloat(era(a)) - parseFloat(era(b))).slice(0, 2);
        return `${t.name}: ${st.rank}위 ${t.w}승 ${t.l}패 ${t.d}무 (승률 ${st.pct.toFixed(3)}, 1위와 ${st.gb}경기 차)\n득점 ${t.rs} · 실점 ${t.ra}\n타선 중심: ${bats.map((p) => `${p.name} ${avg(p)}/${p.st.hr}홈런`).join(", ") || "-"}\n마운드: ${pits.map((p) => `${p.name} ERA ${era(p)}`).join(", ") || "-"}`;
    }
    // 다음 상대 구단 이름 (일정에서 찾음)
    function nextOppName() { for (let d = S.dn; d < S.dn + 10; d++) { const e = (S.sched[d] || []).find((x) => x.h === S.my || x.a === S.my); if (e) return T(e.h === S.my ? e.a : e.h).short; } return ""; }
    function weeklyReport() { return teamSummary(S.my) + `\n최근 10경기: ${T(S.my).hist.slice(-10).join("") || "-"}`; }
    function checkReport() {
        const st = standings(), me = st.find((x) => x.t.id === S.my), fifth = st[4];
        const left = 144 - (me.t.w + me.t.l + me.t.d);
        return teamSummary(S.my) + `\n\n남은 경기: ${left}\n5위(${fifth.t.short})와 승차: ${(((me.t.w - me.t.l) - (fifth.t.w - fifth.t.l)) / 2).toFixed(1)}\n${me.rank <= 5 ? "가을야구 진출선 안에 있습니다." : "가을야구 진출선 밖입니다."}`;
    }
    function openingReport() {
        const rank = S.teams.map((t) => ({ t, v: lvl1(t.id).map(P).reduce((s, p) => s + ovr(p), 0) / 28 })).sort((a, b) => b.v - a.v);
        const i = rank.findIndex((x) => x.t.id === S.my) + 1;
        return `전력 분석팀 예상 순위: ${i}위\n상위 예상: ${rank.slice(0, 3).map((x) => x.t.short).join(", ")}\n\n${T(S.my).name} 주전 평균 능력: ${rank[i - 1].v.toFixed(1)}`;
    }

    // ---- v0.33 신인 드래프트: 후보 60명 · 5라운드 · 시즌 내내 관찰하면 평가가 정확해짐 ----
    const DR_ROUND = 5, DR_CLASS = 60, DR_FOCUS = 3;
    function makeClass() {
        clearClass(); const ids = [], rep = {};
        for (let k = 0; k < DR_CLASS; k++) {
            const pos = R() < 0.45 ? "P" : pick(["C", "1B", "2B", "3B", "SS", "SS", "LF", "CF", "CF", "RF"]), age = R() < 0.65 ? ri(18, 19) : ri(21, 23), p = newPlayer(pos, 2, age);
            const pot = clamp(Math.round(74 - 27 * Math.pow(k / (DR_CLASS - 1), 0.6) + (R() + R() + R() - 1.5) * 9), 36, 80), want = clamp(Math.round(pot - (age <= 19 ? 24 : 17) + (R() - 0.5) * 8), 25, 56), d = want - ovr(p);
            for (const a of pos === "P" ? ["stf", "ctl", "sta"] : ["con", "pow", "eye", "spd", "def"]) p[a] = clamp(p[a] + d, 20, 70);
            hand(p); p.pot = Math.max(pot, ovr(p) + 2); p.role = pos === "P" ? (p.sta >= 42 ? "SP" : "RP") : null; p.team = null; p.lvl = 0; p.sal = 0.3; p.yrs = 4; S.players[p.id] = p; ids.push(p.id);
            rep[p.id] = { a: ri(20, 45) + (k < 12 ? 10 : 0), e: Math.round((R() + R() + R() - 1.5) * 22), c: Math.round((R() - 0.5) * 14) };      // a 정확도(%) · e 잠재 평가 오차 · c 현재 평가 오차
        }
        S.dcls = { y: S.year, ids, rep, focus: [], fav: [] }; S.droom = null;
    }
    function clearClass() { if (S.dcls) for (const id of S.dcls.ids) if (P(id) && P(id).team === null && !(S.draftRes && Object.values(S.draftRes).some((l) => l.includes(id)))) delete S.players[id]; S.dcls = null; }
    function drEst(id) {      // 우리 스카우트가 보는 값 (정확도가 낮을수록 실제와 다를 수 있고 범위가 넓음)
        const p = P(id), r = S.dcls.rep[id], m = 1 - r.a / 100, pot = p.pot + r.e * m, cur = ovr(p) + r.c * m, w = 2 + m * 9, w2 = 1 + m * 6, rg = (v, x) => [Math.round(clamp(v - x, 20, 80)), Math.round(clamp(v + x, 20, 80))];
        return { a: Math.round(r.a), pot, cur, potR: rg(pot, w), curR: rg(cur, w2), v: pot + cur * 0.25 };
    }
    const TOOL = { con: "맞히는 재주", pow: "장타력", eye: "선구안", spd: "빠른 발", def: "안정된 수비", stf: "강한 구위", ctl: "좋은 제구", sta: "긴 이닝을 버틸 체력" };
    function drNote(id) {
        const p = P(id), e = drEst(id), ks = (p.pos === "P" ? ["stf", "ctl", "sta"] : ["con", "pow", "eye", "spd", "def"]).slice().sort((a, b) => p[b] - p[a]); if (e.a < 45) return "더 지켜봐야 합니다";
        return `장점 ${TOOL[ks[0]]}${e.a >= 65 ? ` · 약점 ${TOOL[ks[ks.length - 1]].replace(/^(강한|좋은|안정된|빠른|긴) /, "")}` : ""}${p.age <= 19 ? " · 오래 키울 고졸" : " · 빨리 쓸 대졸"}`;
    }
    const drLeft = () => (S.dcls ? S.dcls.ids.filter((id) => P(id) && !(S.droom && S.droom.log.some((x) => x[1] === id))) : []);
    function drFocus(id) { const f = S.dcls.focus, i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else { f.push(id); if (f.length > DR_FOCUS) f.shift(); } }
    function drFav(id) { const f = S.dcls.fav, i = f.indexOf(id); if (i >= 0) f.splice(i, 1); else f.push(id); }
    function drWeek() {      // 매주: 집중 관찰 3명은 +12%p, 빈자리는 스카우트가 평가 높은 선수를 +5%p 씩, 나머지는 +0.4%p
        if (!S.dcls || S.droom) return; const c = S.dcls; c.focus = c.focus.filter((id) => c.rep[id].a < 92);
        const t = c.focus.slice(), rest = c.ids.filter((id) => !t.includes(id) && c.rep[id].a < 75).sort((a, b) => drEst(b).v - drEst(a).v); while (t.length < DR_FOCUS && rest.length) t.push(rest.shift());
        for (const id of c.ids) c.rep[id].a = Math.min(92, c.rep[id].a + (c.focus.includes(id) ? 12 : t.includes(id) ? 5 : 0.4));
    }
    function draftMail() {
        if (!S.dcls) makeClass(); const top = S.dcls.ids.slice().sort((a, b) => drEst(b).v - drEst(a).v).slice(0, 6);
        const ord = standings().map((x) => x.t.id).reverse(), n = ord.indexOf(S.my) + 1; S.dord = ord;
        mail(3, 3, `${S.year + 1} 신인 드래프트`, `${lnFill("MAIL_SCOUT", { 선수: P(top[0]).name }) || ""}\n\n후보 ${S.dcls.ids.length}명 · ${DR_ROUND}라운드 · 지금 순위의 역순으로 지명합니다. 우리는 라운드마다 ${n}번째입니다.\n\n우리 스카우트의 상위 평가\n${top.map((id, i) => { const p = P(id), e = drEst(id); return `${i + 1}. ${p.name} (${POS_KO[p.pos]}, ${p.age}세) 잠재 ${e.potR[0]}~${e.potR[1]} · 정확도 ${e.a}%`; }).join("\n")}\n\n지명한 선수는 시즌이 끝나면 2군에 합류합니다.`,
            [{ label: "스카우트팀에 모두 맡기기", k: "draftAuto", v: {} }, { label: "드래프트장에서 직접 지명", k: "draftRoom", v: {} }], { rec: 0, block: true });
        news(`${S.year + 1} 신인 드래프트 개최`);
    }
    function drOpen() { if (!S.dcls) makeClass(); S.droom = { ord: S.dord || standings().map((x) => x.t.id).reverse(), log: [], done: false }; }
    const drClock = () => { const d = S.droom; return d && !d.done ? d.ord[d.log.length % d.ord.length] : null; };
    const drNeed = (tid, id) => { const p = P(id), n = teamView().need[tid][slotOf(p)] || 0, same = S.droom.log.filter((x) => x[0] === tid && slotOf(P(x[1])) === slotOf(p)).length; return (n < -3 ? 3 : n > 3 ? -2 : 0) - same * 4; };
    function drBest(tid) {      // 구단마다 스카우트 눈이 달라 같은 후보도 다르게 평가
        const L = drLeft(), f = tid === S.my ? (id) => drEst(id).v + (S.dcls.fav.includes(id) ? 5 : 0) + drNeed(tid, id) : (id) => P(id).pot + ovr(P(id)) * 0.25 + (hash01(id * 31 + tid, 7) - 0.5) * 15 + drNeed(tid, id);
        let b = null, bv = -1e9; for (const id of L) { const v = f(id); if (v > bv) { bv = v; b = id; } } return b;
    }
    function drTake(id) { const d = S.droom, tid = drClock(); if (tid === null || !drLeft().includes(id)) return false; d.log.push([tid, id, Math.round(drEst(id).pot)]); if (d.log.length >= d.ord.length * DR_ROUND || !drLeft().length) drFinish(); return true; }
    function drToMe() { let n = 0; while (drClock() !== null && drClock() !== S.my && n++ < 60) drTake(drBest(drClock())); }
    function drAuto() { if (!S.droom) drOpen(); let n = 0; while (drClock() !== null && n++ < 80) drTake(drBest(drClock())); }
    function drFinish() {
        const d = S.droom; d.done = true; S.draftRes = {}; for (const [t, id] of d.log) (S.draftRes[t] = S.draftRes[t] || []).push(id);
        const mine = d.log.map((x, i) => [Math.floor(i / d.ord.length) + 1, i + 1, x[1], x[2]]).filter((x) => d.ord[(x[1] - 1) % d.ord.length] === S.my), c = S.dcls;
        d.view = d.log.map((x, i) => ({ r: Math.floor(i / d.ord.length) + 1, n: i + 1, t: x[0], id: x[1], name: P(x[1]).name, pos: P(x[1]).pos, age: P(x[1]).age, est: x[2] }));
        (S.dhist = S.dhist || []).push(...mine.map((x) => ({ y: S.year + 1, r: x[0], n: x[1], id: x[2], name: P(x[2]).name, pos: P(x[2]).pos, est: x[3] }))); if (S.dhist.length > 60) S.dhist.splice(0, S.dhist.length - 60);
        const f = P(d.log[0][1]); news(`${S.year + 1} 신인 드래프트 전체 1순위 — ${f.name} (${POS_KO[f.pos]}), ${T(d.log[0][0]).short}`, true);
        mail(3, 2, "드래프트 결과", `우리 지명\n${mine.map((x) => `${x[0]}라운드 (전체 ${x[1]}번) ${P(x[2]).name} — ${POS_KO[P(x[2]).pos]}, ${P(x[2]).age}세, 잠재 평가 약 ${x[3]}`).join("\n")}\n\n시즌이 끝나면 2군에 합류합니다. 드래프트 탭에서 지난 지명 선수가 어떻게 자랐는지 볼 수 있습니다.`, null);
        const keep = new Set(d.log.map((x) => x[1])); for (const id of c.ids) if (!keep.has(id)) delete S.players[id]; S.dcls = null;
    }
    // 지명 선수 합류 · 선수단이 너무 커지면 정리 (다른 구단은 자동, 우리는 추천 메일)
    const keepVal = (p) => Math.max(ovr(p), p.age <= 24 ? p.pot - 10 : p.age <= 27 ? p.pot - 18 : 0) - Math.max(0, p.age - 32) * 1.5;
    const trimList = (tid, n) => { const t = T(tid), k = t.roster.length - n; return k <= 0 ? [] : lvl2(tid).map(P).filter((p) => !p.fgn && !(p.car && p.car.y < 1 && p.age <= 23)).sort((a, b) => keepVal(a) - keepVal(b)).slice(0, k).map((p) => p.id); };
    function draftJoin() {
        for (const t of S.teams) { for (const id of S.draftRes[t.id] || []) { const p = P(id); if (!p) continue; p.team = t.id; p.lvl = 2; p.sal = 0.3; p.yrs = 4; if (p.pos === "P" && !p.role) p.role = "RP"; t.roster.push(id); } fixRotation(t.id); if (t.id !== S.my) for (const id of trimList(t.id, 46)) releasePlayer(id, true); }
        S.draftRes = null; S.droom = null;
        const out = trimList(S.my, 48); if (out.length) mail(4, 2, `선수단 정리 (${T(S.my).roster.length}명)`, `신인이 합류해 선수단이 커졌습니다. 구단은 48명 안팎을 권합니다.\n\n방출 추천\n${out.map((id) => { const p = P(id); return `${p.name} (${POS_KO[p.pos]}, ${p.age}세) 종합 ${ovr(p)} · 잠재 ${p.pot}`; }).join("\n")}`, [{ label: "추천대로 방출", k: "trim", v: { ids: out } }, { label: "모두 데리고 있기", k: "keep", v: {} }], { rec: 0, block: true });
    }

    // ---- 포스트시즌 ----
    // 5위 결정전(4위 1승 안고 2선승) → 준PO 3선승 → PO 3선승 → 결승 4선승
    function startPost() {
        S.phase = "post";
        const st = standings().map((x) => x.t.id);
        S.post = { seeds: st.slice(0, 5), rounds: [
            { name: "와일드카드 결정전", hi: st[3], lo: st[4], need: 2, wh: 1, wl: 0 },
            { name: "준플레이오프", hi: st[2], lo: null, need: 3, wh: 0, wl: 0 },
            { name: "플레이오프", hi: st[1], lo: null, need: 3, wh: 0, wl: 0 },
            { name: "한국시리즈", hi: st[0], lo: null, need: 4, wh: 0, wl: 0 },
        ], ri: 0, gameNo: 0, today: null, over: false, champ: null };
        S.post.cur = S.post.rounds[0];
        const me = st.indexOf(S.my) + 1;
        news(`정규시즌 종료 — 1위 ${T(st[0]).short}, 가을야구 진출: ${st.slice(0, 5).map((id) => T(id).short).join(" · ")}`, true);
        mail(0, 2, "정규시즌 종료", `최종 순위 ${me}위 (${T(S.my).w}승 ${T(S.my).l}패 ${T(S.my).d}무)\n` + (me <= 5 ? `포스트시즌에 진출했습니다. ${me === 1 ? "한국시리즈에 직행합니다." : ""}` : "포스트시즌 진출에 실패했습니다. 포스트시즌은 관전만 합니다.") + ((t) => (t ? "\n\n구단주: " + t : ""))(lnFill(me <= 5 ? "SEASON_END_GOOD" : "SEASON_END_BAD", {})), null);
        { const V = { 내팀: T(S.my).short, 순위: me }; if (me <= 5) { const h = lnFill("NEWS_POST", V); if (h) news(h, true); snsS("POST", "가을야구", V); } else snsS("SEASON_END_BAD", "시즌종료", V); }
        if (me <= 5) mail(0, 2, "포스트시즌 엔트리 추천안", "현재 1군 28명을 그대로 포스트시즌 엔트리로 쓰는 안을 추천합니다.\n(부상 선수는 경기마다 자동으로 대체 후보가 제안됩니다)", [{ label: "추천 엔트리 확정", k: "postRoster", v: {} }], { rec: 0 });
        for (const id in S.players) S.players[id].fat = Math.max(0, S.players[id].fat - 40);
        S.dn++;
        setPostToday();
    }
    function setPostToday() {
        const pr = S.post, c = pr.cur;
        if (c.lo === null || c.lo === undefined) { pr.today = null; return; }
        const hiHome = [1, 1, 0, 0, 1, 1, 0][c.wh + c.wl] ?? 1;
        pr.today = { h: hiHome ? c.hi : c.lo, a: hiHome ? c.lo : c.hi, done: false, res: null, post: true };
    }
    function postDay() {
        const pr = S.post; if (!pr || pr.over) return;
        const e = pr.today;
        if (pr.playedDn === S.dn) return;          // 오늘 이미 한 경기
        if (e && !e.done) { const g = newMatch(e.h, e.a, true); simToEnd(g); commitMatch(g, e); postResult(e); }
        else if (e && e.done && !e.counted) postResult(e);
    }
    function postResult(e) {
        const pr = S.post, c = pr.cur; if (e.counted) return; e.counted = true; pr.playedDn = S.dn;
        const hiWin = (e.res.sc[1] > e.res.sc[0]) === (e.h === c.hi);
        if (hiWin) c.wh++; else c.wl++;
        if (c.wh >= c.need || c.wl >= c.need) {
            const win = c.wh >= c.need ? c.hi : c.lo, lose = win === c.hi ? c.lo : c.hi;
            news(`${c.name}: ${T(win).short} 승리 (${Math.max(c.wh, c.wl)}승 ${Math.min(c.wh, c.wl)}패)`, true);
            if (win === S.my || lose === S.my) mail(0, 2, `${c.name} ${win === S.my ? "통과!" : "탈락"}`, `${T(win).name}이(가) ${T(lose).name}을(를) 꺾었습니다.`, null);
            if (lose === S.my) snsS("POST_OUT", "탈락", { 상대: T(win).short, 내팀: T(S.my).short });
            pr.ri++;
            if (pr.ri >= pr.rounds.length) { pr.over = true; pr.champ = win; pr.today = null; S.champ.push({ y: S.year, t: win }); news(`🏆 ${S.year} 한국시리즈 우승: ${T(win).name}!`, true); if (win === S.my) { S.titles++; const V = { 내팀: T(S.my).short }; const h = lnFill("NEWS_CHAMP", V); if (h) news(h, true); snsS("CHAMP", "우승", V); } return; }
            pr.cur = pr.rounds[pr.ri]; pr.cur.lo = win;
        }
        setPostToday();
    }

    // ---- 시즌 종료 · 성장 · 시상 ----
    function endSeason() {
        try { yearLog(); } catch (e) { }
        S.phase = "off";
        const all = Object.values(S.players).filter((p) => p.team !== null);
        const bat = all.filter((p) => p.pos !== "P" && p.st.pa >= 400).sort((a, b) => ops(b) - ops(a))[0];
        const pit = all.filter((p) => p.pos === "P" && p.st.outs >= 400).sort((a, b) => parseFloat(era(a)) - parseFloat(era(b)))[0];
        const hrK = all.filter((p) => p.pos !== "P").sort((a, b) => b.st.hr - a.st.hr)[0];
        const aw = [];
        if (bat) aw.push(`MVP: ${bat.name} (${T(bat.team).short}) 타율 ${avg(bat)} ${bat.st.hr}홈런 ${bat.st.rbi}타점`);
        if (pit) aw.push(`최고 투수: ${pit.name} (${T(pit.team).short}) ERA ${era(pit)} ${pit.st.w}승`);
        if (hrK) aw.push(`홈런왕: ${hrK.name} (${T(hrK.team).short}) ${hrK.st.hr}개`);
        news("시즌 시상식 — " + aw.join(" / "), true);
        try { seasonRecords(); } catch (e) { }
        { const awT = []; const add = (b, p) => { if (p) { const t = lnFill(b, { 선수: p.name }); if (t) awT.push(t); } };
          add("AWARD_MVP", bat); add("AWARD_HR", hrK); add("AWARD_WINS", all.filter((p) => p.pos === "P").sort((a, b) => b.st.w - a.st.w)[0]);
          add("AWARD_AVG", all.filter((p) => p.pos !== "P" && p.st.pa >= 400).sort((a, b) => b.st.h / Math.max(1, b.st.ab) - a.st.h / Math.max(1, a.st.ab))[0]);
          add("AWARD_SAVES", all.filter((p) => p.pos === "P").sort((a, b) => b.st.sv - a.st.sv)[0]);
          add("AWARD_ROOKIE", all.filter((p) => p.age <= 23 && p.car && p.car.y <= 1 && (p.st.pa >= 200 || p.st.outs >= 150)).sort((a, b) => ovr(b) - ovr(a))[0]);
          S.awardText = awT; }
        // 성장 · 노화 · 은퇴
        const grow = [], retire = [];
        for (const p of all) {
            p.car.y++;
            const keys = p.pos === "P" ? ["stf", "ctl", "sta"] : ["con", "pow", "eye", "spd", "def"];
            let delta = p.age <= 24 ? ri(1, 4) : p.age <= 29 ? ri(-1, 2) : p.age <= 32 ? ri(-2, 1) : ri(-4, 0);
            if (ovr(p) >= p.pot && delta > 0) delta = ri(0, 1);
            const cl = T(p.team).coach[p.pos === "P" ? "pit" : "bat"].lv;
            if (p.age <= 29) delta += Math.round((cl - 50) / 18);
            for (const k of keys) p[k] = clamp(p[k] + delta + ri(-1, 1), 20, 80);
            p.age++;
            if (p.team === S.my && delta >= 3) grow.push(`${p.name} +${delta}`);
            if (p.age >= 37 && R() < 0.5) retire.push(p);
        }
        for (const p of retire) {
            { const c = { name: p.name, team: p.team, y: S.year }; for (const k of CAR_K) c[k] = carTot(p, k); if (c.hr >= 150 || c.h >= 1200 || c.w >= 80 || c.sv >= 100 || c.pk >= 1000) { (S.legends = S.legends || []).push(c); if (S.legends.length > 60) S.legends.sort((a, b) => (b.h + b.hr * 5 + b.w * 12 + b.pk) - (a.h + a.hr * 5 + a.w * 12 + a.pk)).length = 60; } }
            const t = T(p.team); t.roster = t.roster.filter((id) => id !== p.id); t.rot = t.rot.filter((id) => id !== p.id); t.lineup = t.lineup.filter((x) => x.id !== p.id); if (t.sp === p.id) t.sp = null;
            const rep = newPlayer(p.pos, 2, ri(19, 23)); rep.team = t.id; rep.role = p.role; S.players[rep.id] = rep; t.roster.push(rep.id);
            if (p.lvl === 1) { rep.lvl = 1; }
            delete S.players[p.id];
        }
        if (S.draftRes) draftJoin(); else {
        // 드래프트 선수 합류
        for (const t of [T(S.my)].concat(S.teams.filter((x) => x.id !== S.my))) {
            let pk = null;
            if (t.id === S.my && S.draft) pk = S.draft.pick;
            const pool = (S.draftPool || []).filter((id) => P(id) && P(id).team === null);
            if (!pk || !P(pk) || P(pk).team !== null) pk = pool[0];
            if (pk && P(pk)) { P(pk).team = t.id; P(pk).lvl = 2; P(pk).sal = 0.3; P(pk).yrs = 4; t.roster.push(pk); }
            else { const p = newPlayer(pick(["P", "SS", "CF"]), 2, 19); p.team = t.id; S.players[p.id] = p; t.roster.push(p.id); }
            fixRotation(t.id);
        }
        for (const id of S.draftPool || []) if (P(id) && P(id).team === null) delete S.players[id];
        S.draftPool = []; S.draft = null;
        }
        const me = T(S.my);
        mail(0, 2, `${S.year} 시즌 결산`, `정규시즌 ${me.w}승 ${me.l}패 ${me.d}무\n우승: ${T(S.post.champ).name}\n\n시상: \n${aw.join("\n")}${(S.awardText || []).length ? "\n\n" + S.awardText.join("\n") : ""}\n\n성장한 선수: ${grow.join(", ") || "없음"}\n은퇴: ${retire.filter((p) => p.team === S.my).map((p) => p.name).join(", ") || "없음"}`, null);
        S.nextPid = nextPid;
        try { const h = hall(); h.push({ y: S.year, mgr: S.mgr, team: me.name, w: me.w, l: me.l, d: me.d, rank: standings().findIndex((x) => x.t.id === S.my) + 1, champ: S.post.champ === S.my, text: S.post.champ === S.my ? lnFill("HALL", { 내팀: me.short, 감독: S.mgr || "감독" }) : "" }); localStorage.setItem(HALL_KEY, JSON.stringify(h.slice(-40))); } catch (e) { }
        startOffseason();
    }
    function newSeason() { S.year++; for (const t of S.teams) balance(t.id); startSeason(false); }

    // ---- 사용자 진행 ----
    // 반환: 화면이 할 일 { show: "inbox" | "lineup" | "game" | null }
    function advance() {
        const a = nextAction();
        if (a.k === "newSeason") { newSeason(); save(); return { show: "home" }; }
        if (a.k === "decide") return { show: "inbox" };
        if (a.k === "draft") return { show: "draft" };
        if (a.k === "lineup") return { show: "lineup" };
        if (a.k === "play") return { show: "game" };
        if (a.k === "skip") { skipDays(); return { show: S.phase === "off" ? "home" : null }; }
        endDay(); save();
        return { show: null };
    }
    // 내 경기 시작 (화면에서 한 타석씩 진행)
    function startMyGame() {
        const e = myGameToday(); if (!e) return null;
        const g = newMatch(e.h, e.a, !!e.post); g.entry = e; g.rec = true; g.hl = []; return g;
    }
    // 경기 뒤 화면에 쓸 내용 (점수표 · 수훈 선수 · 기사 · 팬 반응 · 인터뷰)
    function gameReport(g, mk) {
        const me = S.my, isH = g.h === me, mi = isH ? 1 : 0, oi = 1 - mi, ms = g.sc[mi], os = g.sc[oi];
        const until = (arr, stop) => { const o = []; for (const x of arr) { if (x === stop) break; o.push(x); } return o; };
        const bl = (id) => { const b = g.box[id]; return `${b.ab}타수 ${b.h}안타${b.hr ? ` ${b.hr}홈런` : ""} ${b.rbi}타점`; };
        const best = (tid) => { const ids = Object.keys(g.box).filter((id) => P(id) && P(id).team === tid && g.box[id].pa > 0); if (!ids.length) return null; const v = (id) => g.box[id].h * 2 + g.box[id].hr * 3 + g.box[id].rbi * 2 + g.box[id].bb; const id = ids.sort((a, b) => v(b) - v(a))[0]; return { name: P(id).name, line: bl(id) }; };
        const ip = (o) => Math.floor(o / 3) + (o % 3 ? ` ${o % 3}/3` : "");
        const sp = P(g.side[mi].used[0]), spb = sp && g.pbox[sp.id];
        const hrs = Object.keys(g.box).filter((id) => P(id) && g.box[id].hr > 0).map((id) => `${P(id).name}${g.box[id].hr > 1 ? ` ${g.box[id].hr}개` : ""} (${T(P(id).team).short})`);
        const iv = until(S.inbox, mk.m).find((m) => m.acts && !m.done);
        return {
            res: g.tie || ms === os ? "D" : ms > os ? "W" : "L", ms, os, post: !!g.post,
            names: [T(g.a).short, T(g.h).short], mine: mi, sc: g.sc.slice(), lines: g.lines.map((l) => l.slice()), hits: g.hits.slice(),
            hero: best(me), rival: best(isH ? g.a : g.h),
            sp: sp && spb ? { name: sp.name, line: `${ip(spb.outs)}이닝 ${spb.h}피안타 ${spb.er}실점 ${spb.k}삼진` } : null,
            hrs, news: until(S.news, mk.n).map((n) => n.text), sns: until(S.sns, mk.s).slice(0, 6).map((x) => ({ who: x.who, tag: x.tag, text: x.text, x: x.x, like: x.like })),
            iv: iv ? iv.id : 0, hl: (g.hl || []).slice().sort((a, b) => b.sc - a.sc).slice(0, 5).sort((a, b) => a.info.before.inn * 2 + (a.info.before.top ? 0 : 1) - (b.info.before.inn * 2 + (b.info.before.top ? 0 : 1))), miles: g.miles || [], derby: RIVAL[g.h] === g.a,
            wpl: (g.wpl || []).map((x) => [x[0], x[1], isH ? x[2] : 1 - x[2], x[3], isH ? x[4] : -x[4]]), wpa: Object.keys(g.box).map((id) => [+id, g.box[id].wpa || 0]).concat(Object.keys(g.pbox).map((id) => [+id, g.pbox[id].pwpa || 0])).filter((x) => P(x[0])).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => ({ id: x[0], name: P(x[0]).name, team: T(P(x[0]).team).short, v: x[1] })),
        };
    }
    function finishMyGame(g) {
        if (!g.done) simToEnd(g);
        const mk = { n: S.news[0], s: S.sns[0], m: S.inbox[0] };
        commitMatch(g, g.entry);
        S.games[S.year + "-" + S.dn] = { h: g.h, a: g.a, sc: g.sc.slice(), lines: g.lines, hits: g.hits, log: g.log.slice(-60), post: g.post };
        if (g.post) postResult(g.entry);
        afterMyGame(g);
        S.lineupOk = false;
        save();
        let rp = null; try { rp = gameReport(g, mk); } catch (e) { }
        return rp;
    }
    // 다른 구단 상대 능력: 스카우팅 범위 (추천: 범위 · 신뢰도)
    function scoutRange(p, v) { if (p.team === S.my) return String(v); const w = 3 + ((p.id * 7) % 5); const c = clamp(v + (((p.id * 13) % 7) - 3), 20, 80); return `${clamp(c - w, 20, 80)}~${clamp(c + w, 20, 80)}`; }

    // ---- 저장 ----
    const HALL_KEY = "game.baseball.hall";
    function hall() { try { return JSON.parse(localStorage.getItem(HALL_KEY) || "[]"); } catch (e) { return []; } }
    function leaders() {
        const all = Object.values(S.players).filter((p) => p.team !== null && T(p.team));
        const g = Math.max(1, ...S.teams.map((t) => t.w + t.l + t.d));
        const bat = all.filter((p) => p.pos !== "P" && p.st.pa >= g * 2.5), pit = all.filter((p) => p.pos === "P" && p.st.outs >= g * 2.4);
        const top = (arr, f, n) => arr.slice().sort((a, b) => f(b) - f(a)).slice(0, n || 5);
        return {
            avg: top(bat, (p) => p.st.h / Math.max(1, p.st.ab)), hr: top(all.filter((p) => p.pos !== "P"), (p) => p.st.hr), rbi: top(all.filter((p) => p.pos !== "P"), (p) => p.st.rbi), ops: top(bat, ops),
            era: top(pit, (p) => -p.st.er * 27 / Math.max(1, p.st.outs)), w: top(all.filter((p) => p.pos === "P"), (p) => p.st.w), sv: top(all.filter((p) => p.pos === "P"), (p) => p.st.sv), k: top(all.filter((p) => p.pos === "P"), (p) => p.st.pk),
        };
    }
    let saveFail = false;
    function save() { if (!S) return false; S.nextPid = nextPid; try { if (typeof localStorage !== "undefined") localStorage.setItem(SAVE_KEY, JSON.stringify(S)); saveFail = false; } catch (e) { saveFail = true; } return !saveFail; }
    function load() { try { const t = typeof localStorage !== "undefined" && localStorage.getItem(SAVE_KEY); if (!t) return false; S = JSON.parse(t); nextPid = Math.max(S.nextPid || 0, Math.max(...Object.keys(S.players).map(Number)) + 1); migrate(); for (const tm of S.teams) if (tm.city && tm.nick) tm.short = tm.city + " " + tm.nick;   /* 구단 이름은 늘 지역명과 함께 */ nextPid = Math.max(S.nextPid || 0, Math.max(...Object.keys(S.players).map(Number)) + 1); return true; } catch (e) { return false; } }
    function migrate() { if (S.advFrom === undefined) S.advFrom = S.phase === "season" ? S.dn : 0;      /* v0.32: 세부 기록을 세기 시작한 날 (예전 저장 파일) */
        if (S.opt && S.opt.view === undefined) S.opt.view = "3d";      /* v0.26.1: 시점을 직접 고른 적 없으면 기본 3D 중계 (2D를 고른 사람은 그대로) */
        if (!S.dcls && (S.phase === "season" || S.phase === "camp") && S.dn < S.events.draft) makeClass();      /* v0.33: 예전 저장 파일은 드래프트 전이면 후보를 새로 만듦 */
        for (const t of S.teams) { if (t.lineup) t.lineup = t.lineup.filter((x, i, a) => S.players[x.id] && a.findIndex((y) => y.id === x.id) === i); if (t.sp && !S.players[t.sp]) t.sp = null; }      /* v0.40: 은퇴 선수가 타순에 남은 저장 파일 정리 */
        if (S.v2) return;
        S.sns = []; S.fa = []; S.fgnPool = []; S.coachPool = []; S.offDay = 0;
        for (const t of S.teams) Object.assign(t, { money: 30, fan: 50, mor: 50, ticket: 2, fin: blankFin(), coach: { bat: newCoach("bat"), pit: newCoach("pit"), cond: newCoach("cond") } });
        for (const id in S.players) { const p = S.players[id]; p.sal = salOf(p); p.yrs = p.yrs || 2; p.fgn = !!p.fgn; }
        if (S.phase === "off") { S.offDay = 14; }
        S.v2 = true;
    }
    function hasSave() { try { return typeof localStorage !== "undefined" && !!localStorage.getItem(SAVE_KEY); } catch (e) { return false; } }
    function wipe() { try { localStorage.removeItem(SAVE_KEY); } catch (e) { } S = null; }

    return {
        TEAMS, POS_KO, INJ_STAGE, DEPT, WD, hand, handKo: HAND_KO, matchup,
        get S() { return S; }, set S(v) { S = v; },
        newGame, load, save, hasSave, wipe, advance, nextAction, endDay, startMyGame, finishMyGame, stepPA, stepMisc, review, rvLeft, TIGHT_KO, subCand, fieldSub, lookMenu, pullOf, PLAN_R, PLAN_S, pitchStart, pitchThrow, pitchMenu, batTaste, PG, PT, simToEnd, keySituation, changePitcher, pitchSuggest,
        P, T, lvl1, lvl2, promote, demote, autoLineup, lineupProblems, replaceSuggest, applyReplace, nextSP, spReady, rpAvail, canPlay,
        resolve, resolveAllRec, pending, blocking, standings, fmt, wday, myGameToday, todayGames, ovr, avg, ops, era, ip, scoutRange, curBatter, curPitcher, baseText, compareText,
        teamSummary, payroll, coachCost, attendance, tval, tradeOpen, tradeEval, doTrade, tradeSuggest, faOffer, fgnSign, hireCoach, releasePlayer, faCount, salOf, COACH_K,
        gameFacts, factOk, itemOk, carTot, rivalOf, careerLeaders, MILE_KO, ticketSns, stealTry, benchFor, pinchHit, pinchRun, moundVisit, visitsLeft, planTip, PLAN_P, PLAN_B, declineBand, posPenalty, skipDays, myAlive, hall, leaders, winProb, myWP, adv, pctile, lgAvg, LAB, LAB_MAX, LAB_DAYS, LAB_COST, labOf, labOdds, labStart, labStop, teamInfo, tvalFor, shopAround, aiOffer, DIFF, DR_ROUND, DR_FOCUS, drEst, drNote, drLeft, drFocus, drFav, drClock, drBest, drTake, drToMe, drAuto, get saveFail() { return saveFail; },
    };
})();

if (typeof module !== "undefined" && module.exports) { module.exports = BB; return; }
window.BaseballEngine = BB;
const BASE = ((document.currentScript && document.currentScript.src) || "").replace(/[^/]*$/, "");     // games/ 폴더 주소 (3D 자료를 늦게 불러올 때 씀)

// ===== v0.29 브라우저 음성: 본 프로그램 밖(웹)에서도 캐스터 · 해설위원의 말을 들려줌. 브라우저에 있는 한국어 음성을 씀 (무료 · 열쇠 없음) =====
window.BBVoice = (() => {
    const syn = window.speechSynthesis, KEY = "game.baseball.voice", FEM = /heami|sunhi|yuna|jimin|seohyeon|sora|soonbok|yujin|female|여성|google/i, MAL = /injoon|hyunsu|bongjin|gookmin|minsu|jinho|male\b|남성/i;
    let list = [], keep = null, lastCancel = -1e9, opt = { mode: "auto", C: "", A: "", vol: 1, aiC: "F4", aiA: "M1" }; try { Object.assign(opt, JSON.parse(localStorage.getItem(KEY) || "{}")); } catch (e) { }
    const cbs = [], load = () => { try { list = syn.getVoices().filter((v) => /^ko/i.test(v.lang)); } catch (e) { list = []; } cbs.forEach((f) => { try { f(); } catch (e) { } }); };
    if (syn) { load(); try { syn.addEventListener("voiceschanged", load); } catch (e) { syn.onvoiceschanged = load; } }
    const inApp = () => !!(window.totalLocal);
    // 본 프로그램 안에서는 인터넷을 쓰는 음성을 뺌. 웹에서는 자연스러운 음성을 먼저
    const usable = () => { const l = inApp() ? list.filter((v) => v.localService !== false) : list.slice(), q = (v) => (/natural|neural|premium|enhanced/i.test(v.name) ? 4 : 0) + (/google/i.test(v.name) ? 2 : 0) + (v.localService ? 1 : 0); return l.sort((a, b) => q(b) - q(a)); };
    const isMale = (v) => MAL.test(v.name) && !/female/i.test(v.name);
    function pick(who) { const l = usable(); if (!l.length) return null; const set = l.find((v) => v.voiceURI === opt[who]); if (set) return set; return who === "A" ? l.find(isMale) || l.find((v) => !FEM.test(v.name)) || l[0] : l.find((v) => !isMale(v)) || l[0]; }
    return {
        get ok() { return !!syn && usable().length > 0; }, get opt() { return opt; }, list: usable, pick, onChange(f) { cbs.push(f); },
        set(k, v) { opt[k] = v; try { localStorage.setItem(KEY, JSON.stringify(opt)); } catch (e) { } },
        // 한 문장 읽기 → { stop }. start(): 소리가 나기 시작할 때, done(ok, 걸린 초): 끝났을 때
        speak(text, who, o) {
            const v = pick(who); let over = false, t0 = 0, dog = 0; const end = (ok) => { if (over) return; over = true; clearTimeout(dog); if (o.done) o.done(ok, t0 ? (performance.now() - t0) / 1000 : 0); };
            if (!syn || !v) { setTimeout(() => end(false), 0); return { stop() { over = true; } }; }
            const same = pick("C") === pick("A"), male = isMale(v), u = keep = new SpeechSynthesisUtterance(text);      // keep: 말하는 도중 지워지는 크롬 버그 막음
            u.voice = v; u.lang = v.lang; u.volume = Math.max(0, Math.min(1, opt.vol)); u.rate = Math.min(1.7, (who === "C" ? 1.18 : 1.06) * (o.rate || 1));
            u.pitch = who === "C" ? (o.big ? 1.18 : 1.04) : same || !male ? 0.62 : 0.94;      // 음성이 하나뿐이면 해설위원은 낮은 목소리로 구분
            u.onstart = () => { if (!t0) { t0 = performance.now(); if (!over && o.start) o.start(); } }; u.onend = () => end(true); u.onerror = () => end(false);
            dog = setTimeout(() => { try { syn.cancel(); } catch (e) { } end(false); }, 4000 + text.length * 260);
            const go = () => { if (over) return; try { if (syn.paused) syn.resume(); syn.speak(u); } catch (e) { end(false); } }; if (performance.now() - lastCancel < 90) setTimeout(go, 90); else go();      // 멈춘 직후 바로 말하면 소리가 안 나는 브라우저가 있음
            return { stop() { if (over) return; over = true; clearTimeout(dog); lastCancel = performance.now(); try { syn.cancel(); } catch (e) { } } };
        },
        stop() { lastCancel = performance.now(); try { syn && syn.cancel(); } catch (e) { } },
    };
})();

// ===== 화면 (UI) =====
const CSS = `
.bb{position:absolute;inset:0;display:flex;flex-direction:column;background:#11161f;color:#e8edf5;font:20px/1.45 "Malgun Gothic","Apple SD Gothic Neo",sans-serif;user-select:none;overflow:hidden}
.bb *{box-sizing:border-box}
.bb button{font:inherit;cursor:pointer;border:1px solid #3a4556;background:#232c3a;color:#e8edf5;border-radius:8px;padding:6px 14px}
.bb button:hover{background:#2e3a4d}.bb button.on{background:#2b6cb0;border-color:#4a8ad4}
.bb button.go{background:#2f855a;border-color:#48bb78;font-size:24px;font-weight:700;padding:10px 26px}
.bb button.warn{background:#9c4221;border-color:#dd6b20}
.bb button.rec{border-color:#ecc94b;box-shadow:0 0 0 1px #ecc94b inset}
.bb .top{display:flex;align-items:center;gap:18px;padding:10px 16px;background:#0b0f15;border-bottom:2px solid #2a3443}
.bb .top .tn{font-size:26px;font-weight:800}.bb .top .grow{flex:1}
.bb .main{flex:1;display:flex;min-height:0}
.bb .nav{width:190px;display:flex;flex-direction:column;gap:6px;padding:12px;background:#0e131b;border-right:1px solid #2a3443}
.bb .nav button{text-align:left}
.bb .pane{flex:1;overflow:auto;padding:16px 20px}
.bb table{border-collapse:collapse;width:100%}.bb th,.bb td{padding:5px 9px;border-bottom:1px solid #263041;text-align:left;white-space:nowrap}
.bb th{color:#9fb0c6;font-weight:600;position:sticky;top:0;background:#11161f}
.bb tr.sel td{background:#2a4365}.bb tr.me td{background:#1c2a3d}.bb tr.cut td{border-bottom:3px solid #ecc94b}
.bb tr.click:hover td{background:#1e2836;cursor:pointer}
.bb .card{background:#18202c;border:1px solid #2a3443;border-radius:12px;padding:14px 16px;margin-bottom:14px}
.bb h2{margin:0 0 10px;font-size:26px}.bb h3{margin:0 0 8px;font-size:22px;color:#cbd5e0}
.bb .dim{color:#8a99ad}.bb .imp3{color:#fc8181}.bb .imp2{color:#f6e05e}.bb .imp1{color:#8a99ad}
.bb .pre{white-space:pre-wrap}
.bb .row{display:flex;gap:10px;flex-wrap:wrap;align-items:center}
.bb .grid2{display:grid;grid-template-columns:1fr 1fr;gap:14px}
.bb .inj{color:#fc8181}.bb .tired{color:#f6ad55}
.bb .mail{display:flex;min-height:100%;gap:14px}.bb .mlist{width:46%;overflow:auto}.bb .mview{flex:1}
.bb .mi{padding:8px 10px;border-bottom:1px solid #263041;cursor:pointer}.bb .mi.unread{font-weight:700}.bb .mi.sel{background:#2a4365}
.bb .tag{display:inline-block;font-size:16px;padding:0 8px;border-radius:6px;background:#2d3748;color:#cbd5e0;margin-right:6px}
.bb .gv{display:flex;gap:14px;flex:1;min-width:0;min-height:0}.bb .cvw{flex:1;min-height:0;container-type:size;display:flex;align-items:center;justify-content:center}
.bb .gv canvas{background:#183a26;border-radius:12px;width:min(100cqw,calc(100cqh*16/9));aspect-ratio:16/9;height:auto}
.bb .gleft{flex:1;min-width:0;display:flex;flex-direction:column;gap:10px}.bb .gright{width:clamp(340px,24vw,520px);display:flex;flex-direction:column;gap:10px;max-height:calc(100vh - 110px);overflow-y:auto}
.bb .log{flex:1;overflow:auto;background:#0e131b;border-radius:10px;padding:8px 10px;font-size:18px}
.bb .band{background:#744210;border:2px solid #ecc94b;border-radius:10px;padding:10px 14px}
.bb .start{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:radial-gradient(circle at 50% 30%,#1d3557,#0b0f15)}
.bb .start .box{background:#141b26ee;border:1px solid #2a3443;border-radius:16px;padding:28px 34px;width:min(980px,92%)}
.bb .teams{display:grid;grid-template-columns:repeat(5,1fr);gap:10px;margin:14px 0}
.bb .teams button{padding:14px 6px;font-size:19px;border-width:3px}
.bb input[type=text]{font:inherit;background:#0e131b;color:#e8edf5;border:1px solid #3a4556;border-radius:8px;padding:6px 10px}
.bb .help{font-size:17px;color:#8a99ad}
.bb .nav{overflow-y:auto}
.bb .pl{cursor:pointer;border-bottom:1px dotted #7c8ca3}.bb .pl:hover{color:#90cdf4}
.bb button.ib{padding:0 9px;font-size:17px;border-radius:14px;margin-left:6px}
.bb .veil{position:absolute;inset:0;background:#000a;display:flex;align-items:center;justify-content:center;z-index:20}
.bb .psheet{background:#141b26;border:2px solid #3a4556;border-radius:16px;width:min(1240px,95%);max-height:94%;overflow:auto;padding:18px 24px}
.bb .psheet .card{margin-bottom:12px}
.bb .pbar{display:grid;grid-template-columns:130px 1fr 92px;gap:10px;align-items:center;padding:3px 0}
.bb .pbar .tr{height:16px;background:#263041;border-radius:8px;position:relative}
.bb .pbar .tr i{position:absolute;left:0;top:0;bottom:0;border-radius:8px}
.bb .wpb{display:inline-block;width:110px;height:12px;border-radius:6px;background:#4a5568;overflow:hidden;vertical-align:middle;margin:0 8px}.bb .wpb i{display:block;height:100%;background:#48bb78}
.bb th.so{cursor:pointer}.bb th.so:hover{color:#fff}
.bb .flatw{position:relative;width:min(100cqw,calc(100cqh*16/9));aspect-ratio:16/9;border-radius:12px;overflow:hidden;container-type:inline-size}
.bb .gv canvas.flat{display:block;position:absolute;inset:0;width:100%;height:100%}
.bb .fcap{position:absolute;left:50%;bottom:.8%;transform:translateX(-50%);width:max-content;max-width:58%;font-size:1.65cqw;line-height:1.35;font-weight:700;background:#0b0f15ee;color:#fff;padding:.25em .9em;border-radius:.4em;text-align:center;opacity:0;transition:opacity .25s;pointer-events:none}
.bb .fbar{position:absolute;right:1.1%;top:16.2%;display:flex;gap:6px}.bb .fbar button{font-size:1.25cqw;padding:.2em .7em;background:#0b1019e0;border-color:#33415a}
.bb .stage{position:relative;flex:1;min-height:0;display:flex;flex-direction:column}
.bb .cmd{background:#0b0f15;border:2px solid #2a3443;border-radius:12px;padding:8px 10px;display:flex;flex-direction:column;gap:6px;flex:none}
.bb .cmd .row{gap:8px;flex-wrap:nowrap}.bb .cmd button{white-space:nowrap;flex:none}
@media (max-width:1700px){.bb .cmd button{font-size:17px !important;padding:7px 10px !important;min-height:44px !important}.bb .cmd button small{font-size:13px;margin-left:4px}.bb .cmd .side{font-size:18px !important;min-width:66px !important}.bb .cmd .row{gap:6px}}
.bb .cmd button{font-size:21px;font-weight:700;padding:9px 16px;min-height:50px}
.bb .cmd button small{font-weight:400;font-size:15px;opacity:.65;margin-left:6px}
.bb .cmd .side{font-size:22px;font-weight:800;color:#fefcbf;min-width:96px}
.bb .cmd .sep{width:1px;align-self:stretch;background:#3a4556;margin:0 4px}
.bb .pick{background:#0b0f15;border:2px solid #4a8ad4;border-radius:12px;padding:10px 12px;flex:1;min-height:0;display:flex;flex-direction:column;gap:8px}
.bb .pick .list{display:flex;flex-direction:column;gap:6px;overflow:auto;min-height:0}
.bb .pick .list button{text-align:left;padding:8px 12px;font-size:21px;line-height:1.3;flex:none}
.bb .pick .list .help{font-size:16px}
.bb .cmd .note{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.bb .gright>.band{flex:none}
.bb .pt{background:#0b0f15;border:2px solid #d69e2e;border-radius:12px;padding:10px 12px;display:flex;flex-direction:column;gap:8px;flex:none}
.bb .pt{order:-1}.bb .pt.busy{border-color:#2a3443}.bb .pt .pl{display:flex;flex-direction:column;gap:8px}
@media (max-height:900px){.bb .pt{padding:7px 9px;gap:5px}.bb .pt .pl{display:grid;grid-template-columns:1fr 1fr;gap:5px}.bb .pt .pb{font-size:17px;padding:4px 8px}.bb .pt .pb small{font-size:13px}.bb .pt .help,.bb .pt .chips{font-size:14px}.bb .pt .row button{font-size:15px;padding:5px 8px;min-height:0}}
.bb .pt .pb{text-align:left;padding:7px 12px;font-size:21px;line-height:1.25;display:block;width:100%}
.bb .pt .pb small{font-size:16px;opacity:.8;font-weight:400}.bb .pt .pb .up{color:#68d391}.bb .pt .pb .dn{color:#fc8181}
.bb .pt .pb.best{border-color:#f6e05e}
.bb .pt .chips{display:flex;gap:5px;flex-wrap:wrap;min-height:28px;font-size:16px}.bb .pt .chips i{font-style:normal;padding:2px 8px;border-radius:6px;background:#1f2a38}
/* v0.38 폰 세로: 위에 경기 화면, 아래에 지시 창 · 정보. 선택자를 겹쳐 적은 것은 웹 껍데기의 폰 가로 규칙보다 앞서기 위함 */
.bb.bb.port .top{flex-wrap:wrap;gap:4px 12px;padding:6px 10px;font-size:18px;white-space:normal}
.bb.bb.port .top .tn{font-size:22px}.bb.bb.port .top .grow{flex:1;min-width:0}
.bb.bb.port .main{flex-direction:column;min-width:0}.bb.bb.port .main:has(.gv){padding:6px!important}
.bb.bb.port .nav{width:100%;flex:none;flex-direction:row;overflow-x:auto;overflow-y:hidden;padding:6px;border-right:0;border-bottom:1px solid #2a3443}
.bb.bb.port .nav button{flex:none;white-space:nowrap;min-height:46px}.bb.bb.port .nav .help,.bb.bb.port .nav>div{display:none}
.bb.bb.port .pane{padding:10px;min-height:0;min-width:0}
.bb.bb.port .grid2{grid-template-columns:minmax(0,1fr)}
.bb.bb.port .card{overflow-x:auto}
.bb.bb.port .mail{flex-direction:column}.bb.bb.port .mlist{width:100%;max-height:45%;flex:none}
.bb.bb.port .pane [style*="align-items:flex-start"]{flex-direction:column;align-items:stretch!important}.bb.bb.port .pane [style*="width:330px"]{width:auto!important}
.bb.bb.port .gv{flex-direction:column;overflow-y:auto;overflow-x:hidden;gap:8px}
.bb.bb.port .gleft{flex:none;width:100%;gap:6px}
.bb.bb.port .stage{flex:none}
.bb.bb.port .cvw{flex:none;width:100%;aspect-ratio:16/9}
.bb.bb.port .gright{width:100%;max-height:none;overflow:visible;flex:none;font-size:19px}
/* 세로에서는 멈춤 안내와 공 고르기를 경기 화면 바로 아래에 둠 (스크롤 없이 누를 수 있게) */
.bb.bb.port .gleft,.bb.bb.port .gright{display:contents}
.bb.bb.port .stage{order:1}.bb.bb.port .gright>.band{order:2}.bb.bb.port .gright>.pt{order:3}.bb.bb.port .gleft>*:not(.stage){order:4}.bb.bb.port .gright>*:not(.band):not(.pt){order:5}
.bb.bb.port .gv>*>*{flex:none;font-size:19px}.bb.bb.port [data-h="live"]{display:none}
.bb.bb.port .gright .log{flex:none;max-height:320px}
.bb.bb.port .cmd{padding:6px}.bb.bb.port .cmd .row{flex-wrap:wrap;overflow:visible;gap:6px}
.bb.bb.port .cmd button{font-size:19px!important;min-height:52px!important;padding:6px 12px!important}
.bb.bb.port .cmd .side{flex-basis:100%}.bb.bb.port .cmd .sep,.bb.bb.port .cmd button small{display:none}
.bb.bb.port .pt .pl{display:grid;grid-template-columns:1fr 1fr;gap:6px}.bb.bb.port .pt .pb{min-height:56px}
.bb.bb.port .fcap{font-size:3cqw;max-width:96%}.bb.bb.port .fbar button{font-size:2.6cqw}
.bb.bb.port .start{align-items:flex-start;overflow-y:auto}.bb.bb.port .start .box{padding:16px;width:96%;margin:10px 0}
.bb.bb.port .teams{grid-template-columns:1fr 1fr}
.bb.bb.port .psheet{width:98%;padding:10px}.bb.bb.port .pbar{grid-template-columns:100px 1fr 80px}
/* v0.39 폰 공통 */
.bb .nav .mbtn,.bb .nav .sm{display:none}
.bb.bb.ph .card{overflow-x:auto}.bb.bb.ph .grid2>*{min-width:0}
.bb.bb.ph table td,.bb.bb.ph table th{padding-left:7px;padding-right:7px;white-space:nowrap}
.bb.bb.ph .stk{position:sticky;left:0;z-index:2;background:#1a222e;box-shadow:2px 0 0 #2a3443}
.bb.bb.ph .stk .dim{display:block;width:140px;white-space:normal;font-size:.8em!important;line-height:1.3}
.bb.bb.ph th.stk{white-space:nowrap}
/* v0.40 폰 가로: 좁은 메뉴 줄(자주 쓰는 넷 + 전체), 경기 화면은 왼쪽 구장 · 오른쪽 지시 */
.bb.bb.ph:not(.port) .nav{width:104px;flex:none;display:flex;flex-direction:column;gap:4px;padding:5px;overflow:hidden}
.bb.bb.ph:not(.port) .nav button{margin:0;flex:1;min-height:0;padding:2px;font-size:17px;text-align:center;white-space:nowrap}
.bb.bb.ph:not(.port) .nav button:not(.main5):not(.mbtn),.bb.bb.ph:not(.port) .nav>div,.bb.bb.ph:not(.port) .nav .lg{display:none}
.bb.bb.ph:not(.port) .nav .mbtn,.bb.bb.ph:not(.port) .nav .sm{display:inline-block}
.bb.bb.ph:not(.port) .main{position:relative}
.bb.bb.ph:not(.port) .nav.open{position:absolute;left:0;top:0;bottom:0;width:640px;z-index:30;display:grid;grid-template-columns:repeat(4,1fr);grid-auto-rows:minmax(0,1fr);background:#111722;box-shadow:12px 0 30px #000b;padding:8px;gap:6px}
.bb.bb.ph:not(.port) .nav.open button{display:block!important;font-size:18px}
.bb.bb.ph:not(.port) .gright{width:390px;flex:none}
.bb.bb.ph:not(.port) .gright .cmd{padding:6px}.bb.bb.ph:not(.port) .gright .cmd .row{flex-wrap:wrap;gap:5px}.bb.bb.ph:not(.port) .gright .cmd .side{flex-basis:100%;font-size:17px!important}
.bb.bb.ph:not(.port) .gright .cmd button{flex:1 0 30%}.bb.bb.ph:not(.port) .gright .cmd button small,.bb.bb.ph:not(.port) .gright .cmd .sep{display:none}
.bb.bb.ph .pt .pb>small:first-of-type .kb,.bb.bb.ph .cmd button small{display:none}
.bb.bb.ph:not(.port) .gright{width:370px}.bb.bb.ph:not(.port) .gright>.pt{padding:5px 7px;gap:4px}.bb.bb.ph:not(.port) .pt .pl{gap:4px}.bb.bb.ph:not(.port) .pt .pb{min-height:0;padding:2px 8px;font-size:16px;line-height:1.25}.bb.bb.ph:not(.port) .pt .pb small{font-size:12px}
.bb.bb.ph:not(.port) .pt .chips{display:none}.bb.bb.ph:not(.port) .pt>.help{font-size:12px}.bb.bb.ph:not(.port) .pt .row>b{font-size:1em!important}.bb.bb.ph:not(.port) .gright .pt .row button{font-size:14px;padding:3px 8px;min-height:30px}
.bb.bb.ph:not(.port) .gright .cmd{gap:4px}.bb.bb.ph:not(.port) .gright .cmd .side{flex-basis:auto;min-width:0!important}.bb.bb.ph:not(.port) .gright .cmd button{min-height:40px!important;padding:4px 6px!important;font-size:16px!important}
.bb.bb.ph:not(.port) .pick>.help{display:none}
.bb.bb.port .gright>.pick.pick.pick{order:2}
.bb.bb.ph .tsel{flex-wrap:nowrap;overflow-x:auto;align-items:center;padding-bottom:4px;white-space:nowrap}.bb.bb.ph .tsel button{flex:none}
.bb.bb.port .cmd .row button{flex:1 0 30%}
.bb.bb.ph:not(.port) .start{align-items:flex-start;overflow-y:auto}
/* 폰 세로: 위는 한 줄, 진행 단추와 메뉴는 손이 닿는 아래 */
.bb.bb.port .top.mtop{font-size:17px;gap:2px 10px;padding:8px 10px}.bb.bb.port .top.mtop .tn{font-size:20px}.bb.bb.port .mtop .mgr,.bb.bb.port .mtop .grow{display:none}
.bb.bb.port .mtop .go{position:absolute;left:8px;right:8px;bottom:70px;height:56px;font-size:23px;z-index:20}
.bb.bb.port .mtop~.main .pane{order:1;flex:1;padding-bottom:76px}
.bb.bb.port .mtop~.main .nav{order:2;display:grid;grid-template-columns:repeat(5,1fr);gap:4px;padding:6px;overflow:visible;border:0;border-top:1px solid #2a3443}
.bb.bb.port .mtop~.main .nav button{margin:0;min-height:54px;padding:2px;font-size:17px;text-align:center;white-space:nowrap}
.bb.bb.port .mtop~.main .nav button:not(.main5):not(.mbtn){display:none}
.bb.bb.port .mtop~.main .nav .mbtn,.bb.bb.port .nav .sm{display:inline}.bb.bb.port .nav .lg{display:none}
.bb.bb.port .mtop~.main .nav.open{position:absolute;left:0;right:0;bottom:0;z-index:30;grid-template-columns:repeat(3,1fr);background:#111722;box-shadow:0 -12px 30px #000b;padding:10px}
.bb.bb.port .mtop~.main .nav.open button{display:block!important;font-size:19px;min-height:62px}
/* 시작 화면 글씨 */
.bb.bb.port .start .box *{font-size:24px!important}.bb.bb.port .start .box h1,.bb.bb.port .start .box h2{font-size:34px!important}
.bb.bb.port .teams button{min-height:74px}

`;

function ui(api) {
    const E = BB, root = document.createElement("div");
    root.className = "bb"; root.tabIndex = 0;
    const st = document.createElement("style"); st.textContent = CSS; root.appendChild(st);
    const body = document.createElement("div"); body.style.cssText = "position:absolute;inset:0;display:flex;flex-direction:column";
    root.appendChild(body);
    api.el.appendChild(root);
    let menuOpen = false;
    // v0.38 폰(작은 터치 기기)을 세로로 들면 세로 배치
    const mqPort = window.matchMedia ? matchMedia("(orientation: portrait)") : null;
    const isPhone = () => !!window.matchMedia && matchMedia("(pointer: coarse)").matches && Math.min(screen.width, screen.height) < 600;
    const onTurn = () => { root.classList.toggle("ph", isPhone()); root.classList.toggle("port", !!(mqPort && mqPort.matches && isPhone())); };
    onTurn(); const landPh = () => root.classList.contains("ph") && !root.classList.contains("port");
    // 폰을 돌리면 지시판 위치가 바뀌므로 화면을 다시 그림
    if (mqPort && mqPort.addEventListener) mqPort.addEventListener("change", () => { onTurn(); try { render(); } catch (e) { } });
    // 게임 속 글 묶음(제미나이 작성)을 늦게 불러옴 — 없으면 예전 문장으로 동작
    if (!window.BB_LINES && BASE) { const el = document.createElement("script"); el.src = BASE + "baseball/lines.js"; el.onload = () => { try { if (typeof render === "function") render(); } catch (e) { } }; document.head.appendChild(el); }
    let cutArm = null, trTeam = null, trGive = [], trGet = [], trMsg = "", mkMsg = "", tab = "home", selMail = null, mailFilter = "all", luSel = null, benchSel = null, game = null, timer = null, paused = false, band = null, rosterLvl = 1, picked = 0;
    const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
    const S = () => E.S;

    // ---- v0.32 선수 상세 · 세부 기록 · 육성 연구소 ----
    let plId = null, ldTab = "top", advSort = { P: "war", B: "war" }, advP = false, advMine = false, labPick = null, labMsg = "", shop = null;
    const nm = (p) => `<b class="pl" data-a="pl" data-v="${p.id}" title="선수 상세">${esc(p.name)}</b>`;
    const ib = (p) => `<button class="ib" data-a="pl" data-v="${p.id}" title="선수 상세">i</button>`;
    const f3 = (v) => (v === null || !isFinite(v) ? "-" : v.toFixed(3).replace(/^(-?)0\./, "$1.")), f2 = (v) => (v === null || !isFinite(v) ? "-" : v.toFixed(2)), f1 = (v) => (v === null || !isFinite(v) ? "-" : v.toFixed(1)), f0 = (v) => (v === null || !isFinite(v) ? "-" : String(Math.round(v))), fp = (v) => (v === null || !isFinite(v) ? "-" : (v * 100).toFixed(1) + "%");
    // [열쇠, 이름, 표시, 설명]
    const COL = {
        B: [["war", "WAR", f1, "대체 선수보다 몇 승을 더 만들었는지 (타격 + 수비 + 포지션)"], ["pa", "타석", f0, "타석 수"], ["avg", "타율", f3, "안타 / 타수"], ["obp", "출루율", f3, "출루한 비율"], ["slg", "장타율", f3, "타수당 루타"], ["wrc", "wRC+", f0, "리그 평균이 100인 득점 생산력"], ["woba", "wOBA", f3, "결과마다 득점 가치를 준 출루 능력"], ["xwoba", "기대 wOBA", f3, "두 선수의 능력과 상황으로 계산한 기대값. wOBA가 이보다 높으면 운이 좋았던 편"], ["babip", "BABIP", f3, "인플레이 타구가 안타가 된 비율"], ["bbp", "볼넷%", fp, "타석당 볼넷"], ["kp", "삼진%", fp, "타석당 삼진"], ["ev", "타구 속도", (v) => (v === null ? "-" : f1(v)), "평균 타구 속도 (km/h)"], ["hard", "강한 타구%", fp, "153km/h 이상 타구의 비율"], ["brl", "배럴%", fp, "빠르고 각도도 좋은 타구의 비율"], ["wpa", "WPA", f2, "승리 확률을 얼마나 끌어올렸는지 (1.00 = 1승)"]],
        P: [["war", "WAR", f1, "대체 선수보다 몇 승을 더 만들었는지 (FIP 기준)"], ["ip", "이닝", f1, "던진 이닝"], ["era", "ERA", f2, "평균자책점"], ["fip", "FIP", f2, "삼진 · 볼넷 · 홈런만으로 본 평균자책점. ERA가 이보다 낮으면 수비 · 운의 도움을 받은 편"], ["whip", "WHIP", f2, "이닝당 내보낸 주자 (안타 + 볼넷)"], ["k9", "K/9", f1, "9이닝당 삼진"], ["bb9", "BB/9", f1, "9이닝당 볼넷"], ["hr9", "HR/9", f1, "9이닝당 피홈런"], ["xwoba", "기대 피wOBA", f3, "능력과 상황으로 계산한 상대 타자의 기대 wOBA"], ["ev", "피타구 속도", f1, "맞은 타구의 평균 속도 (km/h)"], ["hard", "강한 타구%", fp, "153km/h 이상 타구의 비율"], ["brl", "배럴%", fp, "빠르고 각도도 좋은 타구를 맞은 비율"], ["wpa", "WPA", f2, "승리 확률을 얼마나 끌어올렸는지 (1.00 = 1승)"]],
    };
    const advNote = () => (S().advFrom ? `예전 저장 파일이라 타구 · 기대값 · FIP · WPA는 ${E.fmt(S().advFrom)} 경기부터 셉니다. ` : "");
    function advPane() {
        const g = Math.max(1, ...S().teams.map((t) => t.w + t.l + t.d)), k = advP ? "P" : "B", C = COL[k], so = C.find((c) => c[0] === advSort[k]), low = ["era", "fip", "whip", "bb9", "hr9", "kp"].includes(so[0]) || (advP && ["xwoba", "ev", "hard", "brl"].includes(so[0]));
        const list = Object.values(S().players).filter((p) => p.team !== null && (p.pos === "P") === advP && (!advMine || p.team === S().my) && (advMine ? (advP ? p.st.outs > 0 : p.st.pa > 0) : advP ? p.st.outs >= g * 1.2 : p.st.pa >= g * 2)).map((p) => [p, E.adv(p)]);
        const v = (x) => { const y = x[1][so[0]]; return y === null || !isFinite(y) ? (low ? 1e9 : -1e9) : y; }; list.sort((a, b) => (low ? v(a) - v(b) : v(b) - v(a)));
        return `<div class="row" style="margin-bottom:8px"><button data-a="advk" data-v="0" class="${advP ? "" : "on"}">타자</button><button data-a="advk" data-v="1" class="${advP ? "on" : ""}">투수</button><button data-a="advm" class="${advMine ? "on" : ""}">우리 선수만</button><span class="help">제목을 누르면 그 기록으로 정렬 · 이름을 누르면 선수 상세</span></div><div class="help" style="margin-bottom:8px">${advNote()}<b>${so[1]}</b>: ${so[3]}</div>
          <div class="card" style="overflow-x:auto"><table><tr><th>#</th><th>선수</th><th>구단</th>${C.map((c) => `<th class="so" data-a="advs" data-v="${c[0]}" title="${c[3]}" ${c === so ? "style='color:#f6e05e'" : ""}>${c[1]}${c === so ? " ▾" : ""}</th>`).join("")}</tr>
          ${list.slice(0, 50).map(([p, a], i) => `<tr class="${p.team === S().my ? "me" : ""}"><td>${i + 1}</td><td>${nm(p)}</td><td class="dim">${esc(E.T(p.team).nick)}</td>${C.map((c) => `<td ${c === so ? "style='color:#f6e05e;font-weight:700'" : ""}>${c[2](a[c[0]])}</td>`).join("")}</tr>`).join("") || `<tr><td class="dim" colspan="9">아직 기록이 없습니다. 시즌이 시작되면 쌓입니다.</td></tr>`}</table></div>`;
    }
    function plSheet() {
        const p = plId !== null && E.P(plId); if (!p) return "";
        const mine = p.team === S().my, pit = p.pos === "P", s = p.st, a = E.adv(p), k = pit ? "P" : "B", t = p.team !== null ? E.T(p.team) : null, sc = (v) => E.scoutRange(p, v);
        const RT = pit ? [["구위", p.stf], ["제구", p.ctl], ["체력", p.sta]] : [["컨택", p.con], ["파워", p.pow], ["선구", p.eye], ["주력", p.spd], ["수비", p.def]];
        const col = (v) => (v >= 67 ? "#e05252" : v >= 34 ? "#8fa3bd" : "#4a86d8");
        const pb = (pit ? ["xwoba", "fip", "k9", "bb9", "ev", "hard"] : ["xwoba", "wrc", "ev", "hard", "brl", "bbp", "kp"]).map((x) => { const c = COL[k].find((y) => y[0] === x), v = E.pctile(p, x); return v === null || a[x] === null ? "" : `<div class="pbar" title="${c[3]}"><span>${c[1]}</span><span class="tr"><i style="width:${Math.max(3, v)}%;background:${col(v)}"></i></span><span><b>${v}</b> <span class="help">${c[2](a[x])}</span></span></div>`; }).join("");
        const luck = !pit && s.xp >= 100 ? a.woba - a.xwoba : pit && a.fip !== null && s.outs >= 90 ? (a.fip - a.era) / 10 : null, lk = luck === null ? "" : Math.abs(luck) < (pit ? 0.05 : 0.02) ? "결과와 내용이 비슷합니다. 지금 성적이 실력에 가깝습니다." : luck > 0 ? "내용보다 결과가 좋습니다. 앞으로 성적이 내려갈 수 있습니다." : "내용보다 결과가 나쁩니다. 앞으로 성적이 오를 수 있습니다.";
        const ra = (s.ab || 0) - (s.la || 0), rh = s.h - (s.lh || 0), sp = !pit && !S().advFrom && s.lp ? `<div>왼손 투수 상대 <b>${f3(s.la ? s.lh / s.la || 0 : null)}</b> ${s.lhr || 0}홈런 (${s.lp}타석) · 오른손 투수 상대 <b>${f3(ra ? rh / ra : null)}</b> ${s.hr - (s.lhr || 0)}홈런 (${s.pa - s.lp}타석)</div>` : "";
        const lg = (p.log || []).slice().reverse(), hd = pit ? ["경기", "이닝", "승-패-세", "ERA", "삼진", "FIP", "WAR"] : ["경기", "타석", "타율", "홈런", "타점", "OPS", "wRC+", "WAR"], tn = (i) => (i === null || i === undefined ? "-" : esc(E.T(i).nick));
        const row = (r) => (pit ? [r[4], `${Math.floor(r[5] / 3)}${r[5] % 3 ? "." + (r[5] % 3) : ""}`, `${r[6]}-${r[7]}-${r[8]}`, f2(r[5] ? r[9] * 27 / r[5] : null), r[10], f2(r[11]), f1(r[12])] : [r[4], r[5], f3(r[6] ? r[7] / r[6] : null), r[8], r[9], f3(r[10]), f0(r[11]), f1(r[12])]);
        const now = pit ? [s.gp, E.ip(p), `${s.w}-${s.l}-${s.sv}`, E.era(p), s.pk, f2(a.fip), f1(a.war)] : [s.g, s.pa, E.avg(p), s.hr, s.rbi, f3(E.ops(p)), f0(a.wrc), f1(a.war)];
        const has = pit ? s.gp : s.g, done = lg.length && lg[0][0] === S().year, lab = mine && E.labOf(p.id);
        return `<div class="veil" data-a="plv"><div class="psheet" data-a="pls"><div class="row"><h2 style="margin:0">${p.fgn ? "🌐 " : ""}${esc(p.name)}</h2><span class="dim">${t ? esc(t.short) : "소속 없음"} · ${pit ? { SP: "선발 투수", RP: "불펜 투수", CL: "마무리 투수" }[p.role] || "투수" : E.POS_KO[p.pos]} · ${p.age}세 · ${E.handKo(p)}</span><span style="flex:1"></span>${mine && !lab ? `<button data-a="plab" data-v="${p.id}">🧪 육성 맡기기</button>` : ""}${t && !mine && E.tradeOpen() ? `<button data-a="pltr" data-v="${p.id}">🔄 트레이드 검토</button>` : ""}<button data-a="plx">✕ 닫기</button></div>
          <div class="grid2" style="margin-top:12px"><div><div class="card"><h3>능력 ${mine ? "" : "<span class='help'>스카우팅 범위</span>"}</h3><div class="row" style="gap:20px"><span>종합 <b style="font-size:1.4em">${sc(E.ovr(p))}</b></span>${RT.map(([n, v]) => `<span>${n} <b>${sc(v)}</b></span>`).join("")}${mine ? `<span class="dim">잠재 ${p.pot}</span>` : ""}</div>${pit ? `<div class="help" style="margin-top:6px">최고 구속 약 ${E.hand(p).velo}km/h · ${p.pit.join(", ")}</div>` : ""}<div class="help" style="margin-top:6px">연봉 ${p.sal}억 · 계약 ${p.yrs}년${p.inj ? ` · <span class="inj">${esc(p.inj.name)} ~${E.fmt(p.inj.ret)}</span>` : ""}${mine ? ` · 피로 ${Math.round(p.fat)}` : ""}${lab ? ` · 🧪 ${E.LAB[lab.k][0]} 훈련 ${lab.left}일 남음` : ""}</div></div>
          <div class="card"><h3>올 시즌</h3>${has ? `<div class="row" style="gap:18px">${COL[k].filter((c) => (pit ? ["ip", "era", "fip", "whip", "k9", "bb9", "war", "wpa"] : ["avg", "obp", "slg", "babip", "woba", "war", "wpa"]).includes(c[0])).map((c) => `<span title="${c[3]}"><span class="help">${c[1]}</span> <b>${c[2](a[c[0]])}</b></span>`).join("")}</div>${sp}` : `<div class="dim">아직 출전 기록이 없습니다.</div>`}</div></div>
          <div class="card"><h3>리그 안 위치 <span class="help">100 = 리그 최고</span></h3>${pb || `<div class="dim">비교할 기록이 아직 모자랍니다.</div>`}${lk && pb ? `<div style="margin-top:8px">💡 ${lk}</div>` : ""}${S().advFrom ? `<div class="help">${advNote()}</div>` : ""}</div></div>
          <div class="card" style="overflow-x:auto"><h3>연도별 기록</h3><table><tr><th>시즌</th><th>구단</th><th>나이</th>${mine ? "<th>종합</th>" : ""}${hd.map((x) => `<th>${x}</th>`).join("")}</tr>${has && !done ? `<tr class="me"><td>${S().year}</td><td>${tn(p.team)}</td><td>${p.age}</td>${mine ? `<td>${E.ovr(p)}</td>` : ""}${now.map((x) => `<td>${x}</td>`).join("")}</tr>` : ""}${lg.map((r) => `<tr><td>${r[0]}</td><td>${tn(r[1])}</td><td>${r[2]}</td>${mine ? `<td>${r[3]}</td>` : ""}${row(r).map((x) => `<td>${x}</td>`).join("")}</tr>`).join("") || (has ? "" : `<tr><td class="dim" colspan="10">시즌이 끝날 때마다 한 줄씩 쌓입니다.</td></tr>`)}</table></div></div></div>`;
    }
    // ---- v0.33 드래프트 화면 ----
    let drPos = "all", drSort = "v";
    function draftPane() {
        const s = S(), cl = s.dcls, d = s.droom, live = d && !d.done, POSF = [["all", "전체"], ["P", "투수"], ["C", "포수"], ["IF", "내야수"], ["OF", "외야수"]];
        const okp = (p) => drPos === "all" || (drPos === "IF" ? ["1B", "2B", "3B", "SS"] : drPos === "OF" ? ["LF", "CF", "RF"] : [drPos]).includes(p.pos);
        const rg = (r) => (r[0] === r[1] ? r[0] : `${r[0]}~${r[1]}`), clock = live ? E.drClock() : null, my = clock === s.my;
        const table = () => {
            const L = E.drLeft().map((id) => [E.P(id), E.drEst(id)]).sort((a, b) => (drSort === "fav" ? cl.fav.includes(b[0].id) - cl.fav.includes(a[0].id) : drSort === "cur" ? b[1].cur - a[1].cur : drSort === "a" ? b[1].a - a[1].a : 0) || b[1].v - a[1].v), ord = L.slice().sort((a, b) => b[1].v - a[1].v).map((x) => x[0].id), rec = my ? E.drBest(s.my) : null;
            const th = (k, t) => `<th class="so" data-a="drs" data-v="${k}" ${drSort === k ? "style='color:#f6e05e'" : ""}>${t}${drSort === k ? " ▾" : ""}</th>`;
            return `<div class="row" style="margin-bottom:8px">${POSF.map(([k, l]) => `<button data-a="drp" data-v="${k}" class="${drPos === k ? "on" : ""}">${l}</button>`).join("")}<span class="help">제목을 누르면 정렬 · ☆ 관심 표시는 맡겼을 때도 먼저 고려합니다</span></div>
              <table><tr>${th("fav", "☆")}${th("v", "평가")}<th>선수</th><th>위치</th><th>나이</th>${th("cur", "현재")}<th>잠재</th>${th("a", "정확도")}<th>스카우트 의견</th><th></th></tr>${L.filter((x) => okp(x[0])).map(([p, e]) => `<tr class="${p.id === rec ? "me" : ""}"><td class="click" data-a="drv" data-v="${p.id}" style="cursor:pointer;color:#f6e05e">${cl.fav.includes(p.id) ? "★" : "☆"}</td><td>${ord.indexOf(p.id) + 1}</td><td><b>${esc(p.name)}</b> <span class="dim" style="font-size:.85em">${E.handKo(p)}${p.pos === "P" ? ` · ${p.velo}km` : ""}</span></td><td>${p.pos === "P" ? (p.role === "SP" ? "선발" : "불펜") : E.POS_KO[p.pos]}</td><td>${p.age}</td><td>${rg(e.curR)}</td><td><b>${rg(e.potR)}</b></td><td><span class="wpb" style="width:70px;margin:0 6px 0 0"><i style="width:${e.a}%;background:${e.a >= 70 ? "#48bb78" : e.a >= 45 ? "#ecc94b" : "#e53e3e"}"></i></span>${e.a}%</td><td class="help">${E.drNote(p.id)}</td><td>${live ? `<button data-a="drt" data-v="${p.id}" class="${p.id === rec ? "rec" : ""}" ${my ? "" : "disabled style='opacity:.4'"}>${p.id === rec ? "★ " : ""}지명</button>` : `<button data-a="drf" data-v="${p.id}" class="${cl.focus.includes(p.id) ? "on" : ""}">${cl.focus.includes(p.id) ? "관찰 중" : "집중 관찰"}</button>`}</td></tr>`).join("")}</table>`;
        };
        const hist = () => { const h = (s.dhist || []).slice().reverse(); return h.length ? `<div class="card"><h3>우리가 뽑은 선수들</h3><table><tr><th>연도</th><th>지명</th><th>선수</th><th>위치</th><th>당시 평가</th><th>지금</th><th></th></tr>${h.map((x) => { const p = E.P(x.id); return `<tr><td>${x.y}</td><td>${x.r}라운드 ${x.n}번</td><td>${p && p.team !== null ? nm(p) : esc(x.name)}</td><td>${E.POS_KO[x.pos]}</td><td>잠재 ${x.est}</td><td>${p ? (p.team === s.my ? `종합 ${E.ovr(p)} · 잠재 ${p.pot}` : p.team === null ? "시즌 뒤 합류" : `종합 ${E.scoutRange(p, E.ovr(p))}`) : "-"}</td><td class="dim">${p ? (p.team === s.my ? `${p.lvl}군` : p.team === null ? "" : esc(E.T(p.team).short)) : "팀을 떠남"}</td></tr>`; }).join("")}</table></div>` : ""; };
        if (live) {
            const n = d.log.length, N = d.ord.length, up = []; for (let i = n; i < Math.min(n + 10, N * E.DR_ROUND); i++) up.push([i, d.ord[i % N]]);
            const lg = d.log.map((x, i) => [x, i]).reverse();
            return `<h2>드래프트 — ${Math.floor(n / N) + 1}라운드 ${n % N + 1}번째 (전체 ${n + 1}번)</h2>
              <div class="card" style="${my ? "border-color:#ecc94b" : ""}"><div class="row"><b style="font-size:1.25em">${my ? "우리 차례입니다. 선수를 고르세요" : `지금: ${esc(E.T(clock).short)}`}</b><span style="flex:1"></span>${my ? "" : `<button class="go" data-a="drme">우리 차례까지 ▶</button>`}<button data-a="dra">나머지 모두 맡기기</button></div>
              <div class="row" style="margin-top:8px;gap:6px">${up.map(([i, t], k) => `<span class="tag" style="border-left:5px solid ${E.T(t).color};${t === s.my ? "background:#744210;color:#fff;" : ""}${k ? "" : "outline:2px solid #ecc94b;"}">${i + 1} ${esc(E.T(t).nick)}</span>`).join("")}</div></div>
              <div style="display:flex;gap:14px;align-items:flex-start"><div class="card" style="flex:1;min-width:0;overflow-x:auto">${table()}</div><div class="card" style="width:330px;flex:none"><h3>지명 현황</h3>${lg.map(([x, i]) => { const p = E.P(x[1]); return `<div style="padding:4px 0;border-bottom:1px solid #263041;${x[0] === s.my ? "color:#f6e05e" : ""}"><span class="dim">${i + 1}</span> <b>${esc(p.name)}</b> ${E.POS_KO[p.pos]} <span class="dim">${esc(E.T(x[0]).nick)}</span></div>`; }).join("") || `<div class="dim">아직 지명이 없습니다.</div>`}</div></div>`;
        }
        if (cl) return `<h2>${s.year + 1} 신인 드래프트 후보</h2><div class="card"><div>드래프트: <b>${E.fmt(s.events.draft)}</b> · 후보 ${cl.ids.length}명 · ${E.DR_ROUND}라운드 · 성적이 낮은 구단부터 지명</div><div class="help">「집중 관찰」로 최대 ${E.DR_FOCUS}명까지 고르면 시즌 중 매주 월요일에 정확도가 12%p씩 오릅니다. 빈자리는 스카우트가 알아서 채우지만 5%p씩만 오릅니다. 정확도가 낮은 선수는 실제 실력이 평가와 많이 다를 수 있습니다.</div>
          <div style="margin-top:6px">집중 관찰 (${cl.focus.length}/${E.DR_FOCUS}): ${cl.focus.map((id) => `<b>${esc(E.P(id).name)}</b> ${E.drEst(id).a}%`).join(" · ") || "<span class='dim'>스카우트에게 맡김</span>"}</div></div><div class="card" style="overflow-x:auto">${table()}</div>${hist()}`;
        const v = d && d.view; return `<h2>드래프트</h2>${v ? `<div class="card"><h3>${s.year + 1} 드래프트 결과</h3><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px">${[1, 2, 3, 4, 5].map((r) => `<div><b>${r}라운드</b>${v.filter((x) => x.r === r).map((x) => `<div style="padding:3px 0;${x.t === s.my ? "color:#f6e05e;font-weight:700" : ""}"><span class="dim">${x.n}</span> ${esc(x.name)} ${E.POS_KO[x.pos]} <span class="dim">${esc(E.T(x.t).nick)}</span></div>`).join("")}</div>`).join("")}</div></div>` : `<div class="card dim">다음 드래프트 후보는 새 시즌 스프링캠프에 공개됩니다.</div>`}${hist()}`;
    }
    function labCard() {
        const s = S(), L = s.lab || [], p = labPick !== null && E.P(labPick), ok = p && p.team === s.my && !E.labOf(p.id) ? p : null;
        const cand = E.T(s.my).roster.map(E.P).filter((q) => !E.labOf(q.id) && !q.inj).sort((a, b) => (b.pot - E.ovr(b)) - (a.pot - E.ovr(a)) || a.age - b.age).slice(0, 14);
        return `<div class="card"><h3>🧪 육성 연구소 (${L.length}/${E.LAB_MAX})</h3><div class="help">선수를 골라 6주 동안 한 가지를 집중 훈련합니다. 한 과정 ${E.LAB_COST}억원, 훈련 중에는 피로가 조금 더 쌓입니다. 젊고 잠재력이 남아 있고 코치가 좋을수록 잘됩니다.</div>${labMsg ? `<div class="imp2">${esc(labMsg)}</div>` : ""}
          ${L.map((x) => { const q = E.P(x.id); return q ? `<div class="row" style="padding:5px 0">${nm(q)} <span>${E.LAB[x.k][0]}</span><span class="wpb" style="width:180px"><i style="width:${Math.round((1 - x.left / E.LAB_DAYS) * 100)}%"></i></span><span class="help">${x.left}일 남음${q.inj ? " (부상으로 멈춤)" : ""}</span><button data-a="labx" data-v="${x.id}">그만두기</button></div>` : ""; }).join("")}
          ${L.length < E.LAB_MAX ? `<div style="margin-top:10px"><b>누구를 맡길까요?</b> <span class="help">잠재력이 많이 남은 순서. 다른 선수는 선수 상세의 「육성 맡기기」로 고릅니다.</span></div><div class="row" style="margin-top:6px">${(ok && !cand.includes(ok) ? [ok] : []).concat(cand).map((q) => `<button data-a="labp" data-v="${q.id}" class="${ok === q ? "on" : ""}">${esc(q.name)} <span class="help">${E.POS_KO[q.pos]} ${q.age}세 ${E.ovr(q)}→${q.pot}</span></button>`).join("")}</div>
          ${ok ? `<div style="margin-top:10px"><b>${esc(ok.name)}</b>에게 무엇을 가르칠까요?</div><div class="row" style="margin-top:6px">${Object.keys(E.LAB).filter((k) => (E.LAB[k][1] === 1) === (ok.pos === "P")).map((k) => { const o = E.labOdds(ok, k); return `<button data-a="labgo" data-v="${ok.id}:${k}">${E.LAB[k][0]}${k === "pit" ? "" : ` (${ok[k]})`}<br><span class="help">성공 ${Math.round((o[0] + o[1]) * 100)}% · 크게 ${Math.round(o[0] * 100)}%</span></button>`; }).join("")}</div>` : ""}` : ""}</div>`;
    }
    function wpChart(r) {      // 경기 뒤 화면: 우리 팀 승리 확률 흐름 + 결정적 장면
        const w = r.wpl; if (!w || w.length < 5) return "";
        const X = (i) => 46 + i / (w.length - 1) * 940, Y = (v) => 14 + (1 - v) * 172, best = w.map((x, i) => [i, Math.abs(x[4])]).sort((a, b) => b[1] - a[1]).slice(0, 3).map((x) => x[0]).sort((a, b) => a - b);
        let ln = "", last = ""; w.forEach((x, i) => { const k = x[0] + (x[1] ? "t" : "b"); if (x[1] && k !== last && i) ln += `<line x1="${X(i)}" x2="${X(i)}" y1="14" y2="186" stroke="#263041"/><text x="${X(i) + 5}" y="203" fill="#8a99ad" font-size="15">${x[0]}회</text>`; last = k; });
        return `<div class="card"><h3>승리 확률 흐름 <span class="help">두 팀 전력이 같다고 보고 회 · 점수 · 주자로 계산</span></h3><svg viewBox="0 0 1000 210" style="width:100%;max-height:260px">${ln}<line x1="46" x2="986" y1="100" y2="100" stroke="#4a5568" stroke-dasharray="6 6"/><text x="4" y="22" fill="#8a99ad" font-size="15">100%</text><text x="10" y="105" fill="#8a99ad" font-size="15">50%</text><text x="18" y="188" fill="#8a99ad" font-size="15">0%</text>
          <polyline fill="none" stroke="#48bb78" stroke-width="3" points="${w.map((x, i) => `${X(i).toFixed(1)},${Y(x[2]).toFixed(1)}`).join(" ")}"/>${best.map((i, n) => `<circle cx="${X(i)}" cy="${Y(w[i][2])}" r="11" fill="#f6e05e"/><text x="${X(i)}" y="${Y(w[i][2]) + 5}" text-anchor="middle" font-size="15" font-weight="700" fill="#11161f">${n + 1}</text>`).join("")}</svg>
          ${best.map((i, n) => `<div style="padding:3px 0"><b class="imp2">${n + 1}</b> ${w[i][0]}회${w[i][1] ? "초" : "말"} ${esc(w[i][3].replace(/(홈런!) · \d+점/, "$1"))} <span class="${w[i][4] >= 0 ? "" : "imp3"}" ${w[i][4] >= 0 ? "style='color:#5fd38a'" : ""}>${w[i][4] >= 0 ? "+" : "−"}${Math.abs(w[i][4] * 100).toFixed(0)}%p</span></div>`).join("")}
          ${r.wpa && r.wpa.length ? `<div style="margin-top:8px"><span class="tag">승리 기여</span> ${r.wpa.map((x) => `<b>${esc(x.name)}</b> <span class="dim">${esc(x.team)} ${x.v >= 0 ? "+" : ""}${(x.v * 100).toFixed(0)}%p</span>`).join(" · ")}</div>` : ""}</div>`;
    }

    // ---- 시작 화면 ----
    function startScreen() {
        // 다시 그려도(구단 고르기 · 폰 돌리기) 입력하던 감독 이름은 남김
        const typed = (body.querySelector("#bbmgr") || {}).value;
        body.innerHTML = `<div class="start"><div class="box">
          <h2>⚾ 야구 감독</h2>
          <div class="dim">구단을 고르고 감독이 되어 144경기 시즌과 포스트시즌을 치릅니다. (구단 · 선수 이름은 모두 가상)</div>
          ${E.hasSave() ? `<div class="row" style="margin:16px 0"><button class="go" data-a="cont">이어하기</button><button data-a="wipe" class="warn">저장 지우기</button></div>` : ""}
          <h3 style="margin-top:16px">새 게임 — 구단 선택</h3>
          <div class="teams">${E.TEAMS.map((t, i) => `<button data-a="pick" data-v="${i}" class="${i === picked ? "on" : ""}" style="border-color:${t[2]}">${t[0]}<br><b>${t[1]}</b></button>`).join("")}</div>
          <div class="row">감독 이름 <input type="text" id="bbmgr" value="감독" maxlength="10"> <button class="go" data-a="new">시작</button></div>
          ${hallHtml()}
          <div class="help" style="margin-top:12px">Space: 진행 단추 · 경기 화면 Space: 일시정지/계속 · 모든 결정에는 추천안이 있고, 설정에서 "결정 자동 위임"을 켤 수 있습니다.</div>
        </div></div>`;
        const inp = body.querySelector("#bbmgr"); if (inp && typed != null) inp.value = typed; if (inp) inp.addEventListener("keydown", (e) => e.stopPropagation());
    }

    // 감독 수첩: 날마다 바뀌는 운영 요령 한 줄
    function tipHtml() { const L = window.BB_LINES, a = L && L.L && L.L.TIP; if (!a || !a.length || !S()) return ""; return `<div class="card"><h3>감독 수첩</h3><div>💡 ${esc(a[(S().dn * 7 + S().year) % a.length])}</div></div>`; }
    function hallHtml() { const h = E.hall(); return h.length ? `<h3 style="margin-top:16px">내 기록 (이 PC)</h3><div style="max-height:150px;overflow:auto">${h.slice().reverse().map((x) => `<div>${x.champ ? "🏆 " : ""}${x.y} ${esc(x.team)} · 감독 ${esc(x.mgr)} · ${x.w}승 ${x.l}패 ${x.d}무 · ${x.rank}위${x.champ ? " · 우승" : ""}${x.text ? `<div class="dim" style="margin:2px 0 6px 1.4em">${esc(x.text)}</div>` : ""}</div>`).join("")}</div>` : ""; }
    // ---- 위쪽 막대 (진행 단추는 화면 안에) ----
    function topBar() {
        const s = S(), t = E.T(s.my), na = E.nextAction();
        const st = E.standings().find((x) => x.t.id === s.my);
        const ph = { camp: "스프링캠프", season: "정규시즌", post: "포스트시즌", off: "오프시즌" }[s.phase];
        return `<div class="top mtop"><span class="tn" style="color:${t.color}">${esc(t.name)}</span>
          <span>${s.year} · ${E.fmt(s.dn)}(${E.WD[E.wday(s.dn)]}) · ${ph}</span>
          <span>${t.w}승 ${t.l}패 ${t.d}무 · ${st.rank}위</span><span class="dim mgr">감독 ${esc(s.mgr)}</span>${E.saveFail ? `<span class="imp3">⚠ 저장 실패 (브라우저 저장 공간 확인)</span>` : ""}
          <span class="grow"></span>
          <button class="go ${na.k === "decide" ? "warn" : ""}" data-a="adv">${tab === "lineup" && na.k === "lineup" ? "라인업 확정" : na.label} ▶</button></div>`;
    }
    function nav() {
        const n = E.pending().length;
        const items = [["home", "🏠 홈"], ["inbox", `📬 수신함${n ? ` (${n})` : ""}`], ["lineup", "📋 라인업"], ["roster", "👥 선수단"], ["stand", "🏆 순위"], ["sched", "📅 일정 · 결과"], ["lead", "📊 기록 순위"], ["rec", "🏛 기록실"], ["draft", "🎓 드래프트"], ["trade", "🔄 트레이드"], ["market", `✍ 시장${S().phase === "off" ? " (열림)" : ""}`], ["fin", "💰 재정"], ["coach", "🧢 코치 · 육성"], ["news", "📰 뉴스"], ["sns", "📱 SNS"], ["opt", "⚙ 설정"]];
        // 폰 세로에서는 아래 줄에 자주 쓰는 넷 + 「전체」만 두고 나머지는 펼침
        const main = ["home", "inbox", "lineup", "roster"], short = { inbox: `📬 수신${n ? ` (${n})` : ""}` };
        return `<div class="nav${menuOpen ? " open" : ""}">${items.map(([k, l]) => `<button data-a="tab" data-v="${k}" class="${tab === k ? "on" : ""}${main.includes(k) ? " main5" : ""}">${short[k] ? `<span class="lg">${l}</span><span class="sm">${short[k]}</span>` : l}</button>`).join("")}<button class="mbtn${menuOpen || !main.includes(tab) ? " on" : ""}" data-a="menu">${menuOpen ? "✕ 닫기" : "☰ 전체"}</button><div style="flex:1"></div><div class="help">Space = 진행</div></div>`;
    }
    function render() {
        if (!S()) return startScreen();
        if (tab === "game" && game) return renderGame();
        if (tab === "hl" && report && report.hl && report.hl.length) return renderHL();
        body.innerHTML = topBar() + `<div class="main">${nav()}<div class="pane">${pane()}</div></div>` + plSheet();
        if (root.classList.contains("ph")) pinNames();
    }
    // 폰에서 표를 옆으로 밀어도 이름 열은 남게 표시
    function pinNames() {
        for (const t of body.querySelectorAll("table")) {
            const head = t.rows[0]; if (!head) continue;
            const i = [...head.cells].findIndex((c) => c.tagName === "TH" && /^(선수|구단|타자|투수)$/.test(c.textContent.trim()));
            if (i >= 0) for (const r of t.rows) if (r.cells[i]) r.cells[i].classList.add("stk");
        }
    }
    function pane() {
        switch (tab) {
            case "inbox": return inboxPane();
            case "lineup": return lineupPane();
            case "roster": return rosterPane();
            case "stand": return standPane();
            case "sched": return schedPane();
            case "news": return newsPane();
            case "opt": return optPane();
            case "trade": return tradePane();
            case "market": return marketPane();
            case "fin": return finPane();
            case "coach": return coachPane();
            case "sns": return snsPane();
            case "after": return afterPane();
            case "lead": return leadPane();
            case "rec": return recPane();
            case "draft": return draftPane();
            default: return homePane();
        }
    }

    // ---- 홈 ----
    function homePane() {
        const s = S(), mg = E.myGameToday(), na = E.nextAction();
        let today = "";
        if (mg) {
            const opp = E.T(mg.h === s.my ? mg.a : mg.h), home = mg.h === s.my;
            const t = E.T(s.my);
            today = `<div class="card"><h3>오늘 경기 ${s.post && s.phase === "post" ? `· ${s.post.cur.name}` : ""}</h3>
              <div style="font-size:24px"><b>${home ? "홈" : "원정"}</b> vs <b style="color:${opp.color}">${esc(opp.name)}</b> <span class="dim">(${opp.w}승 ${opp.l}패)</span></div>
              <div>우리 선발: <b>${E.P(t.sp) ? esc(E.P(t.sp).name) : "-"}</b> · 라인업 ${s.lineupOk ? "확정됨 ✔" : "<span class='imp2'>확정 필요</span>"}</div>
              <div class="row" style="margin-top:8px">${!s.lineupOk ? `<button data-a="tab" data-v="lineup">라인업 확인</button>` : `<button class="go" data-a="play">경기 시작</button><button data-a="quick">즉시 결과</button>`}</div></div>`;
            today += `<div class="card"><h3>상대 전력 (${esc(opp.short)}) <span class="dim help">— 다른 구단 능력은 스카우팅 범위로 보입니다</span></h3>${oppTable(opp.id)}</div>`;
        } else today = `<div class="card"><h3>오늘</h3><div>${s.phase === "camp" ? `스프링캠프 중 · 개막 ${E.fmt(s.openDn)}` : s.phase === "off" ? "오프시즌입니다. 결산을 확인하고 다음 시즌을 시작하세요." : "우리 경기가 없는 날입니다."}</div></div>`;
        const pend = E.pending().slice(0, 5);
        const post = s.post ? `<div class="card"><h3>포스트시즌</h3>${s.post.rounds.map((r) => `<div>${r.name}: ${r.lo !== null && r.lo !== undefined ? `${esc(E.T(r.hi).short)} ${r.wh} - ${r.wl} ${esc(E.T(r.lo).short)}` : `${esc(E.T(r.hi).short)} 대기`}</div>`).join("")}${s.post.champ !== null && s.post.champ !== undefined ? `<div style="font-size:24px">🏆 ${esc(E.T(s.post.champ).name)}</div>` : ""}</div>` : "";
        return `<div class="grid2"><div>${today}${post}</div><div>
          <div class="card"><h3>처리할 일</h3>${pend.length ? pend.map((m) => `<div class="mi" data-a="openmail" data-v="${m.id}"><span class="imp${m.imp}">●</span> <span class="tag">${m.dept}</span>${esc(m.title)}</div>`).join("") + `<div class="row" style="margin-top:8px"><button class="rec" data-a="recall">추천안 모두 적용</button></div>` : `<div class="dim">없음 · 다음: ${na.label}</div>`}</div>
          <div class="card"><h3>순위 (상위 5)</h3>${miniStand()}</div>
          ${tipHtml()}
          <div class="card"><h3>최근 뉴스</h3>${s.news.slice(0, 5).map((n) => `<div>${n.big ? "★ " : ""}${esc(n.text)} <span class="dim">${E.fmt(n.dn)}</span></div>`).join("")}</div>
        </div></div>`;
    }
    function oppTable(tid) {
        const t = E.T(tid); E.autoLineup(tid, true);
        const rows = t.lineup.slice(0, 9).map((x, i) => { const p = E.P(x.id); return `<tr><td>${i + 1}</td><td>${nm(p)}</td><td>${E.POS_KO[x.pos]}</td><td>${E.scoutRange(p, p.con)}</td><td>${E.scoutRange(p, p.pow)}</td><td>${E.avg(p)}</td><td>${p.st.hr}</td></tr>`; }).join("");
        const sp = E.P(t.sp);
        return `<table><tr><th>#</th><th>선수</th><th>위치</th><th>컨택</th><th>파워</th><th>타율</th><th>홈런</th></tr>${rows}</table><div style="margin-top:6px">예상 선발: <b>${sp ? esc(sp.name) : "-"}</b> ${sp ? `구위 ${E.scoutRange(sp, sp.stf)} · ERA ${E.era(sp)}` : ""}</div>`;
    }
    function miniStand() { return `<table>${E.standings().slice(0, 5).map((x) => `<tr class="${x.t.id === S().my ? "me" : ""}"><td>${x.rank}</td><td>${esc(x.t.short)}</td><td>${x.t.w}-${x.t.l}-${x.t.d}</td><td>${x.gb ? x.gb.toFixed(1) : "-"}</td></tr>`).join("")}</table>`; }

    // ---- 수신함 (부서별 · 중요도 필터 · 추천안) ----
    function inboxPane() {
        const s = S();
        let list = s.inbox;
        if (mailFilter === "need") list = list.filter((m) => m.acts && !m.done);
        else if (mailFilter === "imp") list = list.filter((m) => m.imp >= 2);
        else if (mailFilter !== "all") list = list.filter((m) => m.dept === mailFilter);
        const m = s.inbox.find((x) => x.id === selMail) || list[0];
        if (m) { m.read = true; selMail = m.id; }
        const f = [["all", "전체"], ["need", "결정 필요"], ["imp", "중요"]].concat(E.DEPT.map((d) => [d, d]));
        return `<div class="row" style="margin-bottom:10px">${f.map(([k, l]) => `<button data-a="mf" data-v="${k}" class="${mailFilter === k ? "on" : ""}">${l}</button>`).join("")}<button class="rec" data-a="recall">추천안 모두 적용</button></div>
          <div class="mail"><div class="mlist">${list.slice(0, 120).map((x) => `<div class="mi ${x.read ? "" : "unread"} ${m && x.id === m.id ? "sel" : ""}" data-a="openmail" data-v="${x.id}"><span class="imp${x.imp}">●</span> <span class="tag">${x.dept}</span>${esc(x.title)} ${x.acts && !x.done ? "<b class='imp3'>[결정]</b>" : ""}<div class="dim help">${E.fmt(x.dn)}</div></div>`).join("") || "<div class='dim'>없음</div>"}</div>
          <div class="mview">${m ? mailView(m) : ""}</div></div>`;
    }
    function mailView(m) {
        let acts = "";
        if (m.acts && !m.done) acts = `<div class="row" style="margin-top:12px">${m.acts.map((a, i) => `<button data-a="act" data-v="${m.id}:${i}" class="${i === m.rec ? "rec" : ""}">${esc(a.label)}${i === m.rec ? " (추천)" : ""}</button>`).join("")}</div>`;
        else if (m.acts) acts = `<div class="dim" style="margin-top:12px">처리됨: ${esc(m.res)}</div>`;
        return `<div class="card"><div><span class="tag">${m.dept}</span><span class="imp${m.imp}">중요도 ${"●".repeat(m.imp)}</span> <span class="dim">${E.fmt(m.dn)}</span></div><h3 style="margin-top:8px">${esc(m.title)}</h3><div class="pre">${esc(m.body)}</div>${acts}</div>`;
    }

    // ---- 라인업 (추천 + 명시 확정 + 대체 후보 자동 제안) ----
    function lineupPane() {
        const s = S(), t = E.T(s.my), probs = E.lineupProblems(s.my), rep = E.replaceSuggest(s.my);
        const inLu = new Set(t.lineup.map((x) => x.id));
        const bat = (p) => `${p.con}/${p.pow}/${p.eye}/${p.spd}`;
        const st = (p) => p.inj ? `<span class="inj">부상 ${E.INJ_STAGE[p.inj.stage]} ~${E.fmt(p.inj.ret)}</span>` : p.fat >= 70 ? `<span class="tired">피로 ${Math.round(p.fat)}</span>` : `피로 ${Math.round(p.fat)}`;
        const rows = t.lineup.map((x, i) => { const p = E.P(x.id); return `<tr class="click ${luSel === i ? "sel" : ""}" data-a="lusel" data-v="${i}"><td>${i + 1}</td><td><b>${esc(p.name)}</b></td><td>${E.POS_KO[x.pos]}</td><td class="${E.posPenalty(p, x.pos) ? "tired" : "dim"}">${E.POS_KO[p.pos]}${E.posPenalty(p, x.pos) ? ` ⚠ 수비 -${E.posPenalty(p, x.pos)}` : ""}</td><td>${bat(p)}</td><td>${p.def}</td><td>${E.avg(p)}</td><td>${p.st.hr}</td><td>${st(p)}</td></tr>`; }).join("");
        const bench = E.lvl1(s.my).map(E.P).filter((p) => p.pos !== "P" && !inLu.has(p.id));
        const brows = bench.map((p) => `<tr class="click ${benchSel === p.id ? "sel" : ""}" data-a="bsel" data-v="${p.id}"><td>${esc(p.name)} <span class="dim" style="font-size:.85em">${E.handKo(p)}</span></td><td>${E.POS_KO[p.pos]}</td><td>${bat(p)}</td><td>${p.def}</td><td>${E.avg(p)}</td><td>${st(p)}</td></tr>`).join("");
        const sps = E.lvl1(s.my).map(E.P).filter((p) => p.pos === "P" && p.role === "SP");
        const sprow = sps.map((p) => `<button data-a="setsp" data-v="${p.id}" class="${t.sp === p.id ? "on" : ""}" ${E.spReady(p) ? "" : "disabled style='opacity:.45'"}>${esc(p.name)} <span class="help">ERA ${E.era(p)} · 피로 ${Math.round(p.fat)}</span></button>`).join("");
        return `<h2>라인업</h2>
          ${probs.length ? `<div class="band" style="margin-bottom:12px"><b>확정할 수 없음</b><div>${probs.map(esc).join("<br>")}</div>${rep.length ? `<div style="margin-top:6px">대체 후보: ${rep.map((r) => `${esc(E.P(r.out).name)} → <b>${esc(E.P(r.inn).name)}</b>`).join(", ")}</div><button class="rec" data-a="applyrep" style="margin-top:8px">대체 후보 적용 (추천)</button>` : ""}</div>` : ""}
          <div class="row" style="margin-bottom:10px"><button data-a="autolu">추천 라인업 적용</button><button class="go" data-a="confirm" ${probs.length ? "disabled style='opacity:.5'" : ""}>라인업 확정</button><button data-a="autolu2" class="${s.opt.autoLu ? "on" : ""}">문제 없으면 매일 자동 확정: ${s.opt.autoLu ? "켜짐" : "꺼짐"}</button></div>
          <div class="help" style="margin-bottom:10px">행을 두 번 눌러 타순 맞바꾸기 · 벤치 선수를 누른 뒤 타순 행을 누르면 교체 · 제 포지션이 아니면 수비가 깎여 상대 안타가 늘어납니다</div>
          <div class="card"><h3>선발 투수</h3><div class="row">${sprow}</div></div>
          <div class="card"><table><tr><th>타순</th><th>선수</th><th>자리</th><th>주 포지션</th><th>컨택/파워/선구/주력</th><th>수비력</th><th>타율</th><th>홈런</th><th>상태</th></tr>${rows}</table></div>
          <div class="card"><h3>벤치 (1군 야수)</h3><table><tr><th>선수</th><th>포지션</th><th>컨택/파워/선구/주력</th><th>수비력</th><th>타율</th><th>상태</th></tr>${brows || "<tr><td class='dim'>없음</td></tr>"}</table></div>`;
    }

    // ---- 선수단 (1군/2군 · 등록/말소) ----
    function rosterPane() {
        const s = S(), ids = rosterLvl === 1 ? E.lvl1(s.my) : E.lvl2(s.my);
        const ps = ids.map(E.P).sort((a, b) => (a.pos === "P") - (b.pos === "P") || E.ovr(b) - E.ovr(a));
        const bats = ps.filter((p) => p.pos !== "P"), pits = ps.filter((p) => p.pos === "P");
        const st = (p) => p.inj ? `<span class="inj">${esc(p.inj.name)} (${E.INJ_STAGE[p.inj.stage]}) ~${E.fmt(p.inj.ret)}</span>` : p.downUntil > s.dn ? `<span class="dim">등록 가능 ${E.fmt(p.downUntil)}</span>` : p.fat >= 70 ? `<span class="tired">피로 ${Math.round(p.fat)}</span>` : "";
        const btn = (p) => rosterLvl === 1 ? `<button data-a="down" data-v="${p.id}">말소</button>` : `<button data-a="up" data-v="${p.id}" ${p.inj || p.downUntil > s.dn ? "disabled style='opacity:.4'" : ""}>등록</button><button data-a="cut" data-v="${p.id}" class="${cutArm === p.id ? "warn" : ""}">${cutArm === p.id ? "한 번 더 누르면 방출" : "방출"}</button>`;
        return `<h2>선수단</h2><div class="row" style="margin-bottom:10px"><button data-a="rl" data-v="1" class="${rosterLvl === 1 ? "on" : ""}">1군 (${E.lvl1(s.my).length}/28)</button><button data-a="rl" data-v="2" class="${rosterLvl === 2 ? "on" : ""}">2군 (${E.lvl2(s.my).length})</button><span class="help">말소된 선수는 10일 뒤에 다시 등록할 수 있습니다</span></div>
          <div class="card"><h3>야수</h3><table><tr><th>선수</th><th>나이</th><th>포지션</th><th>종합</th><th>컨택</th><th>파워</th><th>선구</th><th>주력</th><th>수비</th><th>잠재</th><th>타율</th><th>홈런</th><th>타점</th><th>OPS</th><th>상태</th><th></th></tr>
          ${bats.map((p) => `<tr><td>${nm(p)} <span class="dim" style="font-size:.85em">${E.handKo(p)}</span></td><td>${p.age}</td><td>${E.POS_KO[p.pos]}</td><td>${E.ovr(p)}</td><td>${p.con}</td><td>${p.pow}</td><td>${p.eye}</td><td>${p.spd}</td><td>${p.def}</td><td class="dim">${p.pot}</td><td>${E.avg(p)}</td><td>${p.st.hr}</td><td>${p.st.rbi}</td><td>${E.ops(p).toFixed(3)}</td><td>${st(p)}</td><td>${btn(p)}</td></tr>`).join("")}</table></div>
          <div class="card"><h3>투수</h3><table><tr><th>선수</th><th>나이</th><th>역할</th><th>종합</th><th>구위</th><th>제구</th><th>체력</th><th>잠재</th><th>경기</th><th>이닝</th><th>ERA</th><th>승-패-세</th><th>삼진</th><th>상태</th><th></th></tr>
          ${pits.map((p) => `<tr><td>${nm(p)} <span class="dim" style="font-size:.85em">${E.handKo(p)} · ${E.hand(p).velo}km · ${p.pit.join("/")}</span></td><td>${p.age}</td><td>${{ SP: "선발", RP: "불펜", CL: "마무리" }[p.role] || "투수"}</td><td>${E.ovr(p)}</td><td>${p.stf}</td><td>${p.ctl}</td><td>${p.sta}</td><td class="dim">${p.pot}</td><td>${p.st.gp}</td><td>${E.ip(p)}</td><td>${E.era(p)}</td><td>${p.st.w}-${p.st.l}-${p.st.sv}</td><td>${p.st.pk}</td><td>${st(p)}${!E.rpAvail(p) && p.role !== "SP" && !p.inj && p.lvl === 1 ? " <span class='tired'>등판 제한</span>" : ""}</td><td>${btn(p)}</td></tr>`).join("")}</table></div>`;
    }

    // ---- 순위 (진출선 · 승차) ----
    function standPane() {
        const rows = E.standings().map((x) => `<tr class="${x.t.id === S().my ? "me" : ""} ${x.rank === 5 ? "cut" : ""}"><td>${x.rank}</td><td><b style="color:${x.t.color}">■</b> ${esc(x.t.name)}</td><td>${x.t.w + x.t.l + x.t.d}</td><td>${x.t.w}</td><td>${x.t.l}</td><td>${x.t.d}</td><td>${x.pct.toFixed(3)}</td><td>${x.gb ? x.gb.toFixed(1) : "-"}</td><td>${x.t.rs}</td><td>${x.t.ra}</td><td>${x.l10.filter((r) => r === "W").length}-${x.l10.filter((r) => r === "L").length}</td><td>${x.strk}</td></tr>`).join("");
        const ch = S().champ.slice(-5).map((c) => `${c.y}: ${esc(E.T(c.t).name)}`).join(" · ");
        return `<h2>순위</h2><div class="card"><table><tr><th>순위</th><th>구단</th><th>경기</th><th>승</th><th>패</th><th>무</th><th>승률</th><th>승차</th><th>득점</th><th>실점</th><th>최근10</th><th>연속</th></tr>${rows}</table><div class="help" style="margin-top:6px">노란 선 위 5개 구단이 포스트시즌(가을야구)에 나갑니다.</div></div>${ch ? `<div class="card"><h3>역대 우승</h3>${ch}</div>` : ""}${E.hall().length ? `<div class="card">${hallHtml()}</div>` : ""}`;
    }

    // ---- 일정 · 결과 ----
    function schedPane() {
        const s = S(), out = [];
        const days = Object.keys(s.sched).map(Number).sort((a, b) => a - b);
        for (const d of days) for (const e of s.sched[d]) if (e.h === s.my || e.a === s.my) out.push({ d, e });
        const near = out.filter((x) => x.d >= s.dn - 12 && x.d <= s.dn + 10);
        const rows = near.map(({ d, e }) => {
            const home = e.h === s.my, opp = E.T(home ? e.a : e.h), rival = !e.post && E.rivalOf(s.my) === opp.id;
            let r = "";
            if (e.res && e.res.rain) r = "<span class='dim'>우천 취소</span>";
            else if (e.res) { const ms = home ? e.res.sc[1] : e.res.sc[0], os = home ? e.res.sc[0] : e.res.sc[1]; r = `<b class="${ms > os ? "" : "dim"}">${ms > os ? "승" : ms < os ? "패" : "무"}</b> ${ms}-${os}`; }
            const box = s.games[s.year + "-" + d];
            return `<tr class="${d === s.dn ? "me" : ""} ${box ? "click" : ""}" ${box ? `data-a="box" data-v="${d}"` : ""}><td>${E.fmt(d)}(${E.WD[E.wday(d)]})</td><td>${home ? "홈" : "원정"}</td><td>${rival ? "⚔ " : ""}${esc(opp.name)}</td><td>${r}</td></tr>`;
        }).join("");
        return `<h2>일정 · 결과</h2><div class="card"><table><tr><th>날짜</th><th></th><th>상대</th><th>결과</th></tr>${rows}</table><div class="help">결과를 누르면 경기 기록(박스스코어)을 봅니다.</div></div><div id="bbbox"></div>`;
    }
    function boxView(d) {
        const s = S(), b = s.games[s.year + "-" + d]; if (!b) return "";
        const inn = Math.max(b.lines[0].length, 9);
        const hd = Array.from({ length: inn }, (_, i) => `<th>${i + 1}</th>`).join("");
        const line = (k, tid) => `<tr><td>${esc(E.T(tid).short)}</td>${Array.from({ length: inn }, (_, i) => `<td>${b.lines[k][i] ?? ""}</td>`).join("")}<td><b>${b.sc[k]}</b></td><td>${b.hits[k]}</td></tr>`;
        return `<div class="card"><h3>${E.fmt(d)} 경기 기록</h3><table><tr><th></th>${hd}<th>R</th><th>H</th></tr>${line(0, b.a)}${line(1, b.h)}</table><div class="log" style="max-height:260px;margin-top:8px">${b.log.map(esc).join("<br>")}</div></div>`;
    }

    // ---- 트레이드 ----
    function tradePane() {
        const s = S(); if (trTeam === null) trTeam = (s.my + 1) % 10;
        // 골라 둔 뒤 방출 · 은퇴 · 이적한 선수는 선택에서 뺌
        trGive = trGive.filter((id) => E.P(id) && E.P(id).team === s.my); trGet = trGet.filter((id) => E.P(id) && E.P(id).team === trTeam);
        const open = E.tradeOpen(), ti = E.teamInfo(trTeam);
        const row = (p, sel, a) => `<tr class="click ${sel ? "sel" : ""}" data-a="${a}" data-v="${p.id}"><td>${p.fgn ? "🌐 " : ""}<b>${esc(p.name)}</b>${ib(p)}</td><td>${p.lvl === 1 ? "1군" : "2군"}</td><td>${E.POS_KO[p.pos]}</td><td>${p.age}</td><td>${E.scoutRange(p, E.ovr(p))}</td><td class="dim">${p.team === s.my ? p.pot : "?"}</td><td>${p.sal}억 · ${p.yrs}년</td><td>${p.pos === "P" ? "ERA " + E.era(p) : E.avg(p) + " " + p.st.hr + "HR"}</td><td>${p.inj ? "<span class='inj'>부상</span>" : ""}</td></tr>`;
        const hd = "<tr><th>선수</th><th></th><th>위치</th><th>나이</th><th>종합</th><th>잠재</th><th>연봉</th><th>기록</th><th></th></tr>";
        const mine = E.T(s.my).roster.map(E.P).sort((a, b) => E.ovr(b) - E.ovr(a));
        const theirs = E.T(trTeam).roster.map(E.P).sort((a, b) => E.ovr(b) - E.ovr(a));
        const ev = trGive.length && trGet.length ? E.tradeEval(trGive, trGet) : null;
        return `<h2>트레이드 ${open ? "" : "<span class='imp3'>(마감 — 오프시즌에 다시 열림)</span>"}</h2>
          <div class="row tsel" style="margin-bottom:8px">상대 구단 ${s.teams.filter((t) => t.id !== s.my).map((t) => `<button data-a="trteam" data-v="${t.id}" class="${trTeam === t.id ? "on" : ""}">${esc(t.short)}</button>`).join("")}</div>
          <div class="card"><div class="row"><b>보낼 선수:</b> ${trGive.map((id) => esc(E.P(id).name)).join(", ") || "-"} <b style="margin-left:20px">받을 선수:</b> ${trGet.map((id) => esc(E.P(id).name)).join(", ") || "-"}</div>
          <div class="row" style="margin-top:8px"><button class="rec" data-a="trsug" ${trGet.length ? "" : "disabled style='opacity:.5'"}>받을 선수에 맞춰 보낼 선수 추천</button><button class="go" data-a="trdo" ${ev && ev.ok && open ? "" : "disabled style='opacity:.5'"}>제안하기</button><button data-a="trclr">비우기</button><button data-a="shop" ${trGive.length === 1 && open ? "" : "disabled style='opacity:.5'"} title="보낼 선수를 한 명만 고르고 누르세요">모든 구단에 제안받기</button></div>
          <div style="margin-top:6px">${ev ? `${ev.ok ? "✔" : "✘"} ${esc(ev.msg)}${ev.dsal !== undefined ? ` · 연봉 변화 ${ev.dsal >= 0 ? "+" : ""}${ev.dsal.toFixed(1)}억` : ""}` : `<span class="help">선수를 눌러 고르세요 (한쪽 최대 3명). 상대 능력은 스카우팅 범위입니다.</span>`} ${trMsg ? `<b>${esc(trMsg)}</b>` : ""}</div></div>
          <div class="card"><b>${esc(E.T(trTeam).short)}</b> 상황: <b>${ti.ko}</b> · 약한 자리 <span class="imp2">${ti.weak.join(", ") || "없음"}</span> · 여유 있는 자리 ${ti.strong.join(", ") || "없음"}<div class="help">약한 자리를 메워 주는 선수는 값을 더 쳐 주고, 젊은 팀을 만드는 구단은 25세 이하를 좋아하고 30대를 낮게 봅니다. 난이도(${E.DIFF[s.opt.diff === undefined ? 1 : s.opt.diff][0]})는 설정에서 바꿉니다.</div></div>
          ${shop && E.P(shop.id) && E.P(shop.id).team === s.my ? `<div class="card"><h3>${esc(E.P(shop.id).name)} — 받은 제안 ${shop.list.length}건 <button class="ib" data-a="shopx">✕</button></h3>${shop.list.length ? `<table>${shop.list.filter((x) => E.P(x.get) && E.P(x.get).team === x.tid).map((x) => { const q = E.P(x.get); return `<tr><td>${esc(E.T(x.tid).short)}</td><td class="help">${E.teamInfo(x.tid).ko}</td><td>${nm(q)}</td><td>${E.POS_KO[q.pos]}</td><td>${q.age}세</td><td>종합 ${E.scoutRange(q, E.ovr(q))}</td><td>${q.sal}억 · ${q.yrs}년</td><td><button data-a="shopgo" data-v="${x.tid}:${x.get}">이 제안 보기</button></td></tr>`; }).join("")}</table>` : `<div class="dim">맞는 제안이 없습니다.</div>`}</div>` : ""}
          <div class="grid2"><div class="card"><h3>${esc(E.T(s.my).short)} (우리)</h3><table>${hd}${mine.map((p) => row(p, trGive.includes(p.id), "trg")).join("")}</table></div>
          <div class="card"><h3>${esc(E.T(trTeam).short)}</h3><table>${hd}${theirs.map((p) => row(p, trGet.includes(p.id), "trr")).join("")}</table></div></div>`;
    }
    // ---- 시장 (FA · 외국인) ----
    function marketPane() {
        const s = S(), t = E.T(s.my);
        if (s.phase !== "off") return `<h2>시장</h2><div class="card">FA · 외국인 선수 · 코치 시장은 포스트시즌이 끝난 뒤 오프시즌 14일 동안 열립니다.<br>지금 외국인 선수: ${t.roster.map(E.P).filter((p) => p.fgn).map((p) => `${esc(p.name)} (${E.POS_KO[p.pos]}, ${p.sal}억) <button data-a="rel" data-v="${p.id}">방출</button>`).join(" ") || "없음"}</div>`;
        const fa = s.fa.map(E.P).filter((p) => p && p.team === null).sort((a, b) => E.ovr(b) - E.ovr(a));
        const fg = s.fgnPool.map(E.P).filter((p) => p && p.team === null).sort((a, b) => E.ovr(b) - E.ovr(a));
        const nf = t.roster.filter((id) => E.P(id).fgn).length;
        const ab = (p) => p.pos === "P" ? `구위 ${E.scoutRange(p, p.stf)} 제구 ${E.scoutRange(p, p.ctl)}` : `컨택 ${E.scoutRange(p, p.con)} 파워 ${E.scoutRange(p, p.pow)}`;
        return `<h2>시장 — 오프시즌 ${s.offDay}/14일 · 자금 ${t.money.toFixed(1)}억</h2><div class="row" style="margin-bottom:10px"><button data-a="offskip" ${s.offDay >= 14 ? "disabled style='opacity:.4'" : ""}>남은 오프시즌 건너뛰기</button>${t.money < 0 ? `<span class="imp3">자금이 적자라 FA 제안을 할 수 없습니다</span>` : ""}</div>${mkMsg ? `<div class="band" style="margin-bottom:10px">${esc(mkMsg)}</div>` : ""}
          <div class="card"><h3>FA 선수 (${fa.length}명) <span class="help">제안하면 다음 날 답이 옵니다 · 요구액보다 높을수록, 팬이 많을수록 잘 받아들임</span></h3><table><tr><th>선수</th><th>위치</th><th>나이</th><th>종합</th><th>능력</th><th>전 소속</th><th>요구</th><th>제안</th></tr>
          ${fa.slice(0, 40).map((p) => `<tr><td>${nm(p)}</td><td>${E.POS_KO[p.pos]}</td><td>${p.age}</td><td>${E.ovr(p)}</td><td class="help">${ab(p)}</td><td>${p.prev !== undefined ? esc(E.T(p.prev).short) : "-"}</td><td>${p.ask}억</td><td>${p.offer ? `<b>${p.offer.sal}억 × ${p.offer.yrs}년 제안 중</b>` : `<button data-a="fa" data-v="${p.id}:1:2">요구액 × 2년</button><button class="rec" data-a="fa" data-v="${p.id}:1.15:3">115% × 3년 (추천)</button><button data-a="fa" data-v="${p.id}:0.85:1">85% × 1년</button>`}</td></tr>`).join("") || "<tr><td class='dim'>남은 FA 없음</td></tr>"}</table></div>
          <div class="card"><h3>외국인 선수 후보 (보유 ${nf}/3) <span class="help">계약 1년 · 계약금 = 연봉의 20%</span></h3>
          <div class="row" style="margin-bottom:8px">보유: ${t.roster.map(E.P).filter((p) => p.fgn).map((p) => `${esc(p.name)} (${E.POS_KO[p.pos]}, 종합 ${E.ovr(p)}) <button data-a="rel" data-v="${p.id}">방출</button>`).join(" ")}</div>
          <table><tr><th>선수</th><th>위치</th><th>나이</th><th>능력 (스카우팅)</th><th>연봉</th><th></th></tr>${fg.map((p) => `<tr><td>🌐 <b>${esc(p.name)}</b></td><td>${E.POS_KO[p.pos]}</td><td>${p.age}</td><td>${ab(p)}</td><td>${p.sal}억</td><td><button data-a="fgn" data-v="${p.id}" ${nf >= 3 ? "disabled style='opacity:.4'" : ""}>계약</button></td></tr>`).join("") || "<tr><td class='dim'>후보 없음</td></tr>"}</table></div>`;
    }
    // ---- 재정 ----
    function finPane() {
        const s = S(), t = E.T(s.my), f = t.fin;
        const inc = f.gate + f.spon + f.merch, out = f.sal + f.coach + (f.ops || 0) + f.fa;
        const top = t.roster.map(E.P).sort((a, b) => b.sal - a.sal).slice(0, 10);
        return `<h2>재정</h2><div class="grid2"><div>
          <div class="card"><h3>보유 자금</h3><div style="font-size:34px;font-weight:800;color:${t.money < 0 ? "#fc8181" : "#9ae6b4"}">${t.money.toFixed(1)}억원</div>
          <div>연봉 총액 ${E.payroll(s.my).toFixed(1)}억 · 코치진 ${E.coachCost(t).toFixed(1)}억 / 시즌</div></div>
          <div class="card"><h3>올해 수입 · 지출</h3><table>
          <tr><td>입장 수입</td><td>${f.gate.toFixed(1)}억</td></tr><tr><td>스폰서 · 중계</td><td>${f.spon.toFixed(1)}억</td></tr><tr><td>상품 판매</td><td>${f.merch.toFixed(1)}억</td></tr><tr><th>수입 합계</th><th>${inc.toFixed(1)}억</th></tr>
          <tr><td>선수 연봉</td><td>${f.sal.toFixed(1)}억</td></tr><tr><td>코치진</td><td>${f.coach.toFixed(1)}억</td></tr><tr><td>구단 운영</td><td>${(f.ops || 0).toFixed(1)}억</td></tr><tr><td>계약금</td><td>${f.fa.toFixed(1)}억</td></tr><tr><th>지출 합계</th><th>${out.toFixed(1)}억</th></tr></table></div></div><div>
          <div class="card"><h3>입장권 가격</h3><div class="row">${[1, 1.5, 2, 2.5, 3, 4].map((v) => `<button data-a="ticket" data-v="${v}" class="${t.ticket === v ? "on" : ""}">${v}만원</button>`).join("")}</div>
          <div style="margin-top:6px">예상 관중 ${E.attendance(t).toLocaleString()}명 · 경기당 입장 수입 ${(E.attendance(t) * t.ticket / 1e4).toFixed(2)}억</div><div class="help">비싸면 관중이 줄고, 팬 관심 · 성적이 오르면 관중이 늡니다.</div></div>
          <div class="card"><h3>팬 · 선수단</h3><div>팬 관심 ${t.fan.toFixed(0)} / 100 · 선수단 사기 ${t.mor.toFixed(0)} / 100</div><div class="help">사기는 타격에 조금 영향을 줍니다. 인터뷰 답변 · 승패로 바뀝니다.</div></div>
          <div class="card"><h3>고액 연봉 10명</h3><table>${top.map((p) => `<tr><td>${p.fgn ? "🌐 " : ""}${esc(p.name)}</td><td>${E.POS_KO[p.pos]}</td><td>${p.sal}억</td><td>${p.yrs}년 남음</td></tr>`).join("")}</table></div></div></div>`;
    }
    // ---- 코치진 ----
    function coachPane() {
        const s = S(), t = E.T(s.my), eff = { bat: "만 29세 이하 타자 성장", pit: "만 29세 이하 투수 성장", cond: "피로 회복 · 부상 위험" };
        return `<h2>코치진 · 육성</h2>${labCard()}${mkMsg ? `<div class="band" style="margin-bottom:10px">${esc(mkMsg)}</div>` : ""}<div class="card"><table><tr><th>보직</th><th>이름</th><th>능력</th><th>연봉</th><th>효과</th></tr>${Object.entries(t.coach).map(([k, c]) => `<tr><td>${E.COACH_K[k]}</td><td><b>${esc(c.name)}</b></td><td>${c.lv}</td><td>${c.sal}억</td><td class="help">${eff[k]}</td></tr>`).join("")}</table></div>
          <div class="card"><h3>코치 후보 ${s.phase === "off" ? "" : "<span class='help'>— 오프시즌에 열림</span>"}</h3>${s.phase === "off" ? `<table><tr><th>보직</th><th>이름</th><th>능력</th><th>연봉</th><th></th></tr>${s.coachPool.map((c, i) => `<tr><td>${E.COACH_K[c.kind]}</td><td>${esc(c.name)}</td><td>${c.lv} <span class="help">(지금 ${t.coach[c.kind].lv})</span></td><td>${c.sal}억</td><td><button data-a="hire" data-v="${c.kind}:${i}" class="${c.lv > t.coach[c.kind].lv ? "rec" : ""}">선임</button></td></tr>`).join("")}</table>` : "<div class='dim'>없음</div>"}</div>`;
    }
    // 기록실: 통산 순위 · 구단 기록 · 역대 시즌 · 기념 기록
    function recPane() {
        const s = S(), my = s.my, K = [["hr", "홈런"], ["h", "안타"], ["rbi", "타점"], ["w", "승리"], ["pk", "탈삼진"], ["sv", "세이브"]];
        const box = ([k, label]) => `<div class="card"><h3>통산 ${label}</h3><table>${E.careerLeaders(k, 8).map((x, i) => `<tr class="${x.team === my && !x.ret ? "me" : ""}"><td>${i + 1}</td><td><b>${esc(x.name)}</b></td><td class="dim">${x.ret ? `은퇴 (${x.ret})` : esc((E.T(x.team) || {}).short || "")}</td><td>${x.v}</td></tr>`).join("") || "<tr><td class='dim'>아직 기록 없음</td></tr>"}</table></div>`;
        const cr = s.clubRec || {}, crRows = ["hr", "h", "rbi", "avg", "w", "pk", "sv", "era", "wins"].filter((k) => cr[k]).map((k) => `<tr><td>${cr[k].label}</td><td><b>${esc(cr[k].show)}</b></td><td>${esc(cr[k].name)}</td><td class="dim">${cr[k].y}</td></tr>`).join("");
        const hist = (s.clubHist || []).slice().reverse().map((h) => `<tr><td>${h.y}</td><td>${h.w}승 ${h.l}패 ${h.d}무</td><td>${h.rank}위</td><td>${h.champ ? "🏆 우승" : ""}</td></tr>`).join("");
        const champs = (s.champs || []).slice().reverse().map((c) => `<tr class="${c.team === my ? "me" : ""}"><td>${c.y}</td><td>${c.team === null || c.team === undefined ? "-" : esc(E.T(c.team).short)}</td></tr>`).join("");
        const rr = s.rivalRec, rv = E.rivalOf(my), miles = (s.miles || []).slice(0, 30).map((m) => `<div style="padding:3px 0"><span class="dim">${m.y}</span> ${esc(m.text)}</div>`).join("");
        return `<h2>기록실</h2><div class="help" style="margin-bottom:8px">통산 기록은 입단 뒤 쌓인 기록입니다(게임을 시작하기 전 기록은 나이와 능력으로 어림한 값). 올 시즌 순위는 "기록 순위"에서 봅니다. <button data-a="tab" data-v="lead">기록 순위 보기</button></div>
          <div class="grid2"><div>${K.slice(0, 3).map(box).join("")}</div><div>${K.slice(3).map(box).join("")}</div></div>
          <div class="grid2"><div><div class="card"><h3>구단 단일 시즌 최고 기록</h3>${crRows ? `<table>${crRows}</table>` : `<div class="dim">첫 시즌이 끝나면 기록됩니다.</div>`}</div>
            <div class="card"><h3>라이벌 · ${rv === undefined ? "-" : esc(E.T(rv).short)}</h3><div>${rr ? `통산 맞대결 ${rr.w}승 ${rr.l}패 ${rr.d}무` : "아직 맞대결이 없습니다."}</div><div class="dim">라이벌전은 관중이 더 오고, 이기고 질 때 팬 관심이 더 크게 움직입니다.</div></div></div>
            <div><div class="card"><h3>구단 역대 시즌</h3>${hist ? `<table>${hist}</table>` : `<div class="dim">첫 시즌이 끝나면 기록됩니다.</div>`}</div>
            <div class="card"><h3>역대 우승팀</h3>${champs ? `<table>${champs}</table>` : `<div class="dim">아직 없습니다.</div>`}</div></div></div>
          <div class="card"><h3>기념 기록</h3>${miles || `<div class="dim">통산 100홈런 · 1000안타 · 100승 같은 기록과 노히트 · 완봉 · 사이클링 히트가 나오면 여기에 남습니다.</div>`}</div>`;
    }
    // 경기 하이라이트: 그날의 중요한 장면을 3D 로 다시 봄
    let hlRun = 0;
    function renderHL() {
        const r = report, id = ++hlRun;
        body.innerHTML = topBar() + `<div class="main" style="padding:12px 16px"><div class="gv"><div class="gleft"><div class="cvw"><div class="dim" id="hlwait">3D 화면을 준비하는 중…</div></div>
          <div class="row" style="margin-top:8px;align-items:center"><b id="hlcap" style="flex:1;font-size:1.15em">하이라이트</b><button data-a="hlskip">다음 장면 ▶</button><button class="go" data-a="hlend">닫기</button></div></div></div></div>`;
        ensureTV();
        const wait = () => {
            if (id !== hlRun || tab !== "hl") return;
            if (tvState === "fail") { const w = body.querySelector("#hlwait"); if (w) w.textContent = "3D 화면을 불러오지 못했습니다."; return; }
            if (tvState !== "ready" || !tv) return void setTimeout(wait, 200);
            const box = body.querySelector(".cvw"); if (!box) return; box.innerHTML = ""; box.appendChild(tv.dom); tv.setPaused(false);
            let i = 0; const step = () => {
                if (id !== hlRun || tab !== "hl") return; if (i >= r.hl.length) return act("hlend");
                const h = r.hl[i++], cap = body.querySelector("#hlcap"); if (cap) cap.textContent = `하이라이트 ${i}/${r.hl.length} · ${h.cap}`;
                let g2; try { g2 = JSON.parse(h.snap); } catch (e) { return step(); }
                const k = ++hlSeq; tv.cancel(); tv.sync(g2); hlNext = step;
                setTimeout(() => { if (k !== hlSeq || id !== hlRun || tab !== "hl") return; tv.play(Object.assign({}, h.info), 2).then(() => { if (k === hlSeq) setTimeout(() => { if (k === hlSeq) step(); }, 700); }); }, 500);
            }; step();
        }; wait();
    }
    let hlNext = null, hlSeq = 0;
    function leadPane() {
        const L = E.leaders(), my = S().my;
        const box = (title, arr, f) => `<div class="card"><h3>${title}</h3><table>${arr.map((p, i) => `<tr class="${p.team === my ? "me" : ""}"><td>${i + 1}</td><td>${nm(p)}</td><td class="dim">${esc(E.T(p.team).short)}</td><td>${f(p)}</td></tr>`).join("") || "<tr><td class='dim'>아직 기록 없음</td></tr>"}</table></div>`;
        const tb = `<h2>기록 순위</h2><div class="row" style="margin-bottom:10px"><button data-a="ldt" data-v="top" class="${ldTab === "top" ? "on" : ""}">부문별 순위</button><button data-a="ldt" data-v="adv" class="${ldTab === "adv" ? "on" : ""}">세부 기록 (WAR · 타구 속도 …)</button></div>`;
        if (ldTab === "adv") return tb + advPane();
        return `${tb}<div class="help" style="margin-bottom:8px">타율 · OPS · 평균자책점은 규정 타석 · 이닝을 채운 선수만 나옵니다. 파란 줄은 우리 선수입니다.</div><div class="grid2"><div>${box("타율", L.avg, E.avg)}${box("홈런", L.hr, (p) => p.st.hr)}${box("타점", L.rbi, (p) => p.st.rbi)}${box("OPS", L.ops, (p) => E.ops(p).toFixed(3))}</div>
          <div>${box("평균자책점", L.era, E.era)}${box("다승", L.w, (p) => p.st.w)}${box("세이브", L.sv, (p) => p.st.sv)}${box("탈삼진", L.k, (p) => p.st.pk)}</div></div>`;
    }
    // 경기 뒤 화면: 직접 관전한 경기가 끝나면 한 번 보여 준다
    function afterPane() {
        const r = report; if (!r) return homePane();
        const inn = Math.max(9, r.lines[0].length), col = r.res === "W" ? "#5fd38a" : r.res === "L" ? "#ff7b7b" : "#e8c35a";
        const th = `<tr><th style="text-align:left">팀</th>${Array.from({ length: inn }, (_, i) => `<th>${i + 1}</th>`).join("")}<th>득점</th><th>안타</th></tr>`;
        const tr = (k) => `<tr><td style="text-align:left">${k === r.mine ? "<b>" : ""}${esc(r.names[k])}${k === r.mine ? "</b>" : ""}</td>${Array.from({ length: inn }, (_, i) => `<td>${r.lines[k][i] === undefined ? (i < 9 ? "x" : "") : r.lines[k][i]}</td>`).join("")}<td><b>${r.sc[k]}</b></td><td>${r.hits[k]}</td></tr>`;
        const who = (lab, x) => x ? `<div style="padding:4px 0"><span class="tag">${lab}</span> <b>${esc(x.name)}</b> <span class="dim">${esc(x.line)}</span></div>` : "";
        return `<h2>경기 결과${r.post ? " · 포스트시즌" : r.derby ? " · ⚔ 라이벌전" : ""}</h2>
          <div class="card"><div style="font-size:1.5em;font-weight:700;color:${col}">${r.res === "W" ? "승리" : r.res === "L" ? "패배" : "무승부"} ${r.ms} - ${r.os}</div>
            <div style="overflow-x:auto;margin-top:8px"><table>${th}${tr(0)}${tr(1)}</table></div></div>
          ${wpChart(r)}
          <div class="card"><h3>오늘의 선수</h3>${who("우리 타자", r.hero)}${who("우리 선발", r.sp)}${who("상대 타자", r.rival)}${r.hrs.length ? `<div style="padding:4px 0"><span class="tag">홈런</span> ${r.hrs.map(esc).join(", ")}</div>` : ""}</div>
          ${r.miles && r.miles.length ? `<div class="card"><h3>🎉 기념 기록</h3>${r.miles.map((m) => `<div style="padding:4px 0"><b>${esc(m.name)}</b> ${esc(m.text)}</div>`).join("")}</div>` : ""}
          ${r.news.length ? `<div class="card"><h3>기사</h3>${r.news.map((t) => `<div style="padding:4px 0">📰 ${esc(t)}</div>`).join("")}</div>` : ""}
          <div class="card"><h3>팬 반응</h3>${r.sns.map((x) => `<div style="padding:6px 0;border-bottom:1px solid #263041"><b>${esc(x.who)}</b> <span class="tag">#${esc(x.tag)}</span> ${esc(snsText(x))} <span class="dim">♥ ${x.like}</span></div>`).join("") || `<div class="dim">아직 반응이 없습니다.</div>`}
            <div class="row" style="margin-top:8px"><button data-a="tab" data-v="sns">팬 SNS 더 보기</button></div></div>
          <div class="row">${r.iv && E.S.inbox.some((m) => m.id === r.iv && !m.done) ? `<button data-a="openmail" data-v="${r.iv}">🎤 기자 인터뷰 답하기</button>` : ""}${r.hl && r.hl.length ? `<button data-a="hl">🎬 하이라이트 보기 (${r.hl.length}장면)</button>` : ""}<button class="go" data-a="afterok">홈으로 ▶</button></div>`;
    }
    const snsText = (x) => (S().opt.swear && x.x ? x.x : x.text);   // 설정에 따라 욕설판 / 보통 글
    function snsPane() { return `<h2>팬 SNS</h2><div class="card">${S().sns.slice(0, 80).map((x) => `<div style="padding:6px 0;border-bottom:1px solid #263041"><b>${esc(x.who)}</b> <span class="tag">#${esc(x.tag)}</span> ${esc(snsText(x))} <span class="dim">♥ ${x.like} · ${E.fmt(x.dn)}</span></div>`).join("") || "<div class='dim'>아직 글이 없습니다</div>"}</div>`; }

    function newsPane() { return `<h2>뉴스</h2><div class="card">${S().news.slice(0, 120).map((n) => `<div style="padding:4px 0;border-bottom:1px solid #263041">${n.big ? "<b>★ " : ""}${esc(n.text)}${n.big ? "</b>" : ""} <span class="dim">${E.fmt(n.dn)}</span></div>`).join("")}</div>`; }

    function optPane() {
        const o = S().opt;
        const w = [["key", "주요 상황만"], ["pa", "타석마다"], ["full", "경기 전체"], ["inn", "이닝마다"], ["result", "결과만"]];
        return `<h2>설정</h2>
          <div class="card"><h3>경기 관전 범위 (기본)</h3><div class="row">${w.map(([k, l]) => `<button data-a="watch" data-v="${k}" class="${o.watch === k ? "on" : ""}">${l}</button>`).join("")}</div></div>
          <div class="card"><h3>난이도 (트레이드 · FA)</h3><div class="row">${E.DIFF.map((d, i) => `<button data-a="diff" data-v="${i}" class="${(o.diff === undefined ? 1 : o.diff) === i ? "on" : ""}">${d[0]}</button>`).join("")}<span class="help">다른 구단이 트레이드에서 요구하는 값과 FA가 제안을 받아들일 확률이 바뀝니다. 경기 결과에는 영향이 없습니다</span></div></div>
          <div class="card"><h3>경기 뒤 화면</h3><div class="dim">직접 관전한 경기가 끝나면 점수표 · 오늘의 선수 · 기사 · 팬 반응을 보여 줍니다. 결과만 넘긴 경기에는 나오지 않습니다.</div><div class="row" style="margin-top:6px"><button data-a="after" data-v="1" class="${o.after !== false ? "on" : ""}">보기</button><button data-a="after" data-v="0" class="${o.after === false ? "on" : ""}">안 보기</button></div></div>
          <div class="card"><h3>SNS 욕설</h3><div class="dim">팬 SNS 글을 욕설이 섞인 판으로 보여 줍니다. 이미 쌓인 글도 함께 바뀝니다. 처음에는 꺼져 있습니다.</div><div class="row" style="margin-top:6px"><button data-a="swear" data-v="1" class="${o.swear ? "on" : ""}">보이기</button><button data-a="swear" data-v="0" class="${o.swear ? "" : "on"}">보이지 않기</button></div></div>
          <div class="card"><h3>경기 시점</h3><div class="row"><button data-a="view">${o.view === "3d" ? "3D 중계 화면" : "2D 위에서 보기"}</button><span class="help">3D 는 중계 카메라처럼 투구 · 타구 · 수비 · 주루를 보여 줍니다. '타석마다'는 모든 타석, '주요 상황만'은 득점 · 홈런 · 승부처만 재생합니다</span></div></div>
          ${voiceCard()}
          <div class="card"><h3>경기 속도</h3><div class="row">${[1, 2, 3, 4].map((v) => `<button data-a="speed" data-v="${v}" class="${o.speed === v ? "on" : ""}">${v}배</button>`).join("")}</div></div>
          <div class="card"><h3>주요 상황 자동 정지</h3><div class="row"><button data-a="ap" class="${o.autoPause ? "on" : ""}">${o.autoPause ? "켜짐" : "꺼짐"}</button><span class="help">승부처 · 투수 교체 시점에 멈추고 추천안을 띄웁니다</span></div></div>
          <div class="card"><h3>라인업 자동 확정</h3><div class="row"><button data-a="autolu2" class="${o.autoLu ? "on" : ""}">${o.autoLu ? "켜짐" : "꺼짐"}</button><span class="help">켜면 라인업에 문제가 없는 날은 확인 단계를 건너뛰고 바로 "경기 시작"이 됩니다</span></div></div>
          <div class="card"><h3>결정 자동 위임</h3><div class="row"><button data-a="dg" class="${o.delegate ? "on" : ""}">${o.delegate ? "켜짐" : "꺼짐"}</button><span class="help">켜면 새 결정은 추천안으로 바로 처리되고 기록만 남습니다</span></div></div>
          <div class="card"><h3>저장</h3><div class="row"><button data-a="save">지금 저장</button><button class="warn" data-a="quit">시작 화면으로</button></div><div class="help">하루가 지날 때마다, 경기가 끝날 때마다 자동 저장됩니다 (이 PC의 브라우저 저장소).</div></div>`;
    }

    // ---- 경기 화면 (2D 이름표 · 관전 범위 · 자동 정지 · 개입 띠) ----
    let report = null;
    let watch = "key", pinchOpen = false, rpOpen = false;
    // ---- 3D 중계 화면 (three.js + Blender 모델) — 처음 켤 때만 파일을 불러옴 ----
    let shown = null, hold = false, runOpen = false;      // shown: 장면이 나오는 동안 화면에 보여 줄 타석 앞 상태 (결과를 미리 알려 주지 않게) · hold: 이 타석 뒤 멈춤
    let tv = null, tvState = "none", tvBusy = false;                 // none · loading · ready · fail
    const addScript = (src) => new Promise((ok, no) => { const el = document.createElement("script"); el.src = src; el.onload = ok; el.onerror = no; document.head.appendChild(el); });
    // 소리 · 해설 (voice.js): 3D 와 2D 가 함께 씀
    let castP = null; const needCast = () => castP || (castP = (window.BBCast ? Promise.resolve() : addScript(BASE + "baseball/voice.js")).then(() => { if (window.BBVoiceAI) { window.BBVoiceAI.onChange(aiChanged); window.BBVoiceAI.resume(); } }).catch(() => { }));
    let aiSt = ""; function aiChanged() { const A = window.BBVoiceAI, chg = aiSt !== A.state; aiSt = A.state; if (chg && (A.ready || A.state === "none" || A.state === "fail")) { if (tv && tv.voiceUI) tv.voiceUI(); flat.voiceUI(); } const el = body.querySelector("#aibox"); if (el && tab === "opt") { if (chg) keepScroll(); else el.innerHTML = aiBox(); } }
    function ensureTV() {
        if (tvState !== "none") return; tvState = "loading";
        const need = []; if (!window.R3D_THREE) need.push(BASE + "racer3d/three3d.js"); if (!window.BB3D_ASSETS) need.push(BASE + "baseball/assets3d.js"); if (!window.BB3D_CLIPS2) need.push(BASE + "baseball/clips2.js"); if (!window.BBView3D) need.push(BASE + "baseball/view3d.js");
        need.reduce((pr, src) => pr.then(() => addScript(src)), needCast())
            .then(() => { tv = window.BBView3D.create(E); tvState = "ready"; if (game && tab === "game") render(); })
            .catch(() => { tvState = "fail"; if (game && tab === "game") render(); });
    }
    const tvOn = () => !!(tv && tvState === "ready" && S() && S().opt.view === "3d");
    // v0.26 경기 전체 보기: 타석 결과(ev)와 투구 수에 맞는 앞선 공들(볼 B · 스트라이크 S · 헛스윙 W · 파울 F)을 만듦
    function pitchSeq(ev, pcs) {
        if (ev === "KD") ev = "K"; if (!["K", "BB", "HBP", "1B", "2B", "3B", "HR", "GO", "FO", "E"].includes(ev)) return [];
        const needS = ev === "K" ? 2 : 0, needB = ev === "BB" ? 3 : 0; let n = Math.max(pcs - 1, needS + needB), b = 0, s = 0; const out = [];
        for (let i = 0; i < n; i++) {
            const left = n - i, opt = [];
            if (needB - b >= left && b < 3) opt.push("B");
            else if (needS - s >= left && s < 2) opt.push(Math.random() < 0.5 ? "S" : Math.random() < 0.5 ? "W" : "F");
            else { if (b < 3 && !(ev === "BB" ? false : b === 3)) opt.push("B", "B"); if (s < 2) opt.push("S", "W", "F"); else if (ev !== "BB" || true) opt.push("F"); if (ev === "BB" && s >= 2) opt.splice(opt.indexOf("F"), 1, "B"); }
            let k = opt[Math.floor(Math.random() * opt.length)] || "B";
            if (k === "B" && b >= (ev === "BB" ? 3 : 3)) k = s < 2 ? "S" : "F";
            if (k === "B") b++; else if (k !== "F" || s < 2) s = Math.min(2, s + 1);
            out.push({ k, label: `${{ B: "볼", S: "스트라이크", W: "헛스윙", F: "파울" }[k]} · ${b}볼 ${s}스트라이크` });
        }
        return out;
    }
    function playInfo(g, ev, before, r0) {
        const scored = Object.keys(g.box).filter((id) => g.box[id].r > (r0[id] || 0)).map(Number);
        let txt = (g.last.split(" — ")[1] || g.last); if (ev === "HR") txt = txt.replace(/ · \d+점/, "");
        return { x: g.x || {}, ev, txt, before, after: { bases: g.bases.slice(), outs: g.outs, sc: g.sc.slice(), inn: g.inn, top: g.top }, scored, runs: scored.length, done: g.done, bip: g.bip };
    }
    function openGame(quick) {
        game = E.startMyGame(); if (!game) return;
        watch = quick ? "result" : S().opt.watch; paused = false; band = null; resv = null; pinchOpen = rpOpen = runOpen = dsOpen = false;
        if (watch === "result") { E.simToEnd(game); endGame(true); return; }
        tab = "game"; render(); loop();
    }
    function renderGame() {
        const g = tvBusy && shown ? shown : game, s = S();
        const wb = [["key", "주요 상황만"], ["pa", "타석마다"], ["full", "경기 전체"], ["inn", "이닝마다"], ["result", "결과로"]], wp = Math.round(E.myWP(g) * 100);
        body.innerHTML = `<div class="top"><span class="tn">${esc(E.T(g.a).short)} ${g.sc[0]} : ${g.sc[1]} ${esc(E.T(g.h).short)}</span><span>${g.done ? "경기 종료" : `${g.inn}회${g.top ? "초" : "말"} · ${g.outs}아웃`}</span><span title="두 팀 전력이 같다고 보고 회 · 점수 · 주자로 계산한 우리 팀 승리 확률">승리 확률<span class="wpb"><i style="width:${wp}%"></i></span><b>${wp}%</b></span><span class="grow"></span>
          ${g.done ? `<button class="go" data-a="gend">경기 끝 · 돌아가기 ▶</button>` : `<button data-a="gpause">${paused ? "▶ 계속" : "⏸ 일시정지"}</button><button data-a="hold" class="${hold ? "on" : ""}" title="지금 장면이 끝나면 멈춰서 지시할 시간을 줍니다">✋ 이 타석 뒤 멈춤</button>`}</div>
          <div class="main" style="padding:12px 16px"><div class="gv"><div class="gleft"><div class="stage"><div class="cvw"></div></div>${s.opt.view === "3d" && tvState === "fail" ? `<div class="help">3D 자료 파일(baseball/assets3d.js · view3d.js · racer3d/three3d.js)을 찾지 못해 2D 로 보여 줍니다.</div>` : ""}
          ${!g.done && !landPh() ? cmdBar(g) : ""}</div><div class="gright">${band && !g.done ? `<div class="band"><b>⏸ ${esc(band.text)}</b>${band.kind === "review" ? `<div>${esc(band.hint)}</div>` : band.sug ? (band.kind === "visit" ? `<div>연달아 내보내 제구가 흔들립니다. 추천: <b>마운드 방문</b> (${E.visitsLeft(g)}번 남음)</div>` : band.kind === "pinch" ? `<div>추천: 대타 <b>${esc(E.P(band.sug.id).name)}</b> — 컨택 ${E.P(band.sug.id).con} · 파워 ${E.P(band.sug.id).pow} · 타율 ${E.avg(E.P(band.sug.id))}</div>` : `<div>추천: <b>${esc(E.P(band.sug.id).name)}</b>(으)로 투수 교체 — 구위 ${E.P(band.sug.id).stf} · 제구 ${E.P(band.sug.id).ctl}</div>`) : `<div>${esc(band.hint || "")} 지시판에서 고르거나 그대로 지켜볼 수 있습니다.</div>`}<div class="row" style="margin-top:6px">${band.kind === "review" ? `<button class="rec" data-a="review">📺 비디오 판독 신청 (${E.rvLeft(g)}번)</button>` : band.sug ? `<button class="rec" data-a="bandok">추천안 적용</button>` : ""}<button data-a="bandgo">${band.kind === "review" ? "판정 받아들이기" : "그대로 진행"}</button></div></div>` : ""}${!g.done && landPh() && !pickPanel(g) ? cmdBar(g) : ""}${pickPanel(g) || `<div class="card" style="margin:0"><div class="row">${wb.map(([k, l]) => `<button data-a="gw" data-v="${k}" class="${watch === k ? "on" : ""}">${l}</button>`).join("")}</div>
          <div class="row" style="margin-top:8px">속도 ${[1, 2, 3, 4].map((v) => `<button data-a="speed" data-v="${v}" class="${s.opt.speed === v ? "on" : ""}">${v}</button>`).join("")}</div>
          <div class="row" style="margin-top:8px"><button data-a="view">시점: ${s.opt.view === "3d" ? (tvState === "loading" ? "3D 중계 (불러오는 중…)" : "3D 중계") : "2D"}</button></div>
          </div>${!g.done ? infoCards(g) : ""}
          <div class="log" id="bblog">${g.log.slice(-80).map(esc).join("<br>")}</div>`}</div></div></div>`;
        if (s.opt.view === "3d") ensureTV(); if (!window.BBCast) needCast().then(() => { if (game && tab === "game" && !tvOn()) flat.cast(); });
        { const v = vw(); body.querySelector(".cvw").appendChild(v.dom); if (v === tv && tv.wake && !paused) tv.wake(); v.setPaused(paused); if (!tvBusy) v.sync(game); }
        const lg = body.querySelector("#bblog"); if (lg) lg.scrollTop = lg.scrollHeight;
    }
    const vw = () => (tvOn() ? tv : flat);      // 지금 쓰는 중계 화면 (3D 또는 2D 중계판)
    let scene = 0;                              // 장면 번호: 시점을 바꾸거나 결과로 넘기면 앞 장면의 뒤처리를 무시
    const stopScene = () => { scene++; if (tv) { tv.cancel(); if (tv.hush) tv.hush(); } flat.cancel(); flat.quiet(); tvBusy = false; shown = null; };
    const tvNote = (k, V) => { const v = vw(); if (v.note) v.note(k, V || {}); };
    // 해설 음성 들어보기: 본 프로그램이면 AI 음성(Supertonic), 아니면 브라우저 음성
    function voiceTest(who) {
        const t = who === "C" ? "쳤습니다! 큽니다! 담장을 넘어갑니다! 홈런!" : "실투를 놓치지 않았습니다. 완벽한 스윙이었어요.", V = window.BBVoice, app = window.totalLocal && typeof window.totalLocal.voiceChat === "function" ? window.totalLocal.voiceChat : window.BBVoiceAI && window.BBVoiceAI.ready ? window.BBVoiceAI.say : null, say = (m) => { const el = body.querySelector("#vmsg"); if (el) el.textContent = m; };
        const web = () => { if (!V.ok) return say("이 브라우저에 한국어 음성이 없습니다. 아래 안내를 봐 주세요."); V.stop(); say("읽는 중…"); V.speak(t, who, { big: who === "C", done: (ok) => say(ok ? "" : "음성을 내지 못했습니다.") }); };
        if (app && V.opt.mode !== "web") { say("AI 음성 만드는 중…"); app("say", { text: t, voice: who === "C" ? V.opt.aiC || "F4" : V.opt.aiA || "M1", speed: 1.08 }).then((r) => { if (!r || !r.success || !r.wav) throw 0; const a = new Audio(URL.createObjectURL(new Blob([r.wav], { type: "audio/wav" }))); a.onended = () => say(""); return a.play(); }).catch(web); } else web();
    }
    // 웹용 AI 음성(Supertonic) 받기 칸
    function aiBox() {
        const A = window.BBVoiceAI; if (window.totalLocal || !A) return ""; if (!A.allowed) return `<div class="help">이 브라우저에서는 AI 음성을 쓸 수 없습니다.</div>`;
        const K = A.PACK, busy = A.state === "get" || A.state === "load";
        if (busy) return `<b>🤖 AI 음성 준비 중</b> <span class="wpb" style="width:240px"><i style="width:${Math.round(A.prog * 100)}%"></i></span> ${esc(A.msg)} ${A.state === "get" ? `<button data-a="aistop">멈추기</button>` : ""}<div class="help">준비하는 동안에도 게임을 할 수 있습니다.</div>`;
        if (A.ready) return `<b>🤖 AI 음성 켜짐</b> — ${K[A.pack].name} · ${A.engine}로 계산 · 1초 분량을 만드는 데 ${A.rtf.toFixed(2)}초 <button data-a="aidel">지우기</button>${A.rtf > 0.9 ? `<div class="imp2">이 기기에서는 음성 만드는 속도가 말하는 속도보다 느려 자막만 나오는 문장이 있을 수 있습니다.${A.pack === "full" ? ` <button data-a="aiget" data-v="lite">가벼운 판으로 바꾸기 (약 ${K.lite.mb}MB)</button>` : ""}</div>` : ""}<div class="help">사람 목소리가 아니라 AI(Supertone Supertonic)가 만든 음성입니다.</div>`;
        return `<b>🤖 AI 음성 (Supertonic)</b> <span class="help">본 프로그램과 같은 목소리를 웹에서도 씁니다. 한 번 받으면 이 브라우저에 저장되고, 음성은 이 기기에서 만듭니다.</span><div class="row" style="margin-top:6px"><button class="rec" data-a="aiget" data-v="full">받기 — 좋은 음질 (약 ${K.full.mb}MB)</button><button data-a="aiget" data-v="lite">받기 — 가벼운 판 (약 ${K.lite.mb}MB)</button></div>${A.msg ? `<div class="imp2">${esc(A.msg)}</div>` : ""}<div class="help">용량이 커서 와이파이나 유선 인터넷과 PC에서 쓰기를 권합니다. 사람 목소리가 아니라 AI가 만든 음성입니다.</div>`;
    }
    const aiSel = (who) => { const V = window.BBVoice.opt, k = who === "C" ? "aiC" : "aiA"; return `<select data-voice="${k}" style="font:inherit;background:#0e131b;color:#e8edf5;border:1px solid #3a4556;border-radius:8px;padding:6px 10px">${["F1", "F2", "F3", "F4", "F5", "M1", "M2", "M3", "M4", "M5"].map((v) => `<option value="${v}" ${V[k] === v ? "selected" : ""}>${v[0] === "F" ? "여성" : "남성"} ${v[1]}</option>`).join("")}</select>`; };
    function voiceCard() {
        needCast().then(() => { const el = body.querySelector("#aibox"); if (el && !el.innerHTML) el.innerHTML = aiBox(); });
        const V = window.BBVoice, o = V.opt, app = !!(window.totalLocal && typeof window.totalLocal.voiceChat === "function"), l = V.list(), sel = (who) => `<select data-voice="${who}" style="font:inherit;background:#0e131b;color:#e8edf5;border:1px solid #3a4556;border-radius:8px;padding:6px 10px;max-width:460px"><option value="">자동${V.pick(who) ? ` (${esc(V.pick(who).name)})` : ""}</option>${l.map((v) => `<option value="${esc(v.voiceURI)}" ${o[who] === v.voiceURI ? "selected" : ""}>${esc(v.name)}</option>`).join("")}</select>`;
        return `<div class="card"><h3>해설 음성</h3><div class="dim">경기 화면에서 캐스터와 해설위원이 말로 중계합니다 (3D · 2D 모두). ${app ? "본 프로그램의 AI 음성을 쓰고, 안 되면 브라우저 음성으로 바꿉니다." : "지금은 웹이라 받아 둔 AI 음성이 있으면 그것을, 없으면 브라우저에 있는 한국어 음성을 씁니다."}</div>
          <div class="row" style="margin-top:8px">${[["auto", "자동 (AI 음성 먼저)"], ["web", "브라우저 음성"], ["cap", "자막만"]].map(([k, t]) => `<button data-a="vmode" data-v="${k}" class="${o.mode === k ? "on" : ""}">${t}</button>`).join("")}</div>
          ${l.length ? `<div class="row" style="margin-top:8px">캐스터 ${sel("C")}<button data-a="vtest" data-v="C">🔊 들어보기</button></div><div class="row" style="margin-top:8px">해설위원 ${sel("A")}<button data-a="vtest" data-v="A">🔊 들어보기</button></div><div class="row" style="margin-top:8px">음성 크기 <input type="range" min="0" max="100" value="${Math.round(o.vol * 100)}" data-vvol style="width:220px"></div>${!app && l.length === 1 ? `<div class="help">한국어 음성이 하나뿐이라 해설위원은 같은 음성을 낮게 바꿔 구분합니다. 마이크로소프트 엣지(Edge)에서 열면 남녀 음성이 따로 있을 수 있습니다.</div>` : ""}`
            : `${app ? "" : window.BBVoiceAI && window.BBVoiceAI.ready ? "" : `<div class="imp2" style="margin-top:8px">브라우저에 한국어 음성이 없습니다. 아래 AI 음성을 받지 않으면 자막만 나옵니다.</div><div class="help">윈도우: 설정 → 시간 및 언어 → 음성 → 음성 추가 → 한국어. 추가한 뒤 브라우저를 다시 여세요. 엣지(Edge)나 크롬(Chrome)에는 한국어 음성이 들어 있는 경우가 많습니다.</div>`}`}<div style="border-top:1px solid #2a3443;margin-top:12px;padding-top:10px"><div id="aibox">${aiBox()}</div><div class="row" style="margin-top:8px">AI 목소리: 캐스터 ${aiSel("C")} 해설위원 ${aiSel("A")}${!app && window.BBVoiceAI && window.BBVoiceAI.ready || app ? `<button data-a="vtest" data-v="C">🔊 캐스터</button><button data-a="vtest" data-v="A">🔊 해설위원</button>` : ""}</div></div><div class="help" id="vmsg"></div></div>`;
    }
    root.addEventListener("change", (e) => { const t = e.target; if (t.dataset && t.dataset.voice) { window.BBVoice.set(t.dataset.voice, t.value); } else if (t.dataset && t.dataset.vvol !== undefined) window.BBVoice.set("vol", +t.value / 100); });
    window.BBVoice.onChange(() => { if (tv && tv.voiceUI) tv.voiceUI(); flat.voiceUI(); if (tab === "opt" && S() && !root.contains(document.activeElement && document.activeElement.tagName === "SELECT" ? document.activeElement : null)) render(); });
    // ---- 경기 중 지시 창: 우리가 수비면 투수 · 상대 타자 정보와 수비 작전, 공격이면 타자 · 상대 투수 정보와 공격 작전 ----
    const ipTxt = (outs) => `${Math.floor(outs / 3)}${outs % 3 ? "." + (outs % 3) : ""}`;
    const opsTxt = (p) => E.ops(p).toFixed(3).replace(/^0/, "");
    function pitLimit(p) { return Math.round(p.role === "SP" ? 70 + p.sta * 0.6 : 18 + p.sta * 0.4); }      // 엔진이 지쳤다고 보는 투구 수
    function pitCard(g, p, mine) {
        const pb = g.pbox[p.id] || { pc: 0, outs: 0, h: 0, er: 0, bb: 0, k: 0 }, lim = pitLimit(p), left = lim - pb.pc;
        const tire = left <= 0 ? `<span class="imp2">지침 (힘 떨어지는 시점 약 ${lim}구 지남)</span>` : left <= 15 ? `<span class="imp2">곧 지침 (약 ${left}구 남음)</span>` : `<span class="help">힘 떨어지는 시점 약 ${lim}구</span>`;
        return `<div class="card" style="margin:0"><div><span class="help">${mine ? "우리 투수" : "상대 투수"} · ${{ SP: "선발", RP: "불펜", CL: "마무리" }[p.role] || ""} · ${E.handKo(p)}</span></div>
          <div style="font-size:1.15em"><b>${esc(p.name)}</b> <span class="help">오늘</span> <b>${pb.pc}구</b> · ${ipTxt(pb.outs)}이닝</div>
          <div>피안타 ${pb.h} · 실점 ${pb.er} · 볼넷 ${pb.bb} · 삼진 ${pb.k}</div>
          <div class="help">시즌 평균자책점 ${E.era(p)} · ${E.ip(p)}이닝 · 구위 ${p.stf} · 제구 ${p.ctl} · 체력 ${p.sta}</div><div>${tire}</div>${pb.shk ? `<div class="${pb.shk >= 2 ? "imp2" : "help"}">흔들림 ${"●".repeat(pb.shk)}${"○".repeat(3 - pb.shk)} (제구 −${(pb.shk * 2.5).toFixed(pb.shk % 2 ? 1 : 0)})</div>` : ""}</div>`;
    }
    function batCard(g, b, p, mine) {
        const bs = g.top ? 0 : 1, sd = g.side[bs], bx = g.box[b.id] || { ab: 0, h: 0, hr: 0, bb: 0, rbi: 0 }, mu = E.matchup(b, p);
        const muTxt = mu.adv > 0 ? (mine ? "좌우 상성 유리" : "좌우 상성 불리 (타자가 유리)") : (mine ? "좌우 상성 불리" : "좌우 상성 유리 (투수가 유리)");
        return `<div class="card" style="margin:0"><div><span class="help">${mine ? "우리 타자" : "상대 타자"} · ${(sd.bi % 9) + 1}번 · ${E.handKo(b)}</span></div>
          <div style="font-size:1.15em"><b>${esc(b.name)}</b> <span class="help">오늘</span> <b>${bx.ab}타수 ${bx.h}안타</b>${bx.hr ? ` · ${bx.hr}홈런` : ""}${bx.bb ? ` · 볼넷 ${bx.bb}` : ""}${bx.rbi ? ` · ${bx.rbi}타점` : ""}</div>
          <div>시즌 타율 ${E.avg(b)} · ${b.st.hr}홈런 · ${b.st.rbi}타점 · OPS ${opsTxt(b)}</div>
          <div class="help">컨택 ${b.con} · 파워 ${b.pow} · 선구 ${b.eye} · 주력 ${b.spd}${mine ? "" : ` · 당겨치기 ${Math.round(E.pullOf(b) * 100)}%`}</div><div class="${mu.adv > 0 === mine ? "help" : "imp2"}">${muTxt}</div></div>`;
    }
    // v0.30 지시판: 경기화면 바로 아래의 큰 단추 · 선수 목록은 화면 위에 펼침 · 장면 중에 누르면 예약
    let resv = null;
    const KEYS = { pit: ["rpo", "ibb", "inf", "visit", "dsub"], bat: ["pinch", "runo", "bunt", "steal", "hitrun"] };
    const RESV_KO = { rpo: "투수 교체", ibb: "고의사구", inf: "전진 수비", visit: "마운드 방문", pinch: "대타", runo: "대주자", bunt: "희생번트", steal: "도루", dsub: "대수비", hitrun: "치고 달리기" };
    let dsOpen = false;
    function orderState(g) {
        const mine = ownPitching(g), side = mine ? "pit" : "bat", B = g.bases;
        if (mine) {
            const p = E.P(E.curPitcher(g)), b = E.P(E.curBatter(g)), sd = g.side[g.top ? 1 : 0], tid = g.top ? g.h : g.a;
            const pen = E.lvl1(tid).map(E.P).filter((q) => E.rpAvail(q) && !sd.used.includes(q.id)).sort((a, c) => (c.stf + c.ctl) - (a.stf + a.ctl));
            let cand = []; const shk = (g.pbox[p.id] || {}).shk || 0, vl = E.visitsLeft(g);
            return { side, p, b, pen, ok: { rpo: pen.length > 0, ibb: !g.dtac, inf: !!(B[2] && g.outs < 2 && !g.dtac), visit: shk > 0 && vl > 0, dsub: (cand = E.subCand(g, g.top ? 1 : 0)).length > 0 }, cand, label: { rpo: `투수 교체 (${pen.length})`, ibb: "고의사구", inf: "전진 수비", visit: `마운드 방문 (${vl})`, dsub: "대수비" }, on: { rpo: rpOpen, ibb: g.dtac === "ibb", inf: g.dtac === "inf", dsub: dsOpen } };
        }
        const bench = E.benchFor(g), lead = B[2] ? 2 : B[1] ? 1 : 0, run = B[lead] ? E.P(B[lead]) : null, fast = run ? bench.filter((x) => x.spd > run.spd).sort((x, y) => y.spd - x.spd) : [];
        return { side, p: E.P(E.curPitcher(g)), b: E.P(E.curBatter(g)), bench, lead, run, fast, ok: { pinch: bench.length > 0, runo: fast.length > 0, bunt: !!((B[0] || B[1]) && g.outs < 2 && !g.tac && !(g.pz && g.pz.n)), steal: !!(((B[0] && !B[1]) || (B[1] && !B[2])) && !g.tac), hitrun: !!(B[0] && !B[1] && g.outs < 2 && !g.tac && !(g.pz && g.pz.n)) }, label: { pinch: `대타 (${bench.length})`, runo: `대주자 (${fast.length})`, bunt: "희생번트", steal: B[0] && !B[1] ? "도루" : B[1] && !B[2] ? (B[0] ? "이중 도루" : "3루 도루") : "도루", hitrun: "치고 달리기" }, on: { pinch: pinchOpen, runo: runOpen, bunt: g.tac === "bunt", steal: g.tac === "steal", hitrun: g.tac === "hitrun" } };
    }
    function cmdBar(g) {
        const o = orderState(g), side = o.side, N = side === "pit" ? E.PLAN_P : E.PLAN_B, cur = ((game.plan || {})[side]) || "mid", tip = E.planTip(g), sug = !tvBusy && side === "pit" ? E.pitchSuggest(g) : null;
        const posK = (game.plan || {}).pos || "mid", runK = (game.plan || {}).run || "mid", mdK = S().opt[side === "pit" ? "pmode" : "bmode"] || 0;
        const HELP = { attack: "볼넷 · 투구 수 ↓, 안타 · 장타 ↑", edge: "삼진 ↑ 장타 ↓, 볼넷 · 투구 수 ↑", take: "볼넷 · 상대 투구 수 ↑, 안타 ↓ 삼진 ↑", swing: "안타 ↑ 삼진 ↓, 볼넷 ↓" };
        const ordered = !tvBusy && (g.tac || g.dtac), waiting = !tvBusy && (paused || band || rpOpen || pinchOpen || runOpen || dsOpen);
        const order = KEYS[side].map((k, n) => tvBusy
            ? `<button data-a="resv" data-v="${k}" class="${resv === k ? "on" : ""}" title="지금 장면이 끝나면 멈추고 실행합니다">${o.label[k]}<small>${n + 1}</small></button>`
            : `<button data-a="${k}" data-key="${n + 1}" class="${o.on[k] ? "on" : ""}${sug && k === "rpo" ? " rec" : ""}" ${o.ok[k] ? "" : "disabled style='opacity:.35'"}>${o.label[k]}<small>${n + 1}</small></button>`).join("");
        const note = tvBusy ? (resv ? `⏳ 「${RESV_KO[resv]}」 예약 — 이 장면이 끝나면 멈춥니다` : "장면 중에 누르면 끝난 뒤 바로 처리합니다") : g.dtac ? `${g.dtac === "ibb" ? "고의사구" : "전진 수비"} 지시됨 (이번 타자만)` : g.tac ? `${RESV_KO[g.tac]} 지시됨` : sug ? `추천: ${E.P(sug.id).name}(으)로 교체 — ${sug.why}` : tip ? `★ ${N[tip[0]]}: ${tip[1]}` : cur !== "mid" ? HELP[cur] : "";
        return `<div class="cmd"><div class="row"><span class="side">${side === "pit" ? "🛡 수비" : "⚔ 공격"}</span>${order}${ordered ? `<button data-a="tacx">지시 취소</button>` : ""}${waiting ? `<span style="flex:1"></span><button class="go" data-a="resume">▶ 진행</button>` : ""}</div>
          <div class="row"><span class="side">방침</span>${Object.keys(N).map((k) => `<button data-a="plan" data-v="${side}:${k}" class="${cur === k ? "on" : ""}" title="${HELP[k] || ""}">${tip && tip[0] === k ? "★ " : ""}${N[k]}</button>`).join("")}${side === "pit" ? `<button data-a="pos" class="${posK !== "mid" ? "on" : ""}" title="누를 때마다: 보통 → 당겨치기 시프트(당겨 치는 타자에게만 이득) → 외야 깊게(장타 ↓ 단타 ↑)">🧱 ${posK === "mid" ? "수비 위치: 보통" : E.PLAN_S[posK]}</button>` : `<button data-a="runp" class="${runK !== "mid" ? "on" : ""}" title="홈 승부를 얼마나 걸지. 누를 때마다: 보통 → 적극(득점 ↑ 홈 아웃 ↑) → 안전">🏃 주루: ${E.PLAN_R[runK]}</button>`}<button data-a="${side === "pit" ? "pmode" : "bmode"}" class="${mdK ? "on" : ""}" title="공 하나마다 ${side === "pit" ? "구종" : "노리는 공"}을 직접 고릅니다. 누를 때마다: 맡김 → ${side === "pit" ? "위기" : "기회"}에만 직접 → 모두 직접">🎯 ${side === "pit" ? "구종" : "노림수"}: ${PMODE[mdK]}</button><span class="sep"></span><span class="help note" title="${esc(note)}">${esc(note)}</span></div></div>`;
    }
    function pickPanel(g) {
        if (tvBusy || g.done || !(rpOpen || pinchOpen || runOpen || dsOpen)) return "";
        const o = orderState(g);
        let title = "", list = "";
        if (o.side === "pit" && rpOpen) {
            const sug = E.pitchSuggest(g); title = `투수 교체 — 지금 ${esc(o.p.name)}`;
            list = o.pen.slice(0, 8).map((q) => `<button data-a="rp" data-v="${q.id}">${sug && sug.id === q.id ? "★ " : ""}<b>${esc(q.name)}</b><br><span class="help">${{ RP: "불펜", CL: "마무리" }[q.role] || ""} · ${E.handKo(q)} · 구위 ${q.stf} · 제구 ${q.ctl} · 피로 ${Math.round(q.fat)} · 평균자책점 ${E.era(q)}${E.matchup(o.b, q).adv < 0 ? " · 이 타자에 상성 유리" : ""}</span></button>`).join("");
        } else if (o.side === "pit" && dsOpen) {
            title = "대수비 — 수비가 좋아지는 교체"; list = o.cand.slice(0, 8).map((c) => { const a = E.P(c.old), q = E.P(c.id); return `<button data-a="dsgo" data-v="${c.pos}:${c.id}"><b>${E.POS_KO[c.pos]} ${esc(a.name)} → ${esc(q.name)}</b><br><span class="help">수비 ${Math.round(c.d0)} → ${Math.round(c.d)} · 타격 ${c.bat >= 0 ? "+" : ""}${Math.round(c.bat)}</span></button>`; }).join("");
        } else if (o.side === "bat" && pinchOpen) {
            title = `대타 — 지금 타자 ${esc(o.b.name)}`;
            list = o.bench.slice(0, 8).map((q) => `<button data-a="ph" data-v="${q.id}"><b>${esc(q.name)}</b><br><span class="help">${E.handKo(q)} · 타율 ${E.avg(q)} · ${q.st.hr}홈런 · 컨택 ${q.con} · 파워 ${q.pow}${E.matchup(q, o.p).adv > 0 ? " · 이 투수에 상성 유리" : ""}</span></button>`).join("");
        } else if (o.side === "bat" && runOpen && o.run) {
            title = `대주자 — ${o.lead + 1}루 주자 ${esc(o.run.name)} (주력 ${o.run.spd}) 대신`;
            list = o.fast.slice(0, 8).map((q) => `<button data-a="prun" data-v="${o.lead}:${q.id}"><b>${esc(q.name)}</b><br><span class="help">주력 ${q.spd} · 수비 ${q.def}</span></button>`).join("");
        }
        return title ? `<div class="pick"><div class="row"><b style="font-size:1.2em">${title}</b><span style="flex:1"></span><button data-a="pickx">✕ 닫기</button></div><div class="help">경기는 잠시 멈춰 있습니다. 고르면 바로 적용됩니다.</div><div class="list">${list}</div></div>` : "";
    }
    // v0.35 구종 고르기 (오른쪽 칸, 경기 화면은 그대로)
    const PMODE = ["맡김", "승부처만", "모두 직접"], PKEY = ["Q", "W", "E", "R", "T"];
    const wantPitch = (g) => { const m = S().opt[ownPitching(g) ? "pmode" : "bmode"] || 0; if (!m || g.done || g.dtac === "ibb" || !(watch === "pa" || watch === "key" || watch === "full")) return false; return m === 2 || !!(g.bases[1] || g.bases[2]) || (g.inn >= 7 && Math.abs(g.sc[0] - g.sc[1]) <= 2); };
    const asking = () => !!(game && !tvBusy && game.pz && !game.pz.auto && !game.force && !game.tac && game.dtac !== "ibb");
    const LOOK_D = { "빠른 공": "직구 · 커터 · 싱커", "꺾이는 공": "슬라이더 · 커브", "떨어지는 공": "체인지업 · 포크", "지켜보기": "방망이를 내지 않음 · 볼넷을 노림" };
    function lookPanel(g, live, z) {
        const m = E.lookMenu(g), dis = live ? "" : "disabled style='opacity:.45'", COLS = { B: "#68d391", S: "#f6e05e", W: "#fc8181", F: "#f6ad55", X: "#63b3ed" }, KO = { B: "볼", S: "스트", W: "헛스윙", F: "파울", X: "타격" };
        return `<div class="pt ${live ? "" : "busy"}"><div class="row"><b style="font-size:1.15em">🎯 노리는 공</b><span style="flex:1"></span><b style="color:#f6e05e;font-size:1.2em">${Math.min(3, z.b)}볼 ${Math.min(2, z.s)}스트라이크</b></div>
          <div class="pl">${m.map((x, i) => `<button class="pb ${x.best ? "best" : ""}" data-a="pt" data-v="${x.n}" ${dis}>${x.best ? "★ " : ""}<b>${x.n}</b> <small><span class="kb">${PKEY[i]}</span></small><br><small>${x.i === 9 ? LOOK_D[x.n] : `<span class="${x.pr >= 0.45 ? "up" : x.pr < 0.25 ? "dn" : ""}">올 가능성 ${x.pr >= 0.45 ? "높음" : x.pr >= 0.25 ? "보통" : "낮음"}</span>${x.strong ? ` <span class="up">▲타자가 강함</span>` : x.weak ? ` <span class="dn">▼타자가 약함</span>` : ""}`}</small></button>`).join("")}</div>
          <div class="row"><button data-a="pt" data-v="" ${dis}>타자에게 맡기기 <small>Space</small></button><button data-a="ptauto" ${dis}>이 타석 맡기기</button></div>
          <div class="chips">${z.seq.slice(-8).map((q) => `<i style="border-bottom:3px solid ${COLS[q[2]]}">${q[0]} ${KO[q[2]]}</i>`).join("") || `<span class="help">맞히면 좋은 타구, 빗나가면 헛스윙이 늘어납니다.</span>`}</div></div>`;
    }
    function pitchPanel(g) {
        if (g.done) return ""; const live = asking(), z = g.pz; if (!z || z.auto) return ""; if (!ownPitching(g)) return lookPanel(g, live, z);
        const m = E.pitchMenu(g), ts = E.batTaste(E.P(E.curBatter(g))), COLS = { B: "#68d391", S: "#f6e05e", W: "#fc8181", F: "#f6ad55", X: "#63b3ed" }, KO = { B: "볼", S: "스트", W: "헛스윙", F: "파울", X: "타격" };
        return `<div class="pt ${live ? "" : "busy"}"><div class="row"><b style="font-size:1.15em">🎯 구종 고르기</b><span style="flex:1"></span><b style="color:#f6e05e;font-size:1.2em">${Math.min(3, z.b)}볼 ${Math.min(2, z.s)}스트라이크</b></div>
          <div class="help">타자: <span style="color:#fc8181">${E.PG[ts.strong]}에 강함</span> · <span style="color:#68d391">${E.PG[ts.weak]}에 약함</span></div>
          <div class="pl">${m.map((x, i) => `<button class="pb ${x.best ? "best" : ""}" data-a="pt" data-v="${x.n}" ${live ? "" : "disabled style='opacity:.45'"}>${x.best ? "★ " : ""}<b>${x.n}</b> <small>${x.kmh}km/h${x.grade > 0 ? " · 주무기" : ""}<span class="kb"> · ${PKEY[i]}</span></small><br><small>${x.why.length ? x.why.slice(0, 3).map(([ok, w]) => `<span class="${ok ? "up" : "dn"}">${ok ? "▲" : "▼"}${w}</span>`).join(" ") : x.d}</small></button>`).join("")}</div>
          <div class="row"><button data-a="pt" data-v="" ${live ? "" : "disabled style='opacity:.45'"}>포수 사인대로 <small>Space</small></button><button data-a="ptauto" ${live ? "" : "disabled style='opacity:.45'"}>이 타석 맡기기</button></div>
          <div class="chips">${z.seq.slice(-8).map((q) => `<i style="border-bottom:3px solid ${COLS[q[2]]}">${q[0]} ${KO[q[2]]}</i>`).join("") || `<span class="help">같은 공을 이어 던지면 읽히고, 구속 차가 크면 속습니다.</span>`}</div></div>`;
    }
    const infoCards = (g) => pitchPanel(g) ? pitchPanel(g) + (ownPitching(g) ? batCard(g, E.P(E.curBatter(g)), E.P(E.curPitcher(g)), false) : pitCard(g, E.P(E.curPitcher(g)), false)) : (ownPitching(g) ? pitCard(g, E.P(E.curPitcher(g)), true) + batCard(g, E.P(E.curBatter(g)), E.P(E.curPitcher(g)), false) : batCard(g, E.P(E.curBatter(g)), E.P(E.curPitcher(g)), true) + pitCard(g, E.P(E.curPitcher(g)), false));
    function openResv() {      // 장면이 끝난 뒤 예약한 지시를 처리: 선수 목록은 펼치고, 작전은 바로 적용. 공수가 바뀌었거나 조건이 안 맞으면 알림만
        const k = resv; resv = null; if (!k || !game || game.done) return false;
        const o = orderState(game), can = KEYS[o.side].includes(k) && o.ok[k];
        band = { kind: "hold", sug: null, hint: "", text: can ? `${RESV_KO[k]} — 확인하고 ▶ 진행` : `${RESV_KO[k]}은(는) 지금 상황에서는 할 수 없습니다` };
        hold = false; render();
        if (can) act(k);
        return true;
    }
    function ownPitching(g) { const ps = g.top ? 1 : 0; return (ps === 1 ? g.h : g.a) === S().my; }
    // ---- v0.33 2D 중계판: 위에서 본 야구장 · 공과 주자 움직임 · 투구 위치 · 점수판 ----
    const flat = (() => {
        const W = 1280, H = 720, HX = 640, HY = 626, dom = document.createElement("div"), cv = document.createElement("canvas"), c = cv.getContext && cv.getContext("2d"), FT = '"Malgun Gothic","Apple SD Gothic Neo",sans-serif';
        cv.width = 1920; cv.height = 1080; cv.className = "flat"; dom.className = "flatw"; dom.appendChild(cv);
        const cap = document.createElement("div"), bar = document.createElement("div"); cap.className = "fcap"; bar.className = "fbar"; bar.innerHTML = `<button data-f="snd"></button><button data-f="cmt"></button>`; dom.appendChild(cap); dom.appendChild(bar);
        // 해설과 소리 (voice.js): 3D 와 같은 캐스터 · 해설위원
        let cast = null, spd = 1, pit = null, runW = 0;
        const btns = () => { if (!cast) return void (bar.style.display = "none"); bar.style.display = ""; bar.children[0].textContent = cast.snd.on ? "🔊 소리" : "🔇 소리"; bar.children[1].textContent = (cast.cmt.on ? "🎙 해설" : "🚫 해설") + ({ app: "", ai: " (AI 음성)", web: " (웹 음성)", cap: " (자막)" })[cast.cmt.kind]; };
        const mkCast = () => { if (cast || !window.BBCast) return; cast = window.BBCast.create(E, { cap, speed: () => [1, 1, 1.35, 1.8, 2.5][spd] || 1, env: () => "night", pitch: () => pit }); btns(); };
        bar.addEventListener("click", (e) => { const f = e.target.dataset && e.target.dataset.f; if (!f || !cast) return; e.stopPropagation(); cast.snd.init(); if (f === "snd") cast.snd.set(!cast.snd.on); else cast.cmt.set(!cast.cmt.on); btns(); });
        const newPitch = (sel) => { if (sel) { pit = { name: sel.name, kmh: sel.kmh }; return; } const p = E.P(E.curPitcher(G)), h = p && E.hand(p), L = (h && h.pit) || ["직구"], n = Math.random() < 0.52 ? "직구" : L[1 + Math.floor(Math.random() * (L.length - 1))] || "직구", d = { 직구: 0, 슬라이더: -11, 커브: -23, 체인지업: -13, 포크: -12, 커터: -6, 싱커: -4 }[n] || 0; pit = { name: n, kmh: Math.round(((h && h.velo) || 142) + d + (Math.random() - 0.5) * 4) }; };
        // 말이 끝날 때까지 조금 기다림 (1 · 2배속). 멈춤 중에는 시간을 세지 않음
        const hush = (max) => new Promise((ok) => { if (!cast || !cast.cmt.on || spd > 2 || !cast.cmt.busy) return ok(); const id = ++runW, lim = max * (cast.cmt.voice ? 1 : 0.5) / (spd === 2 ? 1.6 : 1); let t = 0; const w = setInterval(() => { if (id !== runW) return clearInterval(w); if (!pausedF) t += 0.1; if (t >= lim || !cast.cmt.busy) { clearInterval(w); ok(); } }, 100); });
        const react = (info) => { if (!cast) return; const mine = (info.before.top ? G.a : G.h) === G.h, k = info.runs || info.ev === "HR" ? 1 : ["1B", "2B", "3B", "BB", "HBP", "E"].includes(info.ev) ? 0.5 : 0.28; cast.snd.swell(mine || k < 0.4 ? k : k * 0.45, k > 0.9 ? 5 : 2.2); };
        let G = null, A = null, bg = null, bgKey = "", pausedF = false, last = 0, req = 0, res = null, zone = [], cntF = [0, 0], spray = [], sprayG = null, seen = null;
        const rad = (r) => (r <= 130 ? r * 1.9 : 247 + (r - 130) * 1.2), xy = (deg, r) => { const a = deg * Math.PI / 180, q = rad(r); return [HX + Math.sin(a) * q, HY - Math.cos(a) * q]; };
        const fence = (deg) => 400 - 70 * Math.pow(Math.abs(deg) / 45, 1.4);
        const BASE = [xy(0, 0), xy(45, 90), xy(0, 127), xy(-45, 90), xy(0, 0)], SPOT = { P: xy(0, 60.5), C: [HX, HY + 30], "1B": xy(33, 128), "2B": xy(15, 150), SS: xy(-15, 150), "3B": xy(-33, 128), LF: xy(-27, 285), CF: xy(0, 315), RF: xy(27, 285) };
        const lum = (h) => { const n = parseInt(h.slice(1), 16); return ((n >> 16) * 0.3 + ((n >> 8) & 255) * 0.59 + (n & 255) * 0.11); }, lite = (h) => (lum(h) < 95 ? hex(h, 0.34) : h), hex = (h, k) => "#" + [1, 3, 5].map((i) => { const v = parseInt(h.slice(i, i + 2), 16); return Math.round(v + (255 - v) * k).toString(16).padStart(2, "0"); }).join("");
        const mix = (h, k) => { const n = parseInt(h.slice(1), 16), f = (v) => Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k); return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`; };
        const rr = (x, a, b, w, h, r) => { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + h, r); x.arcTo(a + w, b + h, a, b + h, r); x.arcTo(a, b + h, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); };
        function ground(key, home, away) {
            const cv2 = document.createElement("canvas"); cv2.width = 1920; cv2.height = 1080; const x = cv2.getContext("2d"); x.scale(1.5, 1.5); bgKey = key;
            let s = 7; const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
            x.fillStyle = "#141b27"; x.fillRect(0, 0, W, H);
            const shape = (add, ext) => { x.beginPath(); const e = ext || 0; for (let d = -45 - e; d <= 45 + e; d += 1.5) { const [a, b] = xy(d, fence(Math.max(-45, Math.min(45, d))) + add); d === -45 - e ? x.moveTo(a, b) : x.lineTo(a, b); } };
            const bowl = (add) => { shape(add, 0); const L = xy(-45, 330 + add), Q = xy(45, 330 + add), m = 46 + add * 0.8; x.lineTo(Q[0] + m * 0.75, Q[1] + m * 0.55); x.lineTo(HX + 70 + m, HY + 34 + m * 0.4); x.quadraticCurveTo(HX, HY + 92 + m * 0.5, HX - 70 - m, HY + 34 + m * 0.4); x.lineTo(L[0] - m * 0.75, L[1] + m * 0.55); x.closePath(); };
            // 관중석: 바깥에서 안쪽으로 층을 내려가며, 관중 점
            for (let k = 0; k < 17; k++) { bowl(400 - k * 23); x.fillStyle = k % 2 ? "#202a3a" : "#263246"; x.fill(); }
            for (let i = 0; i < 21000; i++) { const a = rnd() * W, b = rnd() * H, t = rnd(); x.fillStyle = t < 0.38 ? home : t < 0.52 ? away : t < 0.8 ? "#d8dee8" : t < 0.92 ? "#8a97aa" : "#e8c06a"; x.globalAlpha = 0.28 + rnd() * 0.4; x.beginPath(); x.arc(a, b, 2.3, 0, 7); x.fill(); } x.globalAlpha = 1; for (let k = 1; k < 17; k += 4) { bowl(400 - k * 23); x.strokeStyle = "#0d142099"; x.lineWidth = 2; x.stroke(); }
            // 담장 · 워닝트랙 · 잔디
            bowl(9); x.fillStyle = "#0f2f22"; x.fill(); bowl(3); x.fillStyle = "#d8b13a"; x.fill(); bowl(0); x.fillStyle = "#a87647"; x.fill();
            x.save(); bowl(-14); x.clip(); x.fillStyle = "#2f7d43"; x.fillRect(0, 0, W, H);
            for (let i = 0; i < 26; i++) if (i % 2) { x.fillStyle = "#37894c"; x.beginPath(); x.arc(HX, HY, 26 * i + 13, 0, 7); x.lineWidth = 26; x.strokeStyle = "#37894c"; x.stroke(); }
            for (let i = 0; i < 9000; i++) { x.fillStyle = rnd() < 0.5 ? "#ffffff" : "#04200d"; x.globalAlpha = 0.05; x.fillRect(rnd() * W, rnd() * H, 2, 2); } x.globalAlpha = 1; x.restore();
            // 내야 흙
            const M = SPOT.P, wedge = () => { x.beginPath(); x.moveTo(HX, HY + 8); const a0 = Math.PI * 1.25 - 0.05, a1 = Math.PI * 1.75 + 0.05; x.arc(HX, HY, 316, a0, a1); x.closePath(); };
            x.save(); wedge(); x.clip(); const dg = x.createRadialGradient(M[0], M[1], 20, M[0], M[1], 200); dg.addColorStop(0, "#b8814f"); dg.addColorStop(1, "#a8713f"); x.fillStyle = dg; x.beginPath(); x.arc(M[0], M[1] - 6, 188, 0, 7); x.fill(); x.restore();
            const q = (f) => BASE.slice(0, 4).map(([a, b]) => { const cx = HX, cy = (BASE[0][1] + BASE[2][1]) / 2; return [cx + (a - cx) * f, cy + (b - cy) * f]; });
            x.save(); x.beginPath(); q(0.86).forEach(([a, b], i) => (i ? x.lineTo(a, b) : x.moveTo(a, b))); x.closePath(); x.fillStyle = "#35884a"; x.fill(); x.clip(); for (let i = 0; i < 12; i += 2) { x.fillStyle = "#3e9455"; x.fillRect(HX - 150 + i * 25, 300, 25, 340); } x.restore();
            for (const [a, b] of BASE.slice(1, 4)) { x.fillStyle = "#ae7845"; x.beginPath(); x.arc(a, b, 24, 0, 7); x.fill(); }
            x.fillStyle = "#ae7845"; x.beginPath(); x.arc(HX, HY, 46, 0, 7); x.fill();
            x.fillStyle = "#b98352"; x.beginPath(); x.arc(M[0], M[1], 23, 0, 7); x.fill(); x.fillStyle = "#c8946299"; x.beginPath(); x.arc(M[0], M[1], 14, 0, 7); x.fill(); x.fillStyle = "#fff"; x.fillRect(M[0] - 7, M[1] - 2, 14, 4);
            x.strokeStyle = "#fffffff0"; x.lineWidth = 2.6; for (const d of [-45, 45]) { const p0 = xy(d, 6), p1 = xy(d, 328); x.beginPath(); x.moveTo(...p0); x.lineTo(...p1); x.stroke(); x.save(); x.strokeStyle = "#ffd23f"; x.lineWidth = 5; const p2 = xy(d, 338); x.beginPath(); x.moveTo(...p1); x.lineTo(...p2); x.stroke(); x.restore(); }
            x.lineWidth = 2; for (const sg of [-1, 1]) x.strokeRect(HX + sg * 21 - 9, HY - 20, 18, 38);
            x.fillStyle = "#fff"; for (const [a, b] of BASE.slice(1, 4)) { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.shadowColor = "#0008"; x.shadowBlur = 5; x.fillRect(-7, -7, 14, 14); x.restore(); }
            x.beginPath(); x.moveTo(HX - 7, HY - 6); x.lineTo(HX + 7, HY - 6); x.lineTo(HX + 7, HY + 1); x.lineTo(HX, HY + 7); x.lineTo(HX - 7, HY + 1); x.closePath(); x.fill();
            const v = x.createRadialGradient(HX, 360, 330, HX, 360, 760); v.addColorStop(0, "#0000"); v.addColorStop(1, "#04070dcc"); x.fillStyle = v; x.fillRect(0, 0, W, H);
            return cv2;
        }
        const txt = (t, x, y, sz, col, al, bold) => { c.font = `${bold === false ? "" : "bold "}${sz}px ${FT}`; c.textAlign = al || "left"; c.textBaseline = "middle"; c.fillStyle = col || "#fff"; c.fillText(t, x, y); };
        const fitT = (t, x, y, sz, col, al, mx) => { c.font = `bold ${sz}px ${FT}`; const w = c.measureText(t).width; txt(t, x, y, w > mx ? Math.max(12, sz * mx / w) : sz, col, al); };
        const box = (x, y, w, h) => { rr(c, x, y, w, h, 10); c.fillStyle = "#0b1019e8"; c.fill(); c.strokeStyle = "#33415a"; c.lineWidth = 1.5; c.stroke(); };
        // 선수 말: 위에서 본 어깨 · 모자. 수비는 구단 색 옷, 공격은 흰 옷에 구단 색 모자
        function man(x, y, col, bat, name, o) {
            o = o || {}; c.save(); c.globalAlpha = o.al === undefined ? 1 : o.al; c.translate(x, y); c.scale(1.22, 1.22); c.fillStyle = "#0006"; c.beginPath(); c.ellipse(3, 6, 14, 9, 0, 0, 7); c.fill();
            if (o.ring) { c.strokeStyle = "#ffe066"; c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.stroke(); }
            c.lineWidth = 2; c.strokeStyle = "#0b1019"; c.fillStyle = bat ? "#f4f6fa" : col; c.beginPath(); c.ellipse(0, 1, 14, 9.5, 0, 0, 7); c.fill(); c.stroke();
            c.fillStyle = bat ? col : mix(col, -0.35); c.beginPath(); c.arc(0, -2, 7.5, 0, 7); c.fill(); c.stroke(); c.beginPath(); c.ellipse(0, o.up ? -9 : 5, 6, 3, 0, 0, 7); c.fill();
            c.restore(); if (!name) return;
            c.save(); c.globalAlpha = o.al === undefined ? 1 : o.al; c.font = `bold ${o.big ? 19 : 17}px ${FT}`; const w = c.measureText(name).width + 14, ty = y + (o.top ? -32 : 29) + (o.my || 0), tx = x + (o.dx || 0); rr(c, tx - w / 2, ty - 12, w, 24, 6); c.fillStyle = bat ? "#f4f6faea" : "#0b1019d8"; c.fill(); c.fillStyle = col; c.fillRect(tx - w / 2 + 3, ty + 8, w - 6, 2.5); txt(name, tx, ty, o.big ? 19 : 17, bat ? "#11161f" : "#fff", "center"); c.restore();
        }
        // v0.36 감독이 정한 수비 위치 (당겨치기 시프트 · 외야 깊게)
        const spotOf = (k) => { const q = SPOT[k], g = G, pp = g && (g.top ? g.h : g.a) === S().my && g.plan && g.plan.pos; if (!pp || pp === "mid" || k === "P" || k === "C" || g.done) return q; if (pp === "deep") return /F$/.test(k) ? [HX + (q[0] - HX) * 1.08, q[1] - 26] : q; const sd = E.matchup(E.P(E.curBatter(g)), E.P(E.curPitcher(g))).side === "L" ? 1 : -1; return [q[0] + sd * (/F$/.test(k) ? 34 : k === (sd > 0 ? "1B" : "3B") ? 8 : 30), q[1]]; };
        const nmOf = (id) => (E.P(id) ? E.P(id).name : "");
        function draw() {
            if (!c || !G) return; const g = G, ft = g.top ? 1 : 0, hT = E.T(g.h), aT = E.T(g.a), key = g.h + "-" + g.a; if (bgKey !== key || !bg) bg = ground(key, hT.color, aT.color);
            c.setTransform(1.5, 0, 0, 1.5, 0, 0); c.drawImage(bg, 0, 0, W, H);
            const fd = g.side[ft], bt = g.side[1 - ft], fcol = lite((ft ? hT : aT).color), bcol = (ft ? aT : hT).color, t = A ? A.t : 0;
            for (const s of spray) { c.globalAlpha = 0.55; c.fillStyle = s[2]; c.beginPath(); c.arc(s[0], s[1], 4, 0, 7); c.fill(); } c.globalAlpha = 1;
            const at = (k) => { let p = spotOf(k); if (A) for (const m of A.mv) if (m.k === k && t > m.t0) { const u = Math.min(1, (t - m.t0) / (m.t1 - m.t0)), e = u * u * (3 - 2 * u); p = [p[0] + (m.to[0] - p[0]) * e, p[1] + (m.to[1] - p[1]) * e]; } return p; };
            for (const x of fd.lu) if (SPOT[x.pos]) { const [a, b] = at(x.pos); man(a, b, fcol, false, nmOf(x.id), x.pos === "C" ? { up: true, dx: 62, my: -31 } : x.pos === "1B" || x.pos === "3B" ? { top: true } : null); }
            { const [a, b] = at("P"); man(a, b, fcol, false, nmOf(fd.p), { big: true }); }
            if (A && A.run) for (const r of A.run) {
                let q = r.b; if (t > r.t0) q = Math.min(r.e, r.b + (t - r.t0) / r.per); const i = Math.min(3, Math.floor(q)), f = q - i, p0 = BASE[i], p1 = BASE[i + 1], cx = (p0[0] + p1[0]) / 2 - HX, bow = Math.sin(f * Math.PI) * 9;
                let al = 1; if (r.out !== undefined && t > r.out) al = Math.max(0, 1 - (t - r.out) / 0.5); if (r.e === 4 && q >= 4) al = Math.max(0, 1 - (t - r.t0 - (4 - r.b) * r.per) / 0.6); if (al > 0) man(p0[0] + (p1[0] - p0[0]) * f + (cx > 0 ? bow : -bow) + (q === 0 ? r.sd : 0), p0[1] + (p1[1] - p0[1]) * f, bcol, true, nmOf(r.id), { al, top: true, ring: q > r.b && q < r.e, up: true });
            } else {
                g.bases.forEach((id, i) => { if (id) man(BASE[i + 1][0], BASE[i + 1][1], bcol, true, nmOf(id), { top: true }); });
                if (!g.done) { const b = E.P(E.curBatter(g)), p = E.P(E.curPitcher(g)), R0 = E.matchup(b, p).side === "R"; man(HX + (R0 ? -21 : 21), HY - 2, bcol, true, b.name, { big: true, dx: R0 ? -54 : 54, up: true, top: true }); }
            }
            if (A) { let s = null; for (const q of A.ball) if (t >= q.t0) s = q; if (s && !(s.hide && t > s.t1)) { const u = Math.min(1, (t - s.t0) / (s.t1 - s.t0)), px = s.a[0] + (s.b[0] - s.a[0]) * u, py = s.a[1] + (s.b[1] - s.a[1]) * u, h = s.h * 4 * u * (1 - u);
                if (s.tr) { c.strokeStyle = "#fff8"; c.lineWidth = 2.5; c.setLineDash([7, 6]); c.beginPath(); for (let k = 0; k <= 16; k++) { const w = u * k / 16, a = s.a[0] + (s.b[0] - s.a[0]) * w, b = s.a[1] + (s.b[1] - s.a[1]) * w - s.h * 4 * w * (1 - w); k ? c.lineTo(a, b) : c.moveTo(a, b); } c.stroke(); c.setLineDash([]); }
                c.fillStyle = "#0007"; c.beginPath(); c.ellipse(px + 2, py + 4, 6, 4, 0, 0, 7); c.fill(); c.fillStyle = "#fff"; c.strokeStyle = "#c53030"; c.lineWidth = 1.5; c.beginPath(); c.arc(px, py - h, 6 + h * 0.03, 0, 7); c.fill(); c.stroke(); }
                if (A.boom && t > A.boom[2]) { const u = (t - A.boom[2]) / 1.2; if (u < 1) for (let k = 0; k < 26; k++) { const an = k * 2.4, d = 14 + 95 * u * (0.5 + (k % 5) / 8); c.globalAlpha = 1 - u; c.fillStyle = ["#ffe066", "#ff8787", "#fff", bcol][k % 4]; c.beginPath(); c.arc(A.boom[0] + Math.cos(an) * d, A.boom[1] + Math.sin(an) * d + 26 * u * u, 4, 0, 7); c.fill(); } c.globalAlpha = 1; } }
            hud(g, bcol, fcol);
        }
        const CH = { "1B": ["안타", "#2f9e57"], "2B": ["2루타", "#2f9e57"], "3B": ["3루타", "#2f9e57"], HR: ["홈런", "#d69e2e"], BB: ["볼넷", "#2b6cb0"], IBB: ["고의사구", "#2b6cb0"], E: ["실책", "#805ad5"], HBP: ["사구", "#2b6cb0"], KD: ["낫아웃", "#9b3535"], K: ["삼진", "#9b3535"], GO: ["땅볼", "#4a5568"], FO: ["뜬공", "#4a5568"] };
        function hud(g, bcol, fcol) {
            // 점수표 (왼쪽 위)
            const n = g.lines[0].length, i0 = Math.max(0, n - 9), px = 14, py = 12; box(px, py, 336, 96);
            for (let i = 0; i < 9; i++) txt(String(i0 + i + 1), px + 112 + i * 18, py + 15, 14, i0 + i + 1 === g.inn ? "#f6e05e" : "#8a99ad", "center");
            txt("R", px + 288, py + 15, 14, "#8a99ad", "center"); txt("H", px + 316, py + 15, 14, "#8a99ad", "center");
            [g.a, g.h].forEach((id, k) => { const y = py + 41 + k * 33, T0 = E.T(id); c.fillStyle = T0.color; c.fillRect(px + 8, y - 12, 5, 24); fitT(T0.nick, px + 19, y, 19, "#fff", "left", 78); for (let i = 0; i < 9; i++) { const v = g.lines[k][i0 + i]; if (v !== undefined) txt(String(v), px + 112 + i * 18, y, 16, v ? "#fff" : "#7c8ca3", "center", !!v); } txt(String(g.sc[k]), px + 288, y, 25, "#f6e05e", "center"); txt(String(g.hits[k]), px + 316, y, 17, "#cbd5e0", "center"); });
            // 상황판 (오른쪽 위): 회 · 주자 · 볼카운트
            const sx = 1046, sy = 12; box(sx, sy, 220, 96); txt(g.done ? "종료" : `${g.inn}회${g.top ? "초" : "말"}`, sx + 14, sy + 22, 21, "#fff");
            const di = [[84, 72], [58, 52], [32, 72]]; di.forEach(([a, b], i) => { c.save(); c.translate(sx + a, sy + b); c.rotate(Math.PI / 4); c.fillStyle = g.bases[i] ? "#f6e05e" : "#3a4556"; c.fillRect(-9, -9, 18, 18); c.restore(); });
            [["B", cntF[0], 3, "#48bb78"], ["S", cntF[1], 2, "#f6e05e"], ["O", g.outs, 2, "#fc8181"]].forEach(([l, v, m, col], k) => { const y = sy + 22 + k * 26; txt(l, sx + 124, y, 18, "#cbd5e0", "center"); for (let i = 0; i < m; i++) { c.fillStyle = i < v ? col : "#3a4556"; c.beginPath(); c.arc(sx + 148 + i * 24, y, 8.5, 0, 7); c.fill(); } });
            // 투구 위치 (왼쪽 아래)
            const zx = 14, zy = 476; box(zx, zy, 220, 232); fitT(`투 ${nmOf(g.side[g.top ? 1 : 0].p)}`, zx + 12, zy + 18, 18, "#fff", "left", 130); { const pb = g.pbox[g.side[g.top ? 1 : 0].p]; txt(`${pb ? pb.pc : 0}구`, zx + 208, zy + 18, 18, "#f6e05e", "right"); }
            const cx = zx + 110, cy = zy + 124, zw = 84, zh = 108; c.fillStyle = "#1a2433"; c.fillRect(cx - zw / 2, cy - zh / 2, zw, zh); c.strokeStyle = "#dfe7f2"; c.lineWidth = 2; c.strokeRect(cx - zw / 2, cy - zh / 2, zw, zh); c.strokeStyle = "#ffffff30"; c.lineWidth = 1; for (let i = 1; i < 3; i++) { c.beginPath(); c.moveTo(cx - zw / 2 + zw * i / 3, cy - zh / 2); c.lineTo(cx - zw / 2 + zw * i / 3, cy + zh / 2); c.moveTo(cx - zw / 2, cy - zh / 2 + zh * i / 3); c.lineTo(cx + zw / 2, cy - zh / 2 + zh * i / 3); c.stroke(); }
            zone.forEach((z, i) => { const l = i === zone.length - 1; c.globalAlpha = l ? 1 : 0.6; c.fillStyle = z.col; c.beginPath(); c.arc(cx + z.x * zw / 2, cy + z.y * zh / 2, l ? 12 : 10, 0, 7); c.fill(); if (l) { c.strokeStyle = "#fff"; c.lineWidth = 2; c.stroke(); } txt(String(i + 1), cx + z.x * zw / 2, cy + z.y * zh / 2 + 1, 13, "#11161f", "center"); c.globalAlpha = 1; });
            const zl = zone[zone.length - 1]; txt(zl ? zl.label : "투구 위치", cx, zy + 216, 16, zl ? "#fff" : "#8a99ad", "center");
            // 타자 (오른쪽 아래)
            if (!g.done) { const b = E.P(E.curBatter(g)), sd = g.side[g.top ? 0 : 1], bx = 1016, by = 578, nx = [1, 2].map((k) => nmOf(sd.lu[(sd.bi + k) % 9].id)); box(bx, by, 250, 130); c.fillStyle = bcol; c.fillRect(bx + 8, by + 10, 5, 28);
                fitT(`${(sd.bi % 9) + 1}번 ${b.name}`, bx + 20, by + 24, 21, "#fff", "left", 140); txt(`타율 ${E.avg(b)}`, bx + 240, by + 24, 17, "#cbd5e0", "right");
                const ps = (g.pas && g.pas[b.id]) || []; if (!ps.length) txt("오늘 첫 타석", bx + 14, by + 62, 17, "#8a99ad", "left", false); else { let q = bx + 12; for (const e of ps.slice(-4)) { const m = CH[e] || [e, "#4a5568"]; c.font = `bold 15px ${FT}`; const w = c.measureText(m[0]).width + 14; if (q + w > bx + 244) break; rr(c, q, by + 49, w, 26, 6); c.fillStyle = m[1]; c.fill(); txt(m[0], q + w / 2, by + 63, 15, "#fff", "center"); q += w + 6; } }
                fitT(`다음 ${nx[0]} · ${nx[1]}`, bx + 14, by + 106, 16, "#8a99ad", "left", 226); }
            // 결과 띠: 가운데 담장 위 (그라운드를 가리지 않음)
            if (res && res.on) { c.font = `bold 27px ${FT}`; const w = Math.min(560, c.measureText(res.t).width + 52); rr(c, HX - w / 2, 6, w, 46, 10); c.fillStyle = res.col; c.fill(); c.strokeStyle = "#ffffff55"; c.lineWidth = 1.5; c.stroke(); fitT(res.t, HX, 30, 27, "#fff", "center", w - 24); }
        }
        const kick = () => { if (!req && dom.isConnected) { last = performance.now(); req = requestAnimationFrame(tick); } };
        function tick(now) {
            req = 0; const dt = Math.min(0.1, (now - last) / 1000); last = now;
            if (A && !pausedF) { A.t += dt * A.sp; for (const e of A.ev) if (!e.f && A.t >= e.t) { e.f = 1; e.fn(); } if (A.t >= A.end) { const d = A.ok; A = A.hold ? A : null; draw(); if (A) A.sp = 0, A.end = 1e9; d(); if (A && A.end < 1e9) kick(); return; } }
            draw(); if (A && !pausedF && A.end < 1e9 && dom.isConnected) req = requestAnimationFrame(tick);
        }
        const rate = (sp) => [1, 1, 1.6, 2.3, 3.2][sp] || 1;
        function go(a, sp) { return new Promise((ok) => { if (!c) return ok(); A = Object.assign({ t: 0, mv: [], ball: [], ev: [], run: null, sp: rate(sp), ok }, a); kick(); if (!req) { const k = A, w = setInterval(() => { if (A !== k) return clearInterval(w); if (dom.isConnected && !pausedF) { clearInterval(w); kick(); } }, 120); } }); }
        const PIT = [SPOT.P[0], SPOT.P[1] + 6], PLT = [HX, HY - 4], rn = (a, b) => a + Math.random() * (b - a);
        function mark(k, label) {
            const inz = k !== "B", col = { B: "#68d391", S: "#f6e05e", W: "#fc8181", F: "#f6ad55", X: "#63b3ed" }[k]; let x, y; if (inz) { x = rn(-0.85, 0.85); y = rn(-0.85, 0.85); } else { const a = rn(0, 6.28); x = Math.cos(a) * rn(1.3, 1.65); y = Math.sin(a) * rn(1.2, 1.4); }
            zone.push({ x, y, col, label }); return [x, y];
        }
        const newPA = (g) => { const k = g.inn + "-" + g.top + "-" + g.side[g.top ? 0 : 1].bi + "-" + g.h + g.a; if (seen !== k) { seen = k; zone = []; cntF = [0, 0]; } };
        const thr = (l, a, b, t, h) => { const d = Math.hypot(a[0] - b[0], a[1] - b[1]), q = 0.22 + d / 620; l.push({ t0: t, t1: t + q, a, b, h: h === undefined ? 14 : h }); return t + q; };
        return {
            dom, ready: true, setPaused(v) { pausedF = v; if (cast && dom.isConnected) cast.snd.sleep(v); if (!v && A && A.end < 1e9) kick(); }, cancel() { runW++; if (cast) cast.cmt.stop(); A = null; if (res) res.on = 0; cancelAnimationFrame(req); req = 0; }, stop() { this.cancel(); clearTimeout(this.rt); if (cast) cast.snd.close(); },
            cast() { mkCast(); if (G && dom.isConnected && !A && !G.done && cast) cast.cmt.intro(G); }, quiet() { if (cast) { cast.cmt.stop(); cast.snd.sleep(true); } }, note(k, V) { if (cast) { cast.snd.init(); cast.cmt.event(k, V); } }, voiceUI() { if (cast) cast.cmt.retry(); btns(); },
            sync(g) { G = g; const k = g.h + "-" + g.a + "-" + (g.entry ? S().dn : ""); if (sprayG !== k) { sprayG = k; spray = []; seen = null; res = null; } A = null; newPA(g); draw(); mkCast(); if (cast && dom.isConnected && !g.done) { spd = S().opt.speed; cast.cmt.intro(g); } },
            result(t, ms, col) { res = { on: 1, t, col: col || "#1e3a5fee" }; draw(); clearTimeout(this.rt); this.rt = setTimeout(() => { if (res) res.on = 0; if (!A || A.end > 1e8) draw(); }, ms || 1600); },
            pitchOnly(k, label, sp, last, sel) {
                G = shown || G; if (!c || !G) return Promise.resolve(); spd = sp; newPitch(sel); if (cast) cast.snd.init(); const side = Math.random() < 0.5 ? (Math.random() < 0.5 ? "몸쪽" : "바깥쪽") : ""; newPA(G); if (res) res.on = 0; const foul = k === "F", ball = [{ t0: 0.35, t1: 0.75, a: PIT, b: PLT, h: 3, hide: !foul }]; if (foul) { const s = Math.random() < 0.5 ? -1 : 1; ball.push({ t0: 0.76, t1: 1.3, a: PLT, b: [HX + s * rn(150, 260), HY - rn(-10, 90)], h: 40, tr: 1 }); }
                return go({ ball, end: foul ? 1.4 : 1.1, ev: [{ t: 0.75, fn: () => { mark(k, label); const m = /(\d)볼 (\d)스트라이크/.exec(label); if (m) { cntF = [+m[1], +m[2]]; if (cast) { if (foul) cast.snd.bat(false); else cast.snd.glove(); cast.cmt.pitch(k, +m[1], +m[2], side, last); } } } }] }, sp).then(() => hush(last ? 0.8 : 2.2));
            },
            play(info, sp) {
                G = shown || G; if (!c || !G) return Promise.resolve(); spd = sp; newPitch(info.pitch); if (cast) { cast.snd.init(); cast.cmt.warm(); cast.cmt.ready(info, G, info.ev === "SB" || info.ev === "PO" ? null : pit); } newPA(G); if (res) res.on = 0;
                const X = info.x || {}, me = this, ev = info.ev === "HBP" ? "BB" : info.ev === "KD" ? "GO" : info.ev, kd = info.ev === "KD", bf = info.before, af = info.after, bat = info.batId, b = E.P(bat), pt = E.P(E.curPitcher(G)), sd = b && pt && E.matchup(b, pt).side === "L" ? 21 : -21, ended = af.top !== bf.top || af.inn !== bf.inn || info.done, q = info.bip;
                const ball = [], mv = [], evs = [], run = [], T0 = 0.8, hit = ["1B", "2B", "3B", "HR"].includes(ev), pull = sd < 0 ? -1 : 1; let tR = T0 + 0.2, tb = 1e9, land = null, boom = null;
                const field = (k, p, t0, t1) => mv.push({ k, to: p, t0, t1 }), pitch = !["SB", "PO"].includes(ev); if (pitch) ball.push({ t0: 0.4, t1: T0, a: PIT, b: PLT, h: 3, hide: true });
                const near = (p, ks) => ks.slice().sort((x, y) => Math.hypot(SPOT[x][0] - p[0], SPOT[x][1] - p[1]) - Math.hypot(SPOT[y][0] - p[0], SPOT[y][1] - p[1]))[0], OF = ["LF", "CF", "RF"], IF4 = ["1B", "2B", "SS", "3B"], per = 1.35;
                const dp = /병살/.test(info.txt);
                if (ev === "GO" || ev === "E" || ev === "BUNT" || X.infh) {
                    const d = ev === "BUNT" ? rn(-24, 24) : clampN(rn(-40, 40) + pull * 9, -42, 42), r = kd ? 14 : ev === "BUNT" ? rn(22, 34) : Math.abs(d) > 30 ? rn(96, 112) : rn(125, 150); land = xy(d, r); const k = kd ? "C" : X.fine ? X.fine.pos : ev === "BUNT" ? (Math.abs(d) < 12 ? "P" : d > 0 ? "1B" : "3B") : near(land, IF4), t1 = T0 + (ev === "BUNT" ? 0.7 : 0.55 + (150 - (q ? q.v : 130)) * 0.004); if (X.fine) land = [spotOf(k)[0] + 26 * (Math.random() < 0.5 ? -1 : 1), spotOf(k)[1] + 14]; ball.push({ t0: T0, t1, a: PLT, b: land, h: 0, tr: 1 }); field(k, land, T0 + 0.1, t1);
                    const cov = k === "1B" ? "P" : "1B"; field(cov, BASE[1], T0 + 0.1, t1 + 0.35); let t = t1 + 0.2;
                    if (ev === "E") tR = t; else { if (dp) { const m = k === "SS" || k === "3B" ? "2B" : "SS"; field(m, BASE[2], T0 + 0.1, t); t = thr(ball, land, BASE[2], t) + 0.12; run.dp = t - 0.1; t = thr(ball, BASE[2], BASE[1], t); } else if (/선행 주자/.test(info.txt)) { const bn = bf.bases[1] ? 3 : 2, m = bn === 2 ? "SS" : k === "3B" ? "SS" : "3B"; field(m, BASE[bn], T0 + 0.1, t); t = thr(ball, land, BASE[bn], t); run.dp = t; } else t = thr(ball, land, BASE[1], t + (X.infh || kd && X.safe ? 0.35 : 0)); tR = t + 0.05; tb = tR; }
                } else if (ev === "FO") {
                    const pop = q && q.a >= 55, d = clampN(rn(-40, 40), -40, 40), r = pop ? rn(100, 160) : Math.min(fence(d) - 18, rn(235, 330) + (q ? (q.v - 138) * 0.8 : 0)); land = xy(d, r); if (X.fine) { const q = spotOf(X.fine.pos); land = X.fine.k === "wall" ? xy(X.fine.pos === "CF" ? 0 : X.fine.pos === "LF" ? -27 : 27, fence(X.fine.pos === "CF" ? 0 : 27) - 6) : [q[0] + 44, q[1] + 46]; } const k = X.fine ? X.fine.pos : near(land, pop ? IF4 : OF), h = pop ? 150 : 95, t1 = T0 + (pop ? 1.5 : 1.35); ball.push({ t0: T0, t1, a: PLT, b: land, h, tr: 1 }); field(k, land, T0 + 0.15, t1 - 0.05); tR = t1 + 0.05; tb = tR; if (X.tag) { const to = X.tag.to % 4; if (to === 1) field(k === "1B" ? "P" : "1B", BASE[1], T0 + 0.2, t1); run.dp = thr(ball, land, to ? BASE[1] : PLT, t1 + 0.35, 20) + 0.12; tR = run.dp; }
                } else if (hit) {
                    let d = clampN(rn(-40, 40) + pull * 8, -42, 42); if (ev === "3B") d = rn(24, 40) * (Math.random() < 0.8 ? 1 : -1); if (ev === "2B") d = [rn(-42, -36), rn(-17, -11), rn(11, 17), rn(36, 42)][Math.floor(Math.random() * 4)];
                    const r = ev === "HR" ? fence(d) + rn(16, 42) : ev === "1B" ? rn(195, 245) : ev === "2B" ? rn(305, 335) * (fence(d) / 400) : fence(d) - 14, a = q ? q.a : 15; land = xy(d, r); const t1 = T0 + (ev === "HR" ? 1.7 : ev === "1B" ? 0.8 : 1.15);
                    ball.push({ t0: T0, t1, a: PLT, b: land, h: ev === "HR" ? 130 : Math.max(5, Math.min(70, a * 2.6)), tr: 1 });
                    const k = near(land, OF); if (ev === "HR") { field(k, xy(d, fence(d) - 10), T0 + 0.2, t1); boom = [land[0], land[1], t1]; tR = t1; } else { field(k, land, T0 + 0.15, t1 + 0.35); const to = ev === "1B" ? 2 : 3; const home = X.tag && X.tag.to === 4 || (info.scored || []).some((id) => bf.bases.indexOf(id) >= 0 && bf.bases.indexOf(id) < 2);
                        if (home) { const cw = d < 0 ? "SS" : "2B", q = [(land[0] + PLT[0]) / 2, (land[1] + PLT[1]) / 2]; field(cw, q, T0 + 0.3, t1 + 0.7); const t2 = thr(ball, land, q, t1 + 0.55, 16), t3 = thr(ball, q, PLT, t2 + 0.15, 14); if (X.tag) { run.dp = t3 + 0.12; tR = run.dp; } else tR = t1 + 0.1; }      // 중계 플레이로 홈 송구
                        else { field(to === 2 ? (d < 0 ? "2B" : "SS") : "3B", BASE[to], T0 + 0.4, t1 + 0.6); thr(ball, land, BASE[to], t1 + 0.5, 22); tR = t1 + 0.1; } }
                } else if (ev === "SB") { ball.push({ t0: 0.3, t1: 0.7, a: PIT, b: PLT, h: 3 }); const tb2 = X.steal ? 3 : 2; field(X.steal ? "3B" : "SS", BASE[tb2], 0.4, 1.2); tR = thr(ball, PLT, BASE[tb2], 0.85, 20) + 0.1; run.dp = tR; } else if (ev === "PO") { field("1B", BASE[1], 0.1, 0.5); tR = thr(ball, PIT, BASE[1], 0.5, 4) + 0.1; run.dp = tR; } else if (ev === "WP") { ball[0].hide = false; ball.push({ t0: T0, t1: T0 + 0.6, a: PLT, b: [HX + rn(-60, 60), HY + 74], h: 4 }); tR = T0 + 0.4; } else if (ev === "K" && X.hnr && bf.bases[0]) { ball[0].hide = false; field("2B", BASE[2], 0.5, 1.4); tR = thr(ball, PLT, BASE[2], T0 + 0.15, 20) + 0.1; run.dp = tR; }
                // 주자: 앞 상태와 뒤 상태를 비교해 간 만큼 베이스를 돎
                const sc = info.scored || [], end = (id) => (sc.includes(id) ? 4 : ended ? 0 : af.bases.indexOf(id) + 1), st = ev === "SB" ? 0.35 : ev === "FO" ? tR + 0.1 : T0 + 0.1, trot = ev === "HR" || ev === "BB" ? 1.0 : per; let far = 0;
                bf.bases.forEach((id, i) => { if (!id) return; const e = end(id), o = { id, b: i + 1, e: e || i + 1, t0: st, per: trot, sd: 0 }; if (!e) { const forced = !kd && !X.infh && (ev === "GO" || ev === "BUNT" || ev === "SB" || ev === "PO"); if (X.hnr) o.t0 = 0.5; if (forced && (X.tag ? X.tag.id === id : dp ? i === 0 : !ended || ev === "SB") || X.tag && X.tag.id === id) { o.e = X.tag ? (X.tag.to === 1 ? 1.35 : X.tag.to - 0.06) : i + 1 + (ev === "PO" ? 0.12 : 0.9); o.per = Math.max(0.5, ((run.dp || tR) - st) / (o.e - o.b)); o.out = run.dp || tR; } else if (ev === "GO") o.e = i + 1.7; } if (!o.out && o.e > o.b) far = Math.max(far, st + (o.e - o.b) * trot); run.push(o); });
                if (pitch && ev !== "WP") { const e = end(bat), o = { id: bat, b: 0, e, t0: ev === "BB" ? T0 + 0.5 : T0 + 0.1, per: trot, sd }; if (!e && !hit && ev !== "E" && ev !== "BB" && !(kd && X.safe)) { o.e = ev === "K" ? 0 : ev === "FO" ? 0.7 : 0.95; o.per = ev === "K" ? 1 : Math.max(0.6, (tb - T0) / o.e); o.out = tR; } else if (!e) o.e = ev === "2B" ? 2 : ev === "3B" ? 3 : ev === "HR" ? 4 : 1; if (!o.out) far = Math.max(far, o.t0 + o.e * trot); run.push(o); } else if (ev === "WP" || ev === "SB" || ev === "PO") run.push({ id: E.curBatter(G), b: 0, e: 0, t0: 9e9, per: 1, sd });
                if (ev === "HR") far = Math.min(far, tR + 2.4);
                if (pitch) evs.push({ t: T0 - 0.02, fn: () => { mark(ev === "BB" || ev === "WP" ? "B" : ev === "K" || kd ? "W" : "X", info.ev === "HBP" ? "몸에 맞는 볼" : ev === "BB" ? "볼넷" : ev === "K" || kd ? "삼진" : ev === "WP" ? "폭투" : q ? `타구 ${q.v}km/h · ${q.a}°` : "타격"); if (ev === "K" || kd) cntF = [cntF[0], 2]; if (cast) { if (q) cast.snd.bat(ev === "HR"); else if (ev === "BUNT") cast.snd.bunt(); else cast.snd.glove(); } } });
                const good = hit && !X.tag || kd && X.safe || ev === "BB" || ev === "E" || ev === "SB" && /성공/.test(info.txt); evs.push({ t: tR, fn: () => { if (cast) cast.cmt.fire(); react(info); me.result(info.txt, 2600 / rate(sp), ev === "HR" ? "#b7791ff2" : good ? "#276749f2" : "#1e3a5ff2"); if (land && !kd) { spray.push([land[0], land[1], hit ? "#f6e05e" : "#cbd5e0"]); if (spray.length > 40) spray.shift(); } } });
                return hush(watch === "full" ? 0.5 : 3).then(() => { return go({ ball, mv, ev: evs, run, boom, hold: true, end: Math.max(tR + 1.1, far + 0.35) }, sp); }).then(() => hush(7));
            },
        };
    })();
    function clampN(v, a, b) { return Math.max(a, Math.min(b, v)); }
    // v0.35 고른 구종으로 공 하나를 던짐. 타석이 끝나는 공이면 loop 가 결과 장면을 이어서 보여 줌
    let lastPt = null;
    function throwPitch(name) {
        const g = game; if (!g || g.done || tvBusy || !g.pz || g.force) return; const V = vw(), tk = ++scene, sp = S().opt.speed;
        { const lg0 = g.log, hl0 = g.hl; g.hl = undefined; g.log = lg0.slice(-80); shown = JSON.parse(JSON.stringify(g)); g.log = lg0; g.hl = hl0; }
        const r = ownPitching(g) ? E.pitchThrow(g, name || null) : E.pitchThrow(g, null, name || null);
        if (r.done) { lastPt = r; shown = null; return loop(); }
        tvBusy = true; render();
        V.pitchOnly(r.k, r.label, sp, false, r.pit).then(() => { if (tk !== scene) return; tvBusy = false; shown = null; if (!game) return; if (openResv()) return; render(); loop(); });
    }
    // v0.36 우리에게 불리한 접전 판정이면 판독을 물음 (「주요 상황 자동 정지」가 켜져 있을 때)
    function askReview() { const v = game && game.rv; if (!v || game.done) return false; band = { kind: "review", text: `아슬아슬한 판정 — ${E.TIGHT_KO[v.t.kind]} ${(v.t.kind === "first" || v.t.kind === "home" || v.t.kind === "steal") && v.t.call ? "세이프" : "아웃"}`, hint: "번복되면 횟수가 줄지 않습니다. 원심이 유지되면 1번 줄어듭니다.", sug: null }; render(); return true; }
    function loop() {
        clearTimeout(timer);
        if (!game || game.done || paused || band || tvBusy || rpOpen || pinchOpen || runOpen || dsOpen || asking()) return;
        if (S().opt.view === "3d" && watch !== "result" && (tvState === "loading" || (tv && !tv.ready))) { timer = setTimeout(loop, 150); return; }      // v0.29: 3D 화면을 불러오는 동안 기다림 (전에는 첫 타자들이 그냥 지나갔음)
        const sp = S().opt.speed;
        const delay = game.pz ? 20 : watch === "pa" || watch === "full" ? 1100 / sp : watch === "inn" ? 30 : 25;
        timer = setTimeout(() => {
            if (!game || paused || band || rpOpen || pinchOpen || runOpen || dsOpen || asking()) return;
            const g = game; g.live = !!S().opt.autoPause && (watch === "pa" || watch === "key" || watch === "full"); const halfBefore = g.inn * 2 + (g.top ? 0 : 1);
            if (hold && !g.pz) { hold = false; band = { kind: "hold", text: `${g.inn}회${g.top ? "초" : "말"} ${g.outs}사 ${E.baseText(g)} — 지시할 시간`, sug: null, hint: "" }; render(); return; }
            // 주요 상황 자동 정지
            if (S().opt.autoPause && watch !== "result" && !g.pz) { const k = E.keySituation(g); if (k && !g._seen?.[k.text]) { (g._seen = g._seen || {})[k.text] = 1; band = k; render(); return; } }
            if (watch === "pa" || watch === "key" || watch === "full") {       // 타석을 장면으로 재생 (3D · 2D 같은 흐름)
                const V = vw(), tk = ++scene;
                const before = { bases: g.bases.slice(), outs: g.outs, sc: g.sc.slice(), inn: g.inn, top: g.top }, r0 = {}; for (const id in g.box) r0[id] = g.box[id].r;
                const close = g.inn >= 7 && Math.abs(g.sc[0] - g.sc[1]) <= 2;
                { const lg0 = g.log, hl0 = g.hl; g.hl = undefined; g.log = lg0.slice(-80); shown = JSON.parse(JSON.stringify(g)); g.log = lg0; g.hl = hl0; }
                const ap = !ownPitching(g) || !S().opt.autoPause; let ev = null, last = null;
                if (g.pz && g.pz.auto && !g.force && !g.tac) return throwPitch(null);      // 이 타석은 포수에게 맡김: 남은 공을 이어서 보여 줌
                if (!g.pz && wantPitch(g) && !g.tac) { ev = E.stepMisc(g, ap); if (!ev) { shown = null; E.pitchStart(g); render(); return; } }      // 구종을 고를 차례
                else if (g.pz && !g.force && g.tac === "steal") ev = E.stepMisc(g, ap);      // 타석 도중의 도루: 볼카운트는 그대로 이어짐
                else { last = lastPt; lastPt = null; ev = E.stepPA(g, ap); }
                if (!ev) { render(); return loop(); }
                const info = playInfo(g, ev, before, r0); info.batId = E.curBatter(shown); if (last) { info.pitch = last.pit; info.kSwing = last.wh; }
                if (last || watch === "full" || watch === "pa" || ev === "HR" || info.runs > 0 || close) {
                    tvBusy = true; render();      // 결과는 장면이 끝난 뒤에 기록창 · 점수줄에 나옴
                    const pre = !last && watch === "full" && V.pitchOnly ? pitchSeq(ev, g.lastPcs || 1) : [];
                    if (shown.p0 === undefined) shown.p0 = E.curPitcher(shown);
                    pre.reduce((pr, x) => pr.then(() => (game && tvBusy && tk === scene ? V.pitchOnly(x.k, x.label, sp, x === pre[pre.length - 1]) : null)), Promise.resolve()).then(() => (game && tvBusy && tk === scene ? V.play(info, sp) : null)).then(() => { if (tk !== scene) return; tvBusy = false; shown = null; if (!game) return; if (askReview() || openResv()) return; render(); if (!game.done) loop(); });
                    return;
                }
                V.sync(g); V.result(info.txt, 700); render(); if (askReview()) return; if (!g.done) { timer = setTimeout(loop, 420 / sp); } return;
            }
            E.stepPA(g, !ownPitching(g) || !S().opt.autoPause);
            const halfAfter = g.inn * 2 + (g.top ? 0 : 1);
            if (watch === "inn" && halfAfter !== halfBefore && !g.done) { render(); timer = setTimeout(loop, 1400 / sp); return; }
            render();
            if (g.done) return;
            loop();
        }, delay);
    }
    function endGame(quick) {
        clearTimeout(timer);
        stopScene();
        const g = game, rp = E.finishMyGame(g);
        report = !quick && S().opt.after !== false ? rp : null;
        const me = S().my, ms = g.h === me ? g.sc[1] : g.sc[0], os = g.h === me ? g.sc[0] : g.sc[1];
        api.status && api.status(`${ms > os ? "승리" : ms < os ? "패배" : "무승부"} ${ms}-${os}`);
        try { api.sfx && api.sfx(ms > os ? "coin" : "hit"); } catch (e) { }
        if (S().titles > (api.best ? api.best() : 0) && api.setBest) api.setBest(S().titles);
        game = null; tab = report ? "after" : "home"; E.endDay(); E.save(); render();
    }

    // ---- 입력 ----
    const RV_WAIT = ["bunt", "hitrun", "steal", "ibb", "inf", "tacx", "pinch", "rpo", "runo", "dsub", "dsgo", "ph", "rp", "prun", "gpitch", "visit", "pt", "ptauto"];
    function act(a, v) {
        const s = S();
        if (tab === "hl" && a !== "hlskip" && a !== "hlend") { hlRun++; hlSeq++; hlNext = null; if (tv) tv.cancel(); tab = "after"; }      // 하이라이트 도중 다른 단추를 누르면 닫음
        if (tab === "after" && (a === "adv" || a === "play")) { report = null; tab = "home"; }   // 경기 뒤 화면에서 바로 다음으로 넘길 때
        if (tab === "game" && game && band && band.kind === "review" && RV_WAIT.includes(a)) { api.status && api.status("비디오 판독을 신청할지 먼저 정해 주세요"); return; }      // v0.37 번복되면 그 앞 상태로 돌아가므로
        switch (a) {
            case "pick": picked = +v; return startScreen();
            case "new": { const nm = (body.querySelector("#bbmgr") || {}).value || "감독"; E.newGame(picked, nm.trim().slice(0, 10) || "감독"); E.save(); tab = "home"; return render(); }
            case "cont": if (E.load()) { tab = "home"; render(); } return;
            case "wipe": E.wipe(); return startScreen();
            case "menu": menuOpen = !menuOpen; return render();
            case "tab": menuOpen = false; plId = null; labMsg = ""; tab = v; luSel = benchSel = null; mkMsg = ""; trMsg = ""; return render();
            case "adv": plId = null; return advance();
            case "pl": plId = +v; return render();
            case "plx": case "plv": plId = null; return render();
            case "pls": return;
            case "plab": labPick = +v; labMsg = ""; plId = null; tab = "coach"; return render();
            case "pltr": trTeam = E.P(+v).team; trGet = [+v]; trGive = []; trMsg = ""; plId = null; tab = "trade"; return render();
            case "ldt": ldTab = v; return render();
            case "advk": advP = v === "1"; return render();
            case "advm": advMine = !advMine; return render();
            case "advs": advSort[advP ? "P" : "B"] = v; return render();
            case "drp": drPos = v; return render();
            case "drs": drSort = v; return render();
            case "drv": E.drFav(+v); return keepScroll();
            case "drf": E.drFocus(+v); E.save(); return keepScroll();
            case "drt": E.drTake(+v); E.drToMe(); E.save(); return render();
            case "drme": E.drToMe(); E.save(); return render();
            case "dra": E.drAuto(); E.save(); return render();
            case "labp": labPick = +v; labMsg = ""; return render();
            case "labgo": { const [id, k] = v.split(":"); labMsg = E.labStart(+id, k) || `${E.P(+id).name} 선수가 ${E.LAB[k][0]} 훈련을 시작했습니다`; labPick = null; E.save(); return render(); }
            case "labx": E.labStop(+v); labMsg = "훈련을 그만두었습니다 (비용은 돌려받지 못합니다)"; E.save(); return render();
            case "shop": shop = { id: trGive[0], list: E.shopAround(trGive[0]) }; return render();
            case "shopx": shop = null; return render();
            case "shopgo": { const [t, id] = v.split(":").map(Number); trTeam = t; trGet = [id]; trGive = [shop.id]; trMsg = ""; return render(); }
            case "diff": s.opt.diff = +v; E.save(); return render();
            case "play": return openGame(false);
            case "quick": return openGame(true);
            case "openmail": selMail = +v; tab = "inbox"; return render();
            case "mf": mailFilter = v; selMail = null; return render();
            case "act": { const [m, i] = v.split(":").map(Number); E.resolve(m, i); if (s.droom && !s.droom.done) tab = "draft"; E.save(); return render(); }
            case "recall": E.resolveAllRec(); E.save(); return render();
            case "autolu": luSel = benchSel = null; E.autoLineup(s.my); s.lineupOk = false; return render();
            case "applyrep": luSel = benchSel = null; E.applyReplace(s.my); return render();
            case "confirm": if (!E.lineupProblems(s.my).length) { s.lineupOk = true; E.save(); tab = "home"; } return render();
            case "setsp": E.T(s.my).sp = +v; s.lineupOk = false; return render();
            case "lusel": {
                const i = +v, lu = E.T(s.my).lineup;
                // 고른 뒤 방출 · 말소되었거나 이미 타순에 든 선수는 선택을 버림 (같은 선수가 두 번 들어가지 않게)
                if (benchSel && (lu.some((x) => x.id === benchSel) || !E.T(s.my).roster.includes(benchSel) || E.P(benchSel).lvl !== 1)) benchSel = null;
                if (luSel !== null && !lu[luSel]) luSel = null;
                if (benchSel) { lu[i].id = benchSel; benchSel = null; luSel = null; s.lineupOk = false; }
                else if (luSel === null) luSel = i;
                else { const a1 = lu[luSel], b1 = lu[i]; [lu[luSel], lu[i]] = [b1, a1]; luSel = null; s.lineupOk = false; }
                return render();
            }
            case "bsel": benchSel = +v; return render();
            case "rl": rosterLvl = +v; return render();
            case "down": E.demote(+v); s.lineupOk = false; E.autoLineup(s.my); return render();
            case "up": if (!E.promote(+v)) api.status && api.status("등록할 수 없습니다 (1군 28명 초과 또는 10일 미경과)"); s.lineupOk = false; return render();
            case "box": { render(); const el = body.querySelector("#bbbox"); if (el) el.innerHTML = boxView(+v); return; }
            case "watch": s.opt.watch = v; return render();
            case "speed": s.opt.speed = +v; return render();      // 해설 음성 속도도 함께 빨라짐
            case "ap": s.opt.autoPause = !s.opt.autoPause; return render();
            case "dg": s.opt.delegate = !s.opt.delegate; return render();
            case "save": E.save(); api.status && api.status("저장했습니다"); return;
            case "quit": E.save(); E.S = null; return startScreen();
            // 경기 화면
            case "gpause": paused = !paused; if (tv) tv.setPaused(paused); flat.setPaused(paused); render(); return loop();
            case "gw": watch = v; pinchOpen = rpOpen = runOpen = dsOpen = false; resv = null; if (v === "result") { stopScene(); E.simToEnd(game); render(); return; } band = null; render(); return loop();
            case "bandok": if (band && band.sug) { if (band.kind === "visit") { E.moundVisit(game); tvNote("visit"); } else if (band.kind === "pinch") E.pinchHit(game, band.sug.id); else E.changePitcher(game, band.sug.id); } band = null; render(); return loop();
            case "bandgo": game.rv = null; E.declineBand(game, band); band = null; pinchOpen = rpOpen = runOpen = dsOpen = false; render(); return loop();
            case "gpitch": { const sg = E.pitchSuggest(game) || pickAnyRP(); if (sg) E.changePitcher(game, sg.id); return render(); }
            case "gend": return endGame();
            case "afterok": report = null; tab = "home"; return render();
            case "hl": tab = "hl"; return render();
            case "hlskip": if (hlNext) hlNext(); return;
            case "hlend": hlRun++; hlSeq++; hlNext = null; if (tv) tv.cancel(); tab = "after"; return render();
            case "after": s.opt.after = v === "1"; E.save(); return render();
            case "swear": s.opt.swear = v === "1"; E.save(); return render();
            case "trteam": trTeam = +v; trGet = []; trMsg = ""; return render();
            case "trg": { const id = +v; trGive = trGive.includes(id) ? trGive.filter((x) => x !== id) : trGive.concat(id).slice(-3); trMsg = ""; return render(); }
            case "trr": { const id = +v; trGet = trGet.includes(id) ? trGet.filter((x) => x !== id) : trGet.concat(id).slice(-3); trMsg = ""; return render(); }
            case "trsug": { const sg = E.tradeSuggest(trGet); trGive = sg || []; trMsg = sg ? "" : "맞출 수 있는 조합이 없습니다"; return render(); }
            case "trdo": { const r = E.doTrade(trGive, trGet); trMsg = r.done ? "트레이드 성사!" : r.msg; if (r.done) { trGive = []; trGet = []; } E.save(); return render(); }
            case "trclr": trGive = []; trGet = []; trMsg = ""; return render();
            case "fa": { const [id, r, y] = v.split(":").map(Number); mkMsg = E.faOffer(id, r, y) ? `${E.P(id).name}에게 제안했습니다. 다음 날 답이 옵니다.` : "제안할 수 없습니다 (자금 적자)"; return render(); }
            case "offskip": E.skipDays(); return render();
            case "autolu2": s.opt.autoLu = !s.opt.autoLu; return render();
            case "cut": { const id = +v; if (cutArm === id) { mkMsg = ""; E.releasePlayer(id); cutArm = null; E.save(); } else cutArm = id; return render(); }
            case "fgn": mkMsg = E.fgnSign(+v) || "계약 완료"; E.save(); return render();
            case "rel": { const p = E.P(+v); mkMsg = `${p.name} 방출`; E.releasePlayer(+v); E.save(); return render(); }
            case "hire": { const [k, i] = v.split(":"); mkMsg = E.hireCoach(k, +i) || "선임 완료"; E.save(); return render(); }
            case "ticket": { const t = E.T(s.my), was = t.ticket; t.ticket = +v; if (+v !== was && E.ticketSns) E.ticketSns(+v > was); return render(); }
            case "bunt": case "hitrun": game.tac = a; game.log.push(`📣 작전: ${RESV_KO[a]}`); render(); if (game.pz) { game.pz = null; loop(); } return;
            case "dsgo": { const [ps, id] = v.split(":"), old = game.side[game.top ? 1 : 0].lu.find((x) => x.pos === ps), on = old && E.P(old.id).name; if (E.fieldSub(game, ps, +id)) tvNote("fsub", { 전: on, 후: E.P(+id).name }); dsOpen = false; render(); return loop(); }
            case "pos": case "runp": { const k = a === "pos" ? "pos" : "run", N = a === "pos" ? E.PLAN_S : E.PLAN_R, l = Object.keys(N); game.plan = game.plan || {}; const nx = l[(l.indexOf(game.plan[k] || "mid") + 1) % l.length]; game.plan[k] = nx; game.log.push(`📣 ${a === "pos" ? "수비 위치" : "주루"}: ${N[nx]}`); if (nx !== "mid") tvNote(nx); return render(); }
            case "bmode": s.opt.bmode = ((s.opt.bmode || 0) + 1) % 3; if (!s.opt.bmode && game && game.pz) game.pz.auto = true; E.save(); render(); return loop();
            case "review": { const r = E.review(game); band = null; if (r) { render(); vw().result(r.text, 2400, r.over ? "#276749f2" : "#1e3a5ff2"); tvNote(r.over ? "over" : "stand"); clearTimeout(timer); if (!game.done) timer = setTimeout(loop, 2200 / S().opt.speed); } return; }
            case "steal": game.tac = "steal"; game.log.push("📣 작전: 도루"); render(); if (game.pz) loop(); return;
            case "pinch": case "rpo": case "runo": case "dsub": {
                const was = { pinch: pinchOpen, rpo: rpOpen, runo: runOpen, dsub: dsOpen }[a]; dsOpen = a === "dsub" && !was;
                pinchOpen = a === "pinch" && !was; rpOpen = a === "rpo" && !was; runOpen = a === "runo" && !was;
                render(); if (was) loop(); return;
            }
            case "pickx": pinchOpen = rpOpen = runOpen = dsOpen = false; render(); return loop();
            case "resv": resv = resv === v ? null : v; return render();
            case "resume": pinchOpen = rpOpen = runOpen = dsOpen = false; paused = false; band = null; if (tv) tv.setPaused(false); flat.setPaused(false); render(); return loop();
            case "rp": E.changePitcher(game, +v); rpOpen = false; render(); return loop();
            case "ibb": game.dtac = "ibb"; game.log.push("📣 수비 지시: 고의사구"); render(); if (game.pz) { game.pz = null; loop(); } return;
            case "inf": game.dtac = "inf"; game.log.push("📣 수비 지시: 전진 수비"); return render();
            case "tacx": game.tac = null; game.dtac = null; game.log.push("📣 지시 취소"); return render();
            case "hold": hold = !hold; return render();
            case "pt": if (asking() && !(rpOpen || pinchOpen || runOpen || dsOpen)) { band = null; paused = false; if (tv) tv.setPaused(false); flat.setPaused(false); throwPitch(v); } return;
            case "ptauto": if (asking()) { game.pz.auto = true; band = null; paused = false; if (tv) tv.setPaused(false); flat.setPaused(false); render(); loop(); } return;
            case "pmode": s.opt.pmode = ((s.opt.pmode || 0) + 1) % 3; if (!s.opt.pmode && game && game.pz) game.pz.auto = true; E.save(); render(); return loop();
            case "plan": { const [sd, k] = v.split(":"); game.plan = game.plan || {}; if ((game.plan[sd] || "mid") === k) return; game.plan[sd] = k; game.log.push(`📣 ${sd === "pit" ? "투구" : "타격"} 방침: ${(sd === "pit" ? E.PLAN_P : E.PLAN_B)[k]}`); tvNote(k); return render(); }
            case "visit": if (E.moundVisit(game)) tvNote("visit"); return render();
            case "prun": { const [bs, id] = v.split(":").map(Number), old = E.P(game.bases[bs]); if (E.pinchRun(game, bs, id)) tvNote("run", { 전: old.name, 후: E.P(id).name }); runOpen = false; return render(), loop(); }
            case "vmode": window.BBVoice.set("mode", v); if (tv && tv.voiceUI) tv.voiceUI(); flat.voiceUI(); return render();
            case "vtest": return voiceTest(v);
            case "aiget": window.BBVoiceAI.start(v); return;
            case "aistop": window.BBVoiceAI.stop(); return;
            case "aidel": window.BBVoiceAI.remove(); return;
            case "ph": E.pinchHit(game, +v); pinchOpen = false; render(); return loop();
            case "view": if (tab === "game") stopScene(); s.opt.view = s.opt.view === "3d" ? "2d" : "3d"; render(); if (tab === "game" && game) { if (openResv()) return; loop(); } return;
        }
    }
    function keepScroll() { const p = body.querySelector(".pane"), y = p ? p.scrollTop : 0; render(); const q = body.querySelector(".pane"); if (q) q.scrollTop = y; }
    function pickAnyRP() { const g = game, sd = g.side[g.top ? 1 : 0]; const tid = g.top ? g.h : g.a; const c = E.lvl1(tid).map(E.P).filter((p) => E.rpAvail(p) && !sd.used.includes(p.id)).sort((a, b) => (b.stf + b.ctl) - (a.stf + a.ctl))[0]; return c ? { id: c.id } : null; }
    function advance() {
        if (tab === "lineup" && E.nextAction().k === "lineup" && !E.lineupProblems(S().my).length) { S().lineupOk = true; E.save(); tab = "home"; return render(); }
        const r = E.advance();
        if (r.show === "inbox") { tab = "inbox"; mailFilter = "need"; selMail = (E.blocking()[0] || {}).id; }
        else if (r.show === "lineup") tab = "lineup";
        else if (r.show === "draft") { E.drToMe(); tab = "draft"; }
        else if (r.show === "game") return openGame(false);
        else if (r.show === "home") tab = "home";
        render();
    }
    root.addEventListener("click", (e) => { const b = e.target.closest("[data-a]"); if (b && !b.disabled) act(b.dataset.a, b.dataset.v); });
    function key(e) {
        if (e.target && e.target.tagName === "INPUT") return;
        if (plId !== null && tab !== "game") { if (e.code === "Escape" || e.code === "Space") { e.preventDefault(); act("plx"); } return; }
        if (tab === "game" && game && !game.done) {
            if (e.code === "Escape" && (rpOpen || pinchOpen || runOpen || dsOpen)) { e.preventDefault(); return act("pickx"); }
            const m = /^(?:Digit|Numpad)([1-5])$/.exec(e.code || "");
            const pk = PKEY.indexOf((/^Key([A-Z])$/.exec(e.code || "") || [])[1]); if (pk >= 0 && asking()) { e.preventDefault(); const l = ownPitching(game) ? E.pitchMenu(game) : E.lookMenu(game); if (l[pk]) act("pt", l[pk].n); return; }
            if (e.code === "Space" && asking() && !band && !paused) { e.preventDefault(); return act("pt", ""); }
            if (m) { e.preventDefault(); const k = KEYS[ownPitching(tvBusy && shown ? shown : game) ? "pit" : "bat"][+m[1] - 1]; if (tvBusy) return act("resv", k); const el = body.querySelector(`.cmd [data-a="${k}"]`); if (el && !el.disabled) el.click(); return; }
        }
        if (e.code === "Space") { e.preventDefault(); if (!S()) return; if (tab === "game" && game) { if (game.done) endGame(); else if (band) act("bandgo"); else act("gpause"); } else advance(); }
    }
    render();
    return { stop() { if (mqPort && mqPort.removeEventListener) mqPort.removeEventListener("change", onTurn); clearTimeout(timer); flat.stop(); if (tv) tv.dispose(); E.save(); root.remove(); }, key, focus() { root.focus(); } };
}

// 아이콘: 실제 경기 화면(3D 시점)을 잘라 넣음 — 그림이 뜨기 전에는 아래 도형이 보임
const ICON_IMG = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/4gHYSUNDX1BST0ZJTEUAAQEAAAHIAAAAAAQwAABtbnRyUkdCIFhZWiAH4AABAAEAAAAAAABhY3NwAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAQAA9tYAAQAAAADTLQAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAlkZXNjAAAA8AAAACRyWFlaAAABFAAAABRnWFlaAAABKAAAABRiWFlaAAABPAAAABR3dHB0AAABUAAAABRyVFJDAAABZAAAAChnVFJDAAABZAAAAChiVFJDAAABZAAAAChjcHJ0AAABjAAAADxtbHVjAAAAAAAAAAEAAAAMZW5VUwAAAAgAAAAcAHMAUgBHAEJYWVogAAAAAAAAb6IAADj1AAADkFhZWiAAAAAAAABimQAAt4UAABjaWFlaIAAAAAAAACSgAAAPhAAAts9YWVogAAAAAAAA9tYAAQAAAADTLXBhcmEAAAAAAAQAAAACZmYAAPKnAAANWQAAE9AAAApbAAAAAAAAAABtbHVjAAAAAAAAAAEAAAAMZW5VUwAAACAAAAAcAEcAbwBvAGcAbABlACAASQBuAGMALgAgADIAMAAxADb/2wBDAAYEBQYFBAYGBQYHBwYIChAKCgkJChQODwwQFxQYGBcUFhYaHSUfGhsjHBYWICwgIyYnKSopGR8tMC0oMCUoKSj/2wBDAQcHBwoIChMKChMoGhYaKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCgoKCj/wAARCABgAGADASIAAhEBAxEB/8QAGwAAAgIDAQAAAAAAAAAAAAAAAAYEBQIDBwH/xAA5EAABAwIDBQYEBQIHAAAAAAABAgMEABEFITEGEiJRYRMUFUGR0RYygcEHUnGx8FSTI0JTgpKhov/EABkBAAIDAQAAAAAAAAAAAAAAAAEDAAQFAv/EACsRAAICAQMDAwIHAQAAAAAAAAECAAMRBBIhEzFRBUFxImEUgZGhweHw0f/aAAwDAQACEQMRAD8A4ZHxB53upW9EbDzxaVvXu2Bu8ahfTi/8mtSsWfEdDlmSpS1JKbaWAz+a/n5gDLInO1PRR2r4lbpJ4ln41J/Iz6H3o8ak/kZ9D71s2vStO1mNJcgN4asTXwqE2pKkxj2irtApyIT8txlllVTumhsEnSTxGfC5S5cdTjgSCFFPD+gqZUfZSKl2A4pSjYOkWH6CrruDX5l+o9qruQDiZ9rKrkStoqy7g1+ZfqPasVYem/C4QOovQ3CcdRZX0VJXCeToAr9DUdSSk2UCDyNHM6BB7TyiiipDKxOBsKNkqeJ5Aj2qczstHIu668OiSPamzZ3B0zZXd0Obitwq393eJzGVr00jYZ3sHXTOSEN6kt2zva3za6m3IHkar265K22s3P5yxXXqr13VDj5E5m/s9HkPuPSJMt15xRWtxbgUpaibkkkXJJ861/DEL/Vkf8k+1XtFO6jeZS69nmRMNgNYewpplS1JKt66yCb2A8h0px2Yx+JhMJ1mTHW8pbm8LDIDh6jkR9aWaKTdWty7Xhp1D0v1F7xp2n2ihYthLEWLEWy82+p1Th/zJKQAnUnKx9aVqKKFVS1LtWC+9r23v3hWK0JcTurAI61lRTIqQX4OpZP+01BUkpNlAg8jXU2vw+lOwVzG5STHQQlSylIsSbAWKr0p7R4OmDKEdTgcVuBQWE2tmepvpSq9XXYQqnv9jLz6a+ld1g4+RI8aQtsh2M6tBItvIUQbVI8Snf1sn+6r3peiyCwrmg6irVCgtIUk3B0NMatSckSqS6cA8T2iiijFwqbgsNOI4vChuPCO3IeQ0t4puGkkgFZFxkBc6jSmqK1sg85EaCX1uKX/AIu6XBw30SLa2ubk2z0yuc8QZwrCZDrmHIUGlEhG8SVkXyGfS16q/i8nAU5+4mrV6Zu+tnXYO5BzFLGoacOxebDbeEhuO8tpDwTYOpBICwLnIix1OtQqd4jOG4stDkxOSRYnO6fQi/nWT7exrDC2nG5InDUlawhJvpa1zcZ3uNRra5n4vBKlTkeBBb6Zt+tXXYexJxEaiiirUy5L8Snf1sn+6r3qPJkuOEuSXVrIFt5aiTata1BCSpRsBqaqpUgvq5IGgoLWoOQIwF34J4mit8WQWFc0HUVoop0aRmN2zuGjGp6IyJCGQsXDivlGYGeYsM9aY3NhHkRW5BmpLa3FNCzd7KSEk34svmH/AHSJsw4fG4UdU7uLEh5DLskmwZSpQBWcxkBmcxpXRAnw/vQh4i5ijaHFpRIQ5dLqUqIBTmbA2vqfrWfqhcpyjYE0PT9NTbkWJnHJOT2+BK2LHYwaLvuWXIWLEjz6Dp/OQqqkPrkOlx03J9AOQplwXZ13aHD5WIrnIZLKwjsi2VEg8reQ69PM1YQ/w/dkOvJTNSUsNF9yyB8gF8jvHPMD60oammtsO31fB/5OrtPqdUgFCYqHbkfqeYlR31x3Q40bKHoRyNWsqOxjMXfbsiQgWBPl0PT+cxTAr8P3XJPZxpnapUSEKS3dJsASAq4vYEX5VXY9s87sypbgmJedbdLKkpQQDYkHz0yqHU02EbG57dj+naSjT6nSqy3pmv35HH3HMiq2JdQ32ipRSi4Fyza976cWehpdx2AMJkhpT3aDcCyrd3fMjmeVN5T4h3UTMRcwttbiErkLcslpKlAEqzFwL31H0rne07p8bmR0zu/sR3lstSAbh1KVEBYzORGYzOtM0ovY7nbIg9Q01FQC1pjPIOT2+DIEqQX1ckDQVooorRmcBiFFFFSGFW2z+Mu4U/Y3XFWeNv7jr+/paporllDDBnddjVMHQ4InTlqcejCThMt1LbnHutuFIV1tz51XIxXEWnLiZI3h5KWSPQ0sbP4y7hT9jdcVZ42/uOv7+lnSVGZxGOmVDUlRULgjRY+x/hqia1rOHGQfeaFiNqk6umJDjuoP7j/f3CXiuIuuXMyRvHySsgegqwbU6zFMnFpbqm0ce644VBPW3PlWEWMzh0dUqYpKSkXJOiB9z/BSXtBjLuKv2F0RUHgb+56/t63grWw4QYA95K0bSr1tSSXPZSf3P+/o2gxl3FX7C6IqDwN/c9f29b1NFFXlUKMCZ9ljWsXc5JhRRRXU4hRRRUkhVlgEFnEJxZkrcQ2E7xLdrjMc/wBaraKZUyo4ZhkeJywJGAY/Qdi8MkJaLuJmMFqWFFxQISEo3r2AJzPDpmdL52mdwwvZlOGuMY0t6HLmFiXvtZR0WSe1CRxHJWlhcoUBewVXNaaNlvhjuLnxAHDJ7cFO6pYu3YXHCCL62PTQ3ydq9Xp2rIFPfxz/AB/MZpEsWwFXAI9zxIm12KifikhmK/22HMuqSwsJKO1SCQHCk5gkZ2Ol7c70VNG0/wAMeEx/Ae07/wBse1uV7pbtlbeGt9fp1pXqhSQV4BHzG6ncbCXYMfIhRRRTYiFYuOIaTdxaUDS6jasqgYxHdkRUoZTvKCwbXAysaI5MKgE4M//Z";
function icon(ctx, s) {
    try { const im = new Image(); im.onload = () => { try { ctx.drawImage(im, 0, 0, s, s); } catch (e) { } }; im.src = ICON_IMG; } catch (e) { }
    ctx.fillStyle = "#256b3e"; ctx.fillRect(0, 0, s, s);
    ctx.fillStyle = "#a9794a"; ctx.beginPath(); ctx.moveTo(s / 2, s * 0.15); ctx.lineTo(s * 0.85, s / 2); ctx.lineTo(s / 2, s * 0.85); ctx.lineTo(s * 0.15, s / 2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = "#fff"; ctx.beginPath(); ctx.arc(s / 2, s / 2, s * 0.2, 0, 7); ctx.fill();
    ctx.strokeStyle = "#e53e3e"; ctx.lineWidth = Math.max(1, s / 24); ctx.beginPath(); ctx.arc(s * 0.38, s / 2, s * 0.13, -1, 1); ctx.stroke(); ctx.beginPath(); ctx.arc(s * 0.62, s / 2, s * 0.13, Math.PI - 1, Math.PI + 1); ctx.stroke();
}

const DEF = {
    id: "baseball", name: "야구 감독", group: "보드 · 카드", keepOnEsc: true,
    desc: "구단을 맡아 144경기 시즌과 포스트시즌을 치르는 야구 감독 시뮬레이션",
    help: "<b>Space</b> 진행 단추(다음 날 · 라인업 · 경기 시작) · 경기 화면에서 <b>Space</b> 일시정지/계속<br>수신함의 결정에는 추천안이 있고, 설정에서 자동 위임을 켤 수 있습니다.<br>저장 키: game.baseball.save",
    icon,
    start(api) { api.canvas && api.canvas(1, 1); const c = api.el.querySelector("canvas"); if (c) c.style.display = "none"; api.el.style.position = api.el.style.position || "relative"; return ui(api); },
};
if (typeof GameHub !== "undefined" && GameHub.register) GameHub.register(DEF);
window.BaseballGame = DEF;
})();
