/* Supabase 연동 (REST/RPC 직접 호출 — 외부 라이브러리 불필요)
 * 공개(publishable) 키만 사용합니다. 테이블 직접 접근은 RLS로 막혀 있고 RPC로만 읽고 씁니다. */
(function (global) {
  "use strict";
  const SUPABASE_URL = "https://lplhsejhnlctcsiussbe.supabase.co";
  const SUPABASE_KEY = "sb_publishable_lY3zL-0oXOI09dTsUOvo4w_P3lNCM37";

  async function request(path, { method = "POST", body, prefer } = {}) {
    const headers = { apikey: SUPABASE_KEY, "Content-Type": "application/json" };
    if (prefer) headers.Prefer = prefer;
    const res = await fetch(SUPABASE_URL + path, { method, headers, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text();
    if (!res.ok) throw new Error(`DB ${res.status}: ${text.slice(0, 120)}`);
    return text ? JSON.parse(text) : null;
  }
  const rpc = (fn, args) => request(`/rest/v1/rpc/${fn}`, { body: args });

  global.SajuDB = {
    /** 공유 링크용 풀이 저장 → uuid */
    createReading: (payload) => rpc("create_reading", { p_payload: payload }),
    /** 공유 풀이 불러오기 → payload | null */
    getReading: (id) => rpc("get_reading", { p_id: id }),
    /** 익명 통계 기록(일주·MBTI만) → { total, same_pillar, same_mbti, same_both, top_mbti_in_pillar } */
    recordReading: (dayPillar, mbti) => rpc("record_reading", { p_day_pillar: dayPillar, p_mbti: mbti || null }),
    /** 후기 */
    listReviews: (limit = 5) => request(`/rest/v1/reviews?select=nickname,rating,body,day_pillar,created_at&order=created_at.desc&limit=${limit}`, { method: "GET" }),
    addReview: (r) => request("/rest/v1/reviews", { body: r, prefer: "return=minimal" })
  };
})(window);
