/* 일정 계산 — 화면과 상관없는 부분만. tests/plan.test.js 로 확인해요 */
(function (root) {
  'use strict';
  const SLOTS = [['am', '오전'], ['pm', '오후'], ['night', '야간']];
  const ITEMS = [['gear', '장비'], ['wear', '옷'], ['ticket', '표']];
  const DOW = ['일', '월', '화', '수', '목', '금', '토'];

  const pad = n => String(n).padStart(2, '0');
  const key = (y, m, d) => y + '-' + pad(m) + '-' + pad(d);
  const keyOf = dt => key(dt.getFullYear(), dt.getMonth() + 1, dt.getDate());
  const parse = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
  const validKey = k => /^\d{4}-\d\d-\d\d$/.test(k) && keyOf(parse(k)) === k;
  const diff = (a, b) => Math.round((parse(b) - parse(a)) / 864e5);
  const label = k => { const d = parse(k); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일 (' + DOW[d.getDay()] + ')'; };

  const newSlot = place => ({ place: place || '', memo: '', gear: false, wear: false, ticket: false });
  const missing = s => ITEMS.filter(([k]) => !s[k]).map(([, n]) => n);

  function empty() { return { v: 1, days: {}, set: { alert: true, hour: 20, mail: '' } }; }

  /** 저장 파일·백업 파일을 안전한 모양으로 맞춰요. 우리 파일이 아니면 null */
  function normalize(o) {
    if (!o || typeof o !== 'object' || !o.days || typeof o.days !== 'object' || Array.isArray(o.days)) return null;
    const out = empty(), str = (v, n) => typeof v === 'string' ? v.slice(0, n) : '';
    for (const k of Object.keys(o.days)) {
      if (!validKey(k) || !o.days[k]) continue;
      const day = {};
      for (const [s] of SLOTS) {
        const x = o.days[k][s];
        if (!x || typeof x !== 'object') continue;
        day[s] = { place: str(x.place, 40), memo: str(x.memo, 500), gear: x.gear === true, wear: x.wear === true, ticket: x.ticket === true };
      }
      if (Object.keys(day).length) out.days[k] = day;
    }
    const s = o.set || {};
    out.set.alert = s.alert !== false;
    if (Number.isInteger(s.hour) && s.hour >= 0 && s.hour <= 23) out.set.hour = s.hour;
    out.set.mail = str(s.mail, 100);
    return out;
  }

  /** 오늘부터의 일정: [{k, slots:[[id, 이름, 내용]]}] */
  function upcoming(data, today) {
    return Object.keys(data.days).filter(k => k >= today).sort()
      .map(k => ({ k, slots: SLOTS.filter(([s]) => data.days[k][s]).map(([s, n]) => [s, n, data.days[k][s]]) }))
      .filter(x => x.slots.length);
  }

  const dayMissing = day => SLOTS.some(([s]) => day[s] && missing(day[s]).length);

  /** 전날 알림 목록 (가까운 20개) */
  function alerts(data, now) {
    if (!data.set.alert) return [];
    const out = [];
    for (const { k, slots } of upcoming(data, keyOf(now))) {
      const d = parse(k);
      const at = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1, data.set.hour).getTime();
      if (at <= now.getTime()) continue;
      out.push({
        at,
        title: '내일 ' + slots.map(x => x[1]).join('·') + ' 일정이 있어요',
        text: slots.map(([, n, s]) => {
          const m = missing(s);
          return n + (s.place ? ' ' + s.place : '') + ' — ' + (m.length ? m.join(', ') + ' 없음' : '준비 완료');
        }).join('\n')
      });
      if (out.length === 20) break;
    }
    return out;
  }

  /** 최근에 쓴 장소 (많아야 5개) */
  function places(data) {
    const seen = [];
    for (const k of Object.keys(data.days).sort().reverse())
      for (const [s] of SLOTS) {
        const p = data.days[k][s] && data.days[k][s].place.trim();
        if (p && !seen.includes(p)) seen.push(p);
      }
    return seen.slice(0, 5);
  }

  const api = { SLOTS, ITEMS, DOW, key, keyOf, parse, validKey, diff, label, newSlot, missing, empty, normalize, upcoming, dayMissing, alerts, places };
  if (typeof module !== 'undefined') module.exports = api; else root.Plan = api;
})(this);
