/* 사주툰 달빛상담소 — 입력 → saju-fortune 엔진 계산 → 웹툰 패널 생성 */
(function () {
  "use strict";
  const E = window.SajuEngine;
  const C = window.SajuContent;
  const CH = window.Characters;
  const CYCLE = ["wood", "fire", "earth", "metal", "water"];
  const HOURS = [
    ["", "모름"], ["00:00", "子 자시 (23:30~01:29)"], ["02:00", "丑 축시 (01:30~03:29)"], ["04:00", "寅 인시 (03:30~05:29)"],
    ["06:00", "卯 묘시 (05:30~07:29)"], ["08:00", "辰 진시 (07:30~09:29)"], ["10:00", "巳 사시 (09:30~11:29)"],
    ["12:00", "午 오시 (11:30~13:29)"], ["14:00", "未 미시 (13:30~15:29)"], ["16:00", "申 신시 (15:30~17:29)"],
    ["18:00", "酉 유시 (17:30~19:29)"], ["20:00", "戌 술시 (19:30~21:29)"], ["22:00", "亥 해시 (21:30~23:29)"]
  ];
  const DM_IMG = { 갑: "gap", 을: "eul", 병: "byeong", 정: "jeong", 무: "mu", 기: "gi", 경: "gyeong", 신: "sin", 임: "im", 계: "gye" };
  const JOBS = {
    wood: "교육·출판·패션·기획·환경", fire: "방송·IT·광고·뷰티·엔터테인먼트", earth: "부동산·건설·중개·농식품·행정",
    metal: "금융·법률·기계·의료기기·보안", water: "무역·유통·연구·물류·콘텐츠"
  };

  const $ = (s, r = document) => r.querySelector(s);
  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const elKo = (el) => `${C.ELEMENTS[el].ko}(${C.ELEMENTS[el].hanja})`;
  const josa = (word, a, b) => { const ch = word.charCodeAt(word.length - 1); return ch >= 0xac00 && ch <= 0xd7a3 && (ch - 0xac00) % 28 ? a : b; };

  /* ---------- 폼 구성 ---------- */
  function fillSelect(sel, items, selected) {
    sel.innerHTML = items.map(([v, l]) => `<option value="${v}"${v === selected ? " selected" : ""}>${l}</option>`).join("");
  }
  function setupPersonFields(prefix, defaults) {
    const years = []; for (let y = 2026; y >= 1930; y--) years.push([String(y), `${y}년`]);
    const months = []; for (let m = 1; m <= 12; m++) months.push([String(m), `${m}월`]);
    const days = []; for (let d = 1; d <= 31; d++) days.push([String(d), `${d}일`]);
    fillSelect($(`#${prefix}-year`), years, defaults.year);
    fillSelect($(`#${prefix}-month`), months, defaults.month);
    fillSelect($(`#${prefix}-day`), days, defaults.day);
    fillSelect($(`#${prefix}-hour`), HOURS, defaults.hour);
    const mbtiSel = $(`#${prefix}-mbti`);
    fillSelect(mbtiSel, [["", "모름 / 선택 안 함"], ...Object.keys(C.MBTI).map((k) => [k, `${k} · ${C.MBTI[k]}`])], defaults.mbti || "");
  }

  function readPerson(prefix) {
    const f = (n) => $(`#${prefix}-${n}`);
    const gender = document.querySelector(`input[name="${prefix}-gender"]:checked`)?.value;
    const calendar = document.querySelector(`input[name="${prefix}-cal"]:checked`)?.value || "solar";
    const y = +f("year").value, m = +f("month").value, d = +f("day").value;
    let solar = `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    if (calendar !== "solar") {
      if (!window.Lunar) throw new Error("음력 변환 모듈을 불러오지 못했어요. 양력으로 입력해 주세요.");
      try {
        solar = window.Lunar.fromYmd(y, calendar === "leap" ? -m : m, d).getSolar().toYmd();
      } catch (e) {
        throw new Error(calendar === "leap" ? `${y}년 음력 ${m}월에는 윤달이 없어요.` : "존재하지 않는 음력 날짜예요.");
      }
    }
    return {
      name: f("name").value.trim() || (prefix === "me" ? "손님" : "그분"),
      gender, calendar: "solar", birthDate: solar, /* 음력은 위에서 양력으로 변환 완료 */ birthTime: f("hour").value || undefined,
      mbti: f("mbti").value || "", original: { y, m, d, calendar }
    };
  }

  /* ---------- 해석 헬퍼 ---------- */
  function relationOf(dayEl, otherEl) {
    const d = (CYCLE.indexOf(otherEl) - CYCLE.indexOf(dayEl) + 5) % 5;
    return ["peer", "output", "wealth", "officer", "resource"][d];
  }
  function scoreElement(r, el) {
    const rel = relationOf(r.dayMaster.element, el);
    let s = 0;
    if (r.dayMaster.strength === "strong") s += { output: 1, wealth: 1, officer: 1, peer: -1, resource: -1 }[rel];
    else if (r.dayMaster.strength === "weak") s += { peer: 1, resource: 1, output: 0, wealth: -1, officer: -1 }[rel];
    if (el === r.yongsin.primary) s += 2;
    if (el === r.yongsin.secondary) s += 1;
    return s;
  }
  function grade(score) {
    if (score >= 4) return { key: "great", label: "대길", star: "★★★" };
    if (score >= 2) return { key: "good", label: "길", star: "★★☆" };
    if (score >= -1) return { key: "soso", label: "평", star: "★☆☆" };
    return { key: "care", label: "주의", star: "☆☆☆" };
  }
  function pillarScore(r, p) { return scoreElement(r, p.stemElement) + scoreElement(r, p.branchElement); }

  function estimateMbti(r) {
    const c = r.fiveElements;
    let yang = 0, total = 0;
    for (const p of Object.values(r.pillars)) {
      if (!p) continue;
      total += 2;
      if (E.STEMS[p.stemIndex].yinYang === "yang") yang++;
      if (E.BRANCHES[p.branchIndex].yinYang === "yang") yang++;
    }
    const dayYang = r.dayMaster.yinYang === "yang";
    const pick = (a, b, va, vb, tie) => (va > vb ? a : vb > va ? b : tie);
    const letters = [
      { l: yang * 2 > total ? "E" : yang * 2 < total ? "I" : (dayYang ? "E" : "I"), why: `양(陽) 글자 ${yang}개 / 음(陰) 글자 ${total - yang}개` },
      { l: pick("N", "S", c.wood, c.earth, dayYang ? "N" : "S"), why: `목(木) ${c.wood} vs 토(土) ${c.earth}` },
      { l: pick("T", "F", c.metal, c.fire, dayYang ? "F" : "T"), why: `금(金) ${c.metal} vs 화(火) ${c.fire}` },
      { l: pick("J", "P", c.metal + c.earth, c.water + c.wood, dayYang ? "P" : "J"), why: `금·토 ${c.metal + c.earth} vs 수·목 ${c.water + c.wood}` }
    ];
    return { type: letters.map((x) => x.l).join(""), letters };
  }

  function mbtiCompat(a, b) {
    if (!a || !b) return null;
    let s = 50;
    s += a[1] === b[1] ? 20 : 0;            // 인식(N/S)이 같으면 대화가 통함
    s += a[0] !== b[0] ? 10 : 5;            // 에너지 방향은 달라도 보완
    s += a[2] !== b[2] ? 10 : 6;            // 판단 방식은 보완
    s += a[3] === b[3] ? 8 : 4;             // 생활 리듬
    return Math.min(98, s);
  }

  function fmtBirth(p) {
    const o = p.original;
    const cal = { solar: "양력", lunar: "음력", leap: "음력(윤달)" }[o.calendar];
    const hourLabel = HOURS.find(([v]) => v === (p.birthTime || ""))[1].split(" (")[0];
    return `${cal} ${o.y}년 ${o.m}월 ${o.d}일 · ${p.birthTime ? hourLabel : "시간 모름"}`;
  }

  /* ---------- 패널 빌더 ---------- */
  const P = {
    title: (ep, title, sub, bg) => ({ kind: "title", ep, title, sub, bg }),
    talk: (who, mood, text, opt = {}) => ({ kind: "talk", who, mood, text, ...opt }),
    duo: (a, b, opt = {}) => ({ kind: "duo", a, b, ...opt }),
    card: (html, opt = {}) => ({ kind: "card", html, ...opt }),
    narr: (text, opt = {}) => ({ kind: "narr", text, ...opt })
  };

  function pillarsCard(r, compact) {
    const cols = [["시주", r.pillars.hour], ["일주", r.pillars.day], ["월주", r.pillars.month], ["년주", r.pillars.year]];
    const cell = (p, part) => {
      if (!p) return `<div class="pc unknown"><b>?</b><small>모름</small></div>`;
      const el = part === "stem" ? p.stemElement : p.branchElement;
      const han = part === "stem" ? p.stemHanja : p.branchHanja;
      const ko = part === "stem" ? p.stem : `${p.branch}·${p.branchAnimal}`;
      return `<div class="pc" style="--el:${C.ELEMENTS[el].color};--elsoft:${C.ELEMENTS[el].soft}"><b>${han}</b><small>${ko} ${C.ELEMENTS[el].ko}</small></div>`;
    };
    return `<div class="pillars${compact ? " compact" : ""}">
      ${cols.map(([n, p]) => `<div class="pcol${n === "일주" ? " me" : ""}"><span class="pn">${n}${n === "일주" ? " (나)" : ""}</span>${cell(p, "stem")}${cell(p, "branch")}</div>`).join("")}
    </div>`;
  }

  function elementBars(r) {
    const total = Object.values(r.fiveElements).reduce((a, b) => a + b, 0);
    return `<div class="bars">${CYCLE.map((el) => {
      const n = r.fiveElements[el], e = C.ELEMENTS[el];
      const tag = r.dominantElements.includes(el) ? `<em class="tag strong">강</em>` : r.weakElements.includes(el) ? `<em class="tag weak">${n === 0 ? "없음" : "약"}</em>` : "";
      return `<div class="bar"><span class="bl" style="color:${e.color}">${e.hanja}<small>${e.ko}</small></span>
        <span class="bt"><span class="bf" style="width:${(n / total) * 100}%;background:${e.color}"></span></span>
        <span class="bn">${n}${tag}</span></div>`;
    }).join("")}</div>`;
  }

  function buildEpisodes(me, partner, targetYear) {
    const r = E.analyzeSaju(me, { analysisType: "fortune", fortuneType: "general", targetYear });
    const f = (type) => E.analyzeSaju(me, { analysisType: "fortune", fortuneType: type, targetYear }).fortune;
    const dm = C.DAY_MASTERS[r.dayMaster.stem];
    const dEl = C.ELEMENTS[r.dayMaster.element];
    const name = esc(me.name);
    const N = `${name}님`;
    const panels = [];
    const nav = [];
    const epPhoto = (no) => no === "프롤로그" ? "prologue" : no === "에필로그" ? "epilogue" : `ep${no.replace(/\D/g, "")}`;
    const ep = (no, title, sub, bg, photo = epPhoto(no)) => { nav.push({ id: `ep${panels.length}`, label: no === "프롤로그" || no === "에필로그" ? no : `${no} ${title}` }); panels.push({ ...P.title(no, title, sub, bg), photo }); };

    /* 프롤로그 */
    ep("프롤로그", "달빛 상담소에 오신 걸 환영하오", "", "night");
    panels.push(P.narr("어느 달 밝은 밤, 골목 끝 작은 상담소에 등불이 켜졌다.", { bg: "night", photo: "prologue" }));
    panels.push(P.talk("sol", "happy", `어서 오시오! 달빛 상담소에 잘 왔소, ${N}.`, { bg: "night", sfx: "끼이익—" }));
    panels.push(P.talk("yun", "wink", `${esc(fmtBirth(me))}에 태어나셨군요? 지금부터 ${N}의 여덟 글자를 한 편의 이야기로 풀어드릴게요!`, { bg: "night", side: "right" }));
    if (!me.birthTime) panels.push(P.talk("sol", "serious", "태어난 시를 모르니 시주는 비워 두고, 연·월·일 중심으로 보수적으로 보겠소.", { bg: "night" }));

    /* 1화 사주팔자 */
    ep("제1화", "여덟 글자의 비밀", "사주팔자 원국", "paper");
    panels.push(P.talk("sol", "normal", "사람은 태어난 해·달·날·시, 네 개의 기둥을 품고 태어나오. 이를 사주(四柱), 그 여덟 글자를 팔자(八字)라 하지.", { bg: "paper" }));
    panels.push(P.card(`<h4>${N}의 사주 원국</h4>${pillarsCard(r)}<p class="cap">천간(위)·지지(아래) · 색은 오행을 뜻해요</p>`, { bg: "paper" }));
    panels.push(P.talk("yun", "surprised", `${N}은 <b>${r.pillars.day.label}(${r.pillars.day.hanja})일주</b>! ${r.pillars.day.branchAnimal} 위에 앉은 <b>${dm.image}</b>${josa(dm.image, "이에요", "예요")}!`, { bg: "paper", side: "right", sfx: "두둥!" }));
    panels.push(P.talk("sol", "normal", `태어난 해는 ${r.pillars.year.label}년, ${r.pillars.year.branchAnimal}띠의 기운을 품었구려. 태어난 달 ${r.pillars.month.label}월은 ${C.ELEMENTS[r.pillars.month.branchElement].season}의 기운이니, 이것이 ${N}의 사회적 환경이 되오.`, { bg: "paper" }));
    panels.push(P.card(`<div id="db-stats" class="db-stats" data-pillar="${r.pillars.day.label}"><span class="spin-dot"></span> 상담소 장부를 넘겨보는 중…</div>`, { bg: "paper" }));

    /* 2화 타고난 그릇 */
    ep("제2화", "타고난 그릇", "일간으로 보는 성격", `el-${r.dayMaster.element}`);
    panels.push(P.talk("sol", "normal", `사주의 주인공은 태어난 날의 하늘 글자, '일간'이오. ${N}의 일간은 <b>${r.dayMaster.stem}${r.dayMaster.elementKo}(${r.pillars.day.stemHanja})</b>.`, { bg: `el-${r.dayMaster.element}` }));
    panels.push(P.card(`<img class="dm-img" src="img/dm/${DM_IMG[r.dayMaster.stem]}.webp" alt="${dm.image}"><h3 class="center">${dm.image}</h3><p class="center muted">${r.dayMaster.yinYang === "yang" ? "양(陽)" : "음(陰)"}의 ${dEl.name}</p>`, { bg: `el-${r.dayMaster.element}`, sfx: "짠!" }));
    panels.push(P.talk("yun", "happy", dm.core, { bg: `el-${r.dayMaster.element}`, side: "right" }));
    panels.push(P.card(`<div class="two"><div><h5>✦ 빛나는 점</h5><ul>${dm.good.map((x) => `<li>${x}</li>`).join("")}</ul></div><div><h5>✧ 조심할 점</h5><ul>${dm.bad.map((x) => `<li>${x}</li>`).join("")}</ul></div></div>`, { bg: `el-${r.dayMaster.element}` }));
    panels.push(P.talk("sol", "serious", `그릇의 크기로 보면 <b>${C.STRENGTH[r.dayMaster.strength].label}</b>이오. ${C.STRENGTH[r.dayMaster.strength].desc}`, { bg: `el-${r.dayMaster.element}` }));

    /* 3화 오행 */
    const dom = r.dominantElements, weak = r.weakElements;
    const yEl = C.ELEMENTS[r.yongsin.primary];
    ep("제3화", "다섯 기운의 균형", "오행 분석과 개운법", "paper");
    panels.push(P.talk("yun", "normal", `세상은 목·화·토·금·수, 다섯 기운으로 돌아가요. ${N}의 여덟 글자를 다섯 갈래로 나눠 볼게요!`, { bg: "paper", side: "right" }));
    panels.push(P.card(`<h4>오행 분포</h4>${elementBars(r)}`, { bg: "paper" }));
    panels.push(P.talk("sol", "serious", `${dom.map(elKo).join("·")} 기운이 가장 세구려. ${C.ELEMENTS[dom[0]].excess}`, { bg: "paper" }));
    panels.push(P.talk("yun", "sad", `반대로 ${weak.map(elKo).join("·")} 기운은 ${r.fiveElements[weak[0]] === 0 ? "아예 없어요" : "부족한 편이에요"}. ${C.ELEMENTS[weak[0]].lack}`, { bg: "paper", side: "right" }));
    panels.push(P.card(`<h4>🔑 ${N}의 용신(用神)</h4>
      <div class="yong"><span class="chip big" style="background:${yEl.color}">${elKo(r.yongsin.primary)}</span><span class="plus">+</span><span class="chip" style="background:${C.ELEMENTS[r.yongsin.secondary].color}">${elKo(r.yongsin.secondary)}</span></div>
      <p class="cap">${esc(r.yongsin.reasoning)}</p>
      <dl class="lucky"><dt>행운 색</dt><dd>${yEl.lucky.color}</dd><dt>행운 아이템</dt><dd>${yEl.lucky.item}</dd><dt>기운 충전 장소</dt><dd>${yEl.lucky.place}</dd><dt>좋은 방향</dt><dd>${yEl.dir}</dd></dl>`, { bg: "paper" }));
    panels.push(P.talk("sol", "wink", `용신은 사주의 '처방전'이오. ${yEl.lucky.color} 계열을 가까이 두면 기운이 한결 고르게 흐를 게요.`, { bg: "paper" }));

    /* 4화 사주 × MBTI */
    const est = estimateMbti(r);
    ep("제4화", "사주 × MBTI", "타고난 기질 vs 지금의 나", "dawn");
    panels.push(P.talk("yun", "happy", `요즘은 MBTI로도 나를 알아보죠? 여덟 글자로 ${N}의 MBTI를 점쳐 보면…`, { bg: "dawn", side: "right" }));
    panels.push(P.card(`<p class="center muted">사주가 말하는 ${N}의 기질</p><div class="mbti-big">${est.type.split("").map((l) => `<span>${l}</span>`).join("")}</div>
      <p class="center"><b>${C.MBTI[est.type]}</b></p>
      <ul class="mbti-why">${est.letters.map((x) => `<li><b>${x.l}</b> ← ${x.why}</li>`).join("")}</ul>`, { bg: "dawn", sfx: "짜잔!" }));
    if (me.mbti) {
      const match = me.mbti.split("").filter((l, i) => l === est.type[i]).length;
      const pct = match * 25;
      const mbtiEls = me.mbti.split("").map((l) => ({ l, ...C.MBTI_LETTER_ELEMENT[l] }));
      const fills = mbtiEls.filter((x) => weak.includes(x.el));
      panels.push(P.card(`<div class="vs"><div><small>실제 MBTI</small><b>${me.mbti}</b><em>${C.MBTI[me.mbti]}</em></div><span class="vs-mark">VS</span><div><small>사주 MBTI</small><b>${est.type}</b><em>${C.MBTI[est.type]}</em></div></div>
        <div class="meter"><span style="width:${pct}%"></span></div><p class="center"><b>싱크로율 ${pct}%</b></p>
        <div class="mbti-el">${mbtiEls.map((x) => `<span style="background:${C.ELEMENTS[x.el].color}">${x.l} · ${C.ELEMENTS[x.el].ko}</span>`).join("")}</div>`, { bg: "dawn" }));
      const verdict = pct >= 75 ? "사주와 MBTI가 한목소리를 내는구려! 타고난 기질 그대로 살고 있는 셈이오."
        : pct >= 50 ? "절반은 타고난 대로, 절반은 살면서 다듬어진 모습이오. 균형 잡힌 성장이지."
        : "타고난 기운과 지금의 모습이 꽤 다르오. 환경에 맞춰 스스로를 많이 단련해 왔다는 뜻이니, 가끔은 본래 기질대로 쉬어 가시오.";
      panels.push(P.talk("sol", pct >= 50 ? "happy" : "surprised", verdict, { bg: "dawn" }));
      panels.push(P.talk("yun", "wink", fills.length
        ? `그리고 놀라운 점! MBTI의 <b>${fills.map((x) => x.l).join("·")}</b> 성향(${fills.map((x) => x.why).join(", ")})이 사주에 부족한 <b>${elKo(fills[0].el)}</b> 기운을 채워주고 있어요. 스스로 빈 곳을 메우며 살아온 거예요!`
        : `MBTI 성향이 사주의 강한 ${dom.map(elKo).join("·")} 기운과 결이 비슷해요. 장점은 더 커지지만, 과해지지 않게 ${elKo(r.yongsin.primary)} 기운으로 조절해 주세요.`, { bg: "dawn", side: "right" }));
    } else {
      panels.push(P.talk("yun", "wink", "입력 화면에서 MBTI를 골라주시면, 실제 MBTI와 사주 MBTI의 싱크로율도 비교해 드려요!", { bg: "dawn", side: "right" }));
    }

    /* 5~8화 주제별 운 */
    const topics = [
      { no: "제5화", key: "love", title: "연애운", sub: "인연과 사랑의 흐름", bg: "love", who: "yun", extra: dm.love,
        more: `${N}의 빈자리를 채워 줄 인연은 <b>${elKo(r.yongsin.primary)}</b> 기운이 강한 사람이에요. ${C.ELEMENTS[r.yongsin.primary].lucky.place} 같은 곳에서 만날 확률이 높아요!` },
      { no: "제6화", key: "wealth", title: "재물운", sub: "돈이 모이는 그릇", bg: "gold", who: "sol", extra: dm.money,
        more: `재물은 내가 다스리는 기운, <b>${elKo(CYCLE[(CYCLE.indexOf(r.dayMaster.element) + 2) % 5])}</b>에서 오오. 사주에 이 기운이 ${r.fiveElements[CYCLE[(CYCLE.indexOf(r.dayMaster.element) + 2) % 5]]}개 있으니 ${r.fiveElements[CYCLE[(CYCLE.indexOf(r.dayMaster.element) + 2) % 5]] >= 2 ? "돈 감각이 타고났구려." : "돈은 '시스템'으로 모으는 게 정답이오."}` },
      { no: "제7화", key: "career", title: "직업운", sub: "나에게 맞는 일", bg: "blue", who: "sol", extra: dm.work,
        more: `용신 ${elKo(r.yongsin.primary)}의 기운이 흐르는 분야, <b>${JOBS[r.yongsin.primary]}</b> 쪽이 운을 밀어줄 게요. 타고난 ${dEl.name}의 기운으로는 <b>${JOBS[r.dayMaster.element]}</b>도 잘 맞소.` },
      { no: "제8화", key: "health", title: "건강운", sub: "몸과 마음의 균형", bg: "green", who: "yun", extra: `부족한 ${elKo(weak[0])} 기운과 연결된 <b>${C.ELEMENTS[weak[0]].organ}</b> 쪽을 평소에 아껴 주세요.`,
        more: `과한 ${elKo(dom[0])} 기운은 ${C.ELEMENTS[dom[0]].organ} 쪽에 부담을 줄 수 있어요. 컨디션 기록을 습관으로! (사주는 의료 진단을 대신하지 않아요)` }
    ];
    for (const t of topics) {
      const fr = f(t.key);
      const other = t.who === "sol" ? "yun" : "sol";
      ep(t.no, t.title, t.sub, t.bg);
      panels.push(P.talk(t.who, "normal", esc(fr.summary), { bg: t.bg, side: t.who === "yun" ? "right" : "left" }));
      panels.push(P.talk(other, "happy", t.extra, { bg: t.bg, side: other === "yun" ? "right" : "left" }));
      panels.push(P.card(`<h4>${t.title} 실천 처방</h4><ol class="rx">${fr.guidance.map((g) => `<li>${esc(g)}</li>`).join("")}</ol>`, { bg: t.bg }));
      panels.push(P.talk(t.who, "wink", t.more, { bg: t.bg, side: t.who === "yun" ? "right" : "left" }));
    }

    /* 9화 신년운 */
    const yp = E.calculatePillars({ year: targetYear, month: 6, day: 1 }).year;
    const yrel = relationOf(r.dayMaster.element, yp.stemElement);
    const yGrade = grade(pillarScore(r, yp));
    const months = [];
    for (let m = 1; m <= 12; m++) {
      const mp = E.calculatePillars({ year: targetYear, month: m, day: 15 }).month;
      months.push({ m, p: mp, g: grade(pillarScore(r, mp)) });
    }
    const best = months.filter((x) => x.g.key === "great" || x.g.key === "good").map((x) => `${x.m}월`);
    const care = months.filter((x) => x.g.key === "care").map((x) => `${x.m}월`);
    ep("제9화", `${targetYear} ${yp.label}년 신년운`, `${yp.hanja}年 · ${yp.branchAnimal}의 해`, "festive", yp.branchAnimal === "양" ? "ep9" : null);
    panels.push(P.narr(`${targetYear}년, ${C.ELEMENTS[yp.stemElement].name}의 기운을 두른 ${yp.branchAnimal}${josa(yp.branchAnimal, "이", "가")} 다가온다.`, { bg: "festive", photo: yp.branchAnimal === "양" ? "ep9" : null }));
    panels.push(P.talk("sol", "serious", `${yp.label}(${yp.hanja})년의 하늘 기운 ${elKo(yp.stemElement)}은 ${N}에게 <b>${C.RELATIONS[yrel].name}</b>, 즉 '${C.RELATIONS[yrel].keyword}'이오.`, { bg: "festive" }));
    panels.push(P.card(`<div class="year-grade g-${yGrade.key}"><span>${targetYear} 총운</span><b>${yGrade.label}</b><em>${yGrade.star}</em></div><p>${C.RELATIONS[yrel].year}</p>`, { bg: "festive", sfx: yGrade.key === "great" ? "대박!" : yGrade.key === "care" ? "조심!" : "" }));
    panels.push(P.card(`<h4>월별 운세 흐름</h4><div class="months">${months.map((x) => `<div class="mo g-${x.g.key}"><span>${x.m}월</span><b>${x.g.label}</b><small>${x.p.label}</small></div>`).join("")}</div><p class="cap">양력 기준 · 각 월의 절기 기운(월주)과 용신의 관계로 본 흐름</p>`, { bg: "festive" }));
    panels.push(P.talk("yun", "happy", best.length ? `기회의 달은 <b>${best.join(", ")}</b>! 중요한 시작·고백·계약은 이때 잡아 보세요.` : "특별히 튀는 달 없이 고른 해예요. 꾸준함이 최고의 무기!", { bg: "festive", side: "right" }));
    if (care.length) panels.push(P.talk("sol", "serious", `<b>${care.join(", ")}</b>에는 무리한 확장보다 정비가 좋소. 건강과 말조심을 챙기시오.`, { bg: "festive" }));

    /* 10화 대운 */
    const daeun = E.buildDaeUn(r, { limit: 8 });
    const age = targetYear - me.original.y;
    const cycles = daeun.cycles.map((c) => {
      const stemIdx = E.STEMS.findIndex((s) => s.korean === c.label[0]);
      const brIdx = E.BRANCHES.findIndex((b) => b.korean === c.label[1]);
      const p = { stemElement: E.STEMS[stemIdx].element, branchElement: E.BRANCHES[brIdx].element };
      return { ...c, g: grade(pillarScore(r, p)), now: age >= c.age && age < c.age + 10 };
    });
    const nowC = cycles.find((c) => c.now);
    ep("제10화", "십 년의 큰 물결", "대운(大運) 흐름", "paper");
    panels.push(P.talk("sol", "normal", "대운은 십 년마다 바뀌는 인생의 계절이오. 같은 배라도 어떤 물결을 타느냐에 따라 속도가 달라지지.", { bg: "paper" }));
    panels.push(P.card(`<div class="daeun">${cycles.map((c) => `<div class="du g-${c.g.key}${c.now ? " now" : ""}"><span>${c.age}세~</span><b>${c.hanja}</b><small>${c.label}</small><em>${c.g.label}</em>${c.now ? "<i>지금</i>" : ""}</div>`).join("")}</div><p class="cap">${esc(daeun.note)}</p>`, { bg: "paper" }));
    if (nowC) panels.push(P.talk("yun", nowC.g.key === "care" ? "sad" : "happy", `지금 ${N}은 <b>${nowC.label} 대운</b>을 지나는 중! ${nowC.g.key === "great" || nowC.g.key === "good" ? "순풍이 부는 시기니 과감하게 펼쳐 보세요." : nowC.g.key === "soso" ? "잔잔한 물결이에요. 실력을 쌓아 다음 대운을 준비하기 좋아요." : "역풍 구간이에요. 버티는 힘이 곧 다음 순풍의 돛이 돼요."}`, { bg: "paper", side: "right" }));

    /* 11화 궁합 */
    if (partner) {
      const comp = E.checkCompatibility({ person1: me, person2: partner });
      const pr = E.analyzeSaju(partner);
      const ms = mbtiCompat(me.mbti, partner.mbti);
      const total = ms ? Math.round(comp.score * 0.7 + ms * 0.3) : comp.score;
      const pn = esc(partner.name);
      ep("제11화", "두 사람의 인연", "사주 궁합 + MBTI 궁합", "love");
      panels.push(P.duo({ who: "sol", mood: "normal", text: `${N}과 ${pn}님, 두 분의 여덟 글자를 나란히 펼쳐 보겠소.` }, { who: "yun", mood: "happy", text: "두근두근…!" }, { bg: "love" }));
      panels.push(P.card(`<div class="couple"><div><h5>${N}</h5>${pillarsCard(r, true)}<p class="cap">${r.dayMaster.stem}${r.dayMaster.elementKo} 일간 · ${me.mbti || "MBTI ?"}</p></div>
        <div><h5>${pn}님</h5>${pillarsCard(pr, true)}<p class="cap">${pr.dayMaster.stem}${pr.dayMaster.elementKo} 일간 · ${partner.mbti || "MBTI ?"}</p></div></div>`, { bg: "love" }));
      panels.push(P.card(`<div class="score-ring" style="--v:${total}"><b>${total}</b><span>점</span></div>
        <div class="score-rows"><div><span>사주 궁합</span><b>${comp.score}점</b></div><div><span>MBTI 궁합</span><b>${ms ? ms + "점" : "정보 없음"}</b></div></div>`, { bg: "love", sfx: total >= 75 ? "천생연분?!" : "" }));
      comp.focusAreas.slice(0, 3).forEach((t, i) => panels.push(P.talk(i % 2 ? "sol" : "yun", i % 2 ? "serious" : "wink", esc(t), { bg: "love", side: i % 2 ? "left" : "right" })));
    }

    /* 에필로그 */
    ep("에필로그", "등불이 꺼지기 전에", "", "night");
    panels.push(P.talk("sol", "normal", `사주는 정해진 운명이 아니라 날씨 예보 같은 것이오. 비 소식을 알면 우산을 챙기면 그만이지.`, { bg: "night", scenery: "moon" }));
    panels.push(P.talk("yun", "happy", `좋은 운은 꽉 붙잡고, 아쉬운 운은 미리 대비하면 돼요. ${N}의 ${targetYear}년을 응원할게요!`, { bg: "night", side: "right" }));
    panels.push(P.card(`<p class="cap">${esc(r.fortune.caveat)}</p><p class="cap">계산 엔진: k-skill <code>saju-fortune</code> v0.2.0 (로컬 근사 계산 · 절기 경계일 고정값 사용) · 음력 변환: lunar-javascript</p>
      <div class="share-box"><button type="button" class="share-btn" data-act="share">🔗 이 사주툰 공유 링크 만들기</button>
        <p class="cap">버튼을 누를 때만 입력 정보(이름·생년월일시·MBTI)가 저장되며, 링크를 아는 사람만 볼 수 있어요.</p>
        <div id="share-result" class="share-result" hidden></div></div>
      <div class="review-box"><h4>✍️ 상담 후기 남기기</h4>
        <form id="review-form" class="review-form">
          <div class="stars" role="radiogroup" aria-label="별점">${[5, 4, 3, 2, 1].map((n) => `<input type="radio" name="rv-rating" id="rv${n}" value="${n}"${n === 5 ? " checked" : ""}><label for="rv${n}" title="${n}점">★</label>`).join("")}</div>
          <input id="rv-nick" type="text" maxlength="12" placeholder="닉네임" value="${name.slice(0, 12)}" required>
          <textarea id="rv-body" maxlength="200" rows="2" placeholder="한 줄 후기 (2~200자)" required></textarea>
          <button type="submit">후기 등록</button><p id="rv-msg" class="cap" role="status"></p>
        </form>
        <ul id="review-list" class="review-list" data-pillar="${r.pillars.day.label}"></ul></div>
      <div class="end-btns"><button type="button" data-act="restart">처음부터 다시 보기</button><button type="button" data-act="print">인쇄 / PDF 저장</button><button type="button" data-act="top">맨 위로</button></div>`, { bg: "night" }));

    return { panels, nav, r };
  }

  /* ---------- 렌더링 ---------- */
  function bubble(who, mood, text, side) {
    return `<div class="talk ${side}"><div class="char">${CH.render(who, mood)}<span class="cname">${CH.name(who)}</span></div>
      <div class="bubble ${who}">${text}</div></div>`;
  }
  function renderPanel(p, i) {
    const sfx = p.sfx ? `<span class="sfx">${p.sfx}</span>` : "";
    const scenery = p.photo ? `<div class="photo" style="background-image:url('img/ep/${p.photo}.webp')"></div>` : p.scenery ? `<div class="scenery ${p.scenery}"></div>` : "";
    let inner = "";
    if (p.kind === "title") inner = `<div class="ep-title"><span class="ep-no">${p.ep}</span><h2>${p.title}</h2>${p.sub ? `<p>${p.sub}</p>` : ""}</div>`;
    else if (p.kind === "talk") inner = bubble(p.who, p.mood, p.text, p.side || (p.who === "yun" ? "right" : "left"));
    else if (p.kind === "duo") inner = `<div class="duo">${bubble(p.a.who, p.a.mood, p.a.text, "left")}${bubble(p.b.who, p.b.mood, p.b.text, "right")}</div>`;
    else if (p.kind === "card") inner = `<div class="card">${p.html}</div>`;
    else if (p.kind === "narr") inner = `<div class="narr">${p.text}</div>`;
    return `<section class="panel bg-${p.bg || "paper"} k-${p.kind}${p.photo ? " has-photo" : ""}" id="ep${i}">${scenery}${sfx}${inner}</section>`;
  }

  function show(view) {
    for (const v of ["intro", "reader"]) $(`#${v}`).hidden = v !== view;
    window.scrollTo(0, 0);
  }

  function renderReader(data) {
    const strip = $("#strip");
    strip.innerHTML = data.panels.map(renderPanel).join("");
    $("#ep-nav").innerHTML = data.nav.map((n) => `<a href="#${n.id}">${n.label}</a>`).join("");
    const io = new IntersectionObserver((entries) => entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { threshold: 0.15 });
    strip.querySelectorAll(".panel").forEach((el) => io.observe(el));
  }

  function onScroll() {
    const reader = $("#reader");
    if (reader.hidden) return;
    const h = document.documentElement;
    $("#progress").style.width = `${(h.scrollTop / Math.max(1, h.scrollHeight - h.clientHeight)) * 100}%`;
  }

  function init() {
    const now = new Date();
    const targetYear = now.getMonth() >= 10 ? now.getFullYear() + 1 : now.getFullYear();
    document.querySelectorAll("[data-target-year]").forEach((el) => (el.textContent = targetYear));
    setupPersonFields("me", { year: "1995", month: "5", day: "15", hour: "" });
    setupPersonFields("pt", { year: "1996", month: "8", day: "20", hour: "" });

    $("#with-partner").addEventListener("change", (e) => { $("#partner-box").hidden = !e.target.checked; });

    $("#saju-form").addEventListener("submit", (e) => {
      e.preventDefault();
      const err = $("#form-error");
      err.textContent = "";
      try {
        const me = readPerson("me");
        if (!me.gender) throw new Error("성별을 선택해 주세요.");
        let partner = null;
        if ($("#with-partner").checked) {
          partner = readPerson("pt");
          if (!partner.gender) throw new Error("상대방 성별을 선택해 주세요.");
        }
        const record = !demoMode; demoMode = false;
        openReading(me, partner, { record });
      } catch (ex) {
        err.textContent = /birthDate must be|Invalid/.test(ex.message) ? "존재하지 않는 날짜예요. 생년월일을 확인해 주세요." : ex.message;
      }
    });

    /* ---------- 풀이 열기 + DB 연동 ---------- */
    let current = null;      // { me, partner, shareId }
    let demoMode = false;

    function openReading(me, partner, { record = true, shareId = null, delay = 1800 } = {}) {
      const data = buildEpisodes(me, partner, targetYear);   // 잘못된 입력이면 여기서 throw
      current = { me, partner, shareId };
      $("#loading").hidden = false;
      $("#loading-name").textContent = me.name;
      setTimeout(() => {
        renderReader(data);
        $("#reader-title").textContent = `${me.name}님의 사주툰${shareId ? " (공유됨)" : ""}`;
        $("#loading").hidden = true;
        show("reader");
        const jump = /[?&]panel=(\d+)/.exec(location.search);
        if (jump) document.getElementById(`ep${jump[1]}`)?.scrollIntoView();
        loadStats(data.r.pillars.day.label, me.mbti, record, shareId);
        loadReviews($("#review-list"));
        if (shareId) showShareLink(shareId);
      }, delay);
    }

    async function loadStats(pillar, mbti, record, shareId) {
      const box = $("#db-stats");
      if (!box) return;
      if (!record && !shareId) { box.innerHTML = "📖 예시 사주툰은 상담소 장부에 기록하지 않아요. 직접 입력하면 나와 같은 일주가 몇 명인지 알려드려요!"; return; }
      if (!record) { box.innerHTML = `📖 공유받은 사주툰이에요. 내 사주도 궁금하다면 <a href="${baseUrl()}">여기서 직접 입력</a>해 보세요!`; return; }
      try {
        const s = await window.SajuDB.recordReading(pillar, mbti);
        box.innerHTML = `<b>📖 상담소 장부</b>
          <div class="stat-row"><span>지금까지 상담</span><b>${s.total.toLocaleString()}명</b></div>
          <div class="stat-row"><span>나와 같은 <em>${esc(pillar)}일주</em></span><b>${s.same_pillar.toLocaleString()}명</b></div>
          ${mbti ? `<div class="stat-row"><span>${esc(pillar)}일주 × ${esc(mbti)}</span><b>${s.same_both.toLocaleString()}명</b></div>` : ""}
          ${s.top_mbti_in_pillar ? `<p class="cap">${esc(pillar)}일주 손님들에게 가장 흔한 MBTI는 <b>${esc(s.top_mbti_in_pillar)}</b>예요.</p>` : ""}`;
      } catch (ex) {
        box.textContent = "장부를 불러오지 못했어요 (오프라인이거나 DB 연결 실패).";
      }
    }

    async function loadReviews(list) {
      if (!list) return;
      try {
        const rows = await window.SajuDB.listReviews(list.dataset.limit ? +list.dataset.limit : 5);
        list.innerHTML = rows.length ? rows.map((rv) => `<li><span class="rv-stars">${"★".repeat(rv.rating)}${"☆".repeat(5 - rv.rating)}</span>
          <b>${esc(rv.nickname)}</b>${rv.day_pillar ? `<small>${esc(rv.day_pillar)}일주</small>` : ""}<p>${esc(rv.body)}</p></li>`).join("")
          : `<li class="empty">아직 후기가 없어요. 첫 후기를 남겨 주세요!</li>`;
      } catch (ex) {
        list.innerHTML = `<li class="empty">후기를 불러오지 못했어요.</li>`;
      }
    }

    // DB에서 온 공유 데이터는 신뢰하지 않고 형식을 검증한 값만 사용
    function sanitizePerson(p) {
      if (!p || typeof p !== "object") return null;
      const o = p.original || {};
      if (!/^\d{4}-\d{2}-\d{2}$/.test(p.birthDate) || !["male", "female"].includes(p.gender)) return null;
      if (![o.y, o.m, o.d].every(Number.isInteger) || !["solar", "lunar", "leap"].includes(o.calendar)) return null;
      return {
        name: String(p.name || "손님").slice(0, 10), gender: p.gender, calendar: "solar", birthDate: p.birthDate,
        birthTime: HOURS.some(([v]) => v && v === p.birthTime) ? p.birthTime : undefined,
        mbti: /^[EI][NS][TF][JP]$/.test(p.mbti) ? p.mbti : "", original: { y: o.y, m: o.m, d: o.d, calendar: o.calendar }
      };
    }

    const baseUrl = () => location.href.split(/[?#]/)[0];
    function showShareLink(id) {
      const box = $("#share-result");
      if (!box) return;
      const url = `${baseUrl()}?r=${id}`;
      box.hidden = false;
      box.innerHTML = `<input type="text" readonly value="${esc(url)}" aria-label="공유 링크"><button type="button" data-act="copy">복사</button>`;
      $(".share-btn").hidden = true;
    }

    async function share() {
      if (!current) return;
      const btn = $(".share-btn");
      btn.disabled = true; btn.textContent = "링크 만드는 중…";
      try {
        const strip = (p) => p && { name: p.name, gender: p.gender, calendar: "solar", birthDate: p.birthDate, birthTime: p.birthTime || null, mbti: p.mbti, original: p.original };
        const id = await window.SajuDB.createReading({ v: 1, me: strip(current.me), partner: strip(current.partner) });
        current.shareId = id;
        showShareLink(id);
      } catch (ex) {
        btn.disabled = false; btn.textContent = "🔗 다시 시도하기";
        alert("링크를 만들지 못했어요. 잠시 후 다시 시도해 주세요.");
      }
    }

    document.addEventListener("submit", async (e) => {
      if (e.target.id !== "review-form") return;
      e.preventDefault();
      const msg = $("#rv-msg");
      const body = $("#rv-body").value.trim(), nickname = $("#rv-nick").value.trim() || "익명";
      if (body.length < 2) { msg.textContent = "후기를 2자 이상 적어 주세요."; return; }
      const btn = e.target.querySelector("button[type=submit]");
      btn.disabled = true;
      try {
        await window.SajuDB.addReview({ nickname: nickname.slice(0, 12), rating: +document.querySelector('input[name="rv-rating"]:checked').value, body, day_pillar: $("#review-list").dataset.pillar });
        msg.textContent = "후기가 등록됐어요. 고맙소!";
        $("#rv-body").value = "";
        loadReviews($("#review-list"));
        loadReviews($("#intro-reviews"));
      } catch (ex) {
        msg.textContent = "등록에 실패했어요. 잠시 후 다시 시도해 주세요.";
      } finally { btn.disabled = false; }
    });

    // 공유 링크로 들어온 경우 (?r=uuid)
    const sharedId = /[?&]r=([0-9a-f-]{36})/i.exec(location.search)?.[1];
    if (sharedId) {
      $("#loading").hidden = false;
      $("#loading-name").textContent = "공유된 사주툰";
      window.SajuDB.getReading(sharedId).then((p) => {
        const me = sanitizePerson(p && p.me);
        if (!me) throw new Error("not found");
        openReading(me, sanitizePerson(p.partner), { record: false, shareId: sharedId, delay: 600 });
      }).catch(() => {
        $("#loading").hidden = true;
        $("#form-error").textContent = "공유 링크를 찾을 수 없어요. 직접 입력해 보세요.";
        $("#form-card").scrollIntoView();
      });
    }
    loadReviews($("#intro-reviews"));

    document.addEventListener("click", (e) => {
      const act = e.target.closest("[data-act]")?.dataset.act;
      if (!act) return;
      if (act === "restart") show("intro");
      if (act === "print") window.print();
      if (act === "top") window.scrollTo({ top: 0, behavior: "smooth" });
      if (act === "start") $("#form-card").scrollIntoView({ behavior: "smooth" });
      if (act === "demo") runDemo();
      if (act === "share") share();
      if (act === "copy") {
        const input = $("#share-result input");
        (navigator.clipboard?.writeText(input.value) || Promise.reject()).then(
          () => { e.target.textContent = "복사됨!"; },
          () => { input.select(); document.execCommand("copy"); e.target.textContent = "복사됨!"; });
      }
    });

    // 예시 모드: 샘플 정보로 바로 사주툰 보기 (index.html?demo)
    function runDemo() {
      demoMode = true;   // 예시는 통계에 기록하지 않음
      $("#me-name").value = "김윤서";
      document.querySelector('input[name="me-gender"][value="female"]').checked = true;
      $("#me-year").value = "1995"; $("#me-month").value = "5"; $("#me-day").value = "15";
      $("#me-hour").value = "10:00"; $("#me-mbti").value = "ENFP";
      $("#with-partner").checked = true; $("#partner-box").hidden = false;
      $("#pt-name").value = "이도현";
      document.querySelector('input[name="pt-gender"][value="male"]').checked = true;
      $("#pt-mbti").value = "ISTJ"; $("#pt-hour").value = "14:00";
      $("#saju-form").requestSubmit();
    }
    if (/[?&]demo\b/.test(location.search)) runDemo();
    window.addEventListener("scroll", onScroll, { passive: true });

    // 인트로 캐릭터
    CH.preload();
  }

  document.addEventListener("DOMContentLoaded", init);
})();
