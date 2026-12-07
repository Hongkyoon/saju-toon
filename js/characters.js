/* 캐릭터: 솔 도령 · 윤슬 아씨 — Google Flow(Nano Banana)로 생성한 일러스트, 표정 6종 */
(function (global) {
  "use strict";
  const MOODS = ["normal", "happy", "surprised", "serious", "wink", "sad"];
  const NAMES = { sol: "솔 도령", yun: "윤슬 아씨" };

  global.Characters = {
    render(who, mood) {
      const w = who === "yun" ? "yun" : "sol";
      const m = MOODS.includes(mood) ? mood : "normal";
      return `<img class="char-img" src="img/${w}_${m}.webp" alt="${NAMES[w]}" loading="lazy" decoding="async">`;
    },
    name(who) { return NAMES[who === "yun" ? "yun" : "sol"]; },
    preload() { for (const w of ["sol", "yun"]) for (const m of MOODS) { const i = new Image(); i.src = `img/${w}_${m}.webp`; } }
  };
})(window);
