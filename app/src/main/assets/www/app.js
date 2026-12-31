(function () {
  'use strict';
  const P = window.Plan, N = window.Android, $ = id => document.getElementById(id);
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const today = () => P.keyOf(new Date());

  let data = P.empty(), broken = false, tab = 'cal', open = null, restore = null, up = null;
  let shown = today(), t = P.parse(shown), ym = [t.getFullYear(), t.getMonth() + 1];

  /* ---------- 저장 ---------- */
  function load() {
    const raw = N ? N.load() : (localStorage.getItem('schedule') || '');
    if (!raw) return;
    try { data = P.normalize(JSON.parse(raw)); } catch (e) { data = null; }
    // 읽지 못한 파일은 덮어쓰지 않아요
    if (!data) { data = P.empty(); broken = true; }
  }
  let timer = 0;
  function alarms() { if (N) N.setAlerts(JSON.stringify(P.alerts(data, new Date()))); }
  function save() {
    if (broken) return toast('저장된 파일을 읽지 못해서 저장을 멈췄어요');
    const s = JSON.stringify(data);
    if (N) { if (!N.save(s)) return toast('저장하지 못했어요. 저장 공간을 확인해 주세요'); }
    else localStorage.setItem('schedule', s);
    clearTimeout(timer); timer = setTimeout(alarms, 400);
  }

  let tt = 0;
  function toast(m) { const e = $('toast'); e.textContent = m; e.classList.add('show'); clearTimeout(tt); tt = setTimeout(() => e.classList.remove('show'), 2600); }

  /* ---------- 달력 ---------- */
  const SCENE = '<svg aria-hidden="true" viewBox="0 0 360 170" preserveAspectRatio="xMidYMax slice"><circle cx="296" cy="84" r="17" fill="#ffd98a"/>'
    + '<path d="M-10 170L88 78L142 128L212 66L300 142L370 104V170Z" fill="#9cc6e3"/>'
    + '<path d="M212 66L187 88L200 95L211 87L224 97L239 89ZM88 78L68 97L80 102L89 94L99 102L109 97Z" fill="#fff"/>'
    + '<path d="M-10 170V148C60 122 120 160 195 144C260 130 310 142 370 132V170Z" fill="#fff"/>'
    + '<path d="M30 150L40 122L50 150ZM50 152L57 132L64 152ZM312 145L322 117L332 145ZM296 146L303 127L310 146Z" fill="#4f8a78"/>'
    + '<g fill="#fff"><circle cx="24" cy="92" r="3"/><circle cx="150" cy="84" r="2.5"/><circle cx="256" cy="76" r="2.5"/><circle cx="338" cy="80" r="3"/><circle cx="126" cy="104" r="2.5"/></g></svg>';
  function calendar() {
    const [y, m] = ym, first = new Date(y, m - 1, 1).getDay(), last = new Date(y, m, 0).getDate(), now = today();
    const next = P.upcoming(data, now)[0], left = next ? P.diff(now, next.k) : 0;
    let h = '<div class="hero">' + SCENE + '<div class="mon"><h1><small>' + y + '년</small>' + m + '월</h1><button class="td" data-a="today">오늘</button>'
      + '<button data-a="mon" data-v="-1" aria-label="이전 달">‹</button><button data-a="mon" data-v="1" aria-label="다음 달">›</button></div>'
      + '<p>' + (next ? (left ? '다음 일정까지 ' + left + '일' : '오늘 일정이 있어요') : '') + '</p></div><div class="grid">';
    P.DOW.forEach((d, i) => { h += '<div class="dow' + (i === 0 ? ' sun' : i === 6 ? ' sat' : '') + '">' + d + '</div>'; });
    for (let i = 0; i < first; i++) h += '<div class="day"></div>';
    for (let d = 1; d <= last; d++) {
      const k = P.key(y, m, d), day = data.days[k] || {}, w = (first + d - 1) % 7;
      const on = P.SLOTS.filter(([s]) => day[s]), warn = k >= now && P.dayMissing(day);
      h += '<button class="day' + (k === now ? ' today' : k < now ? ' past' : '') + '" data-a="day" data-v="' + k + '" aria-label="'
        + P.label(k) + (on.length ? ' ' + on.map(x => x[1]).join(', ') : '') + (warn ? ', 준비물 부족' : '') + '"><b class="' + (w === 0 ? 'sun' : w === 6 ? 'sat' : '') + '">' + d + '</b>'
        + on.map(([s, n]) => '<span class="bar ' + s + '">' + n + '</span>').join('') + '</button>';
    }
    h += '</div>';
    return h + '<h2>가장 가까운 일정</h2>' + (next ? card(next, now) : '<div class="empty">날짜를 누르면 일정을 넣을 수 있어요</div>');
  }

  function card(x, now) {
    const n = P.diff(now, x.k);
    return '<button class="card" data-a="day" data-v="' + x.k + '"><span class="top"><span>' + P.label(x.k) + '</span><span class="dday">' + (n ? 'D-' + n : '오늘') + '</span></span>'
      + x.slots.map(([s, name, o]) => {
        const m = P.missing(o);
        return '<span class="line"><span class="tag ' + s + '">' + name + '</span><span>' + (o.place ? esc(o.place) + ' · ' : '')
          + (m.length ? '<span class="not">' + m.join(', ') + ' 없음</span>' : '<span class="okt">준비 완료</span>')
          + (o.memo ? '<small>' + esc(o.memo) + '</small>' : '') + '</span></span>';
      }).join('') + '</button>';
  }

  function list() {
    const now = today(), l = P.upcoming(data, now);
    return '<h1>다가오는 일정</h1>' + (l.length ? l.map(x => card(x, now)).join('') : '<div class="empty">다가오는 일정이 없어요.<br>달력에서 날짜를 눌러 넣어 보세요.</div>');
  }

  /* ---------- 설정 ---------- */
  function upText() {
    if (!up) return '';
    return ({ has: '새 버전 ' + esc(up.v || '') + ' 이 있어요', latest: '가장 새 버전이에요', offline: '확인하지 못했어요. 인터넷 연결을 봐 주세요',
      down: '받는 중이에요… ' + (up.p || 0) + '%', confirm: '휴대폰의 설치 창에서 업데이트를 눌러 주세요', cancel: '설치를 취소했어요',
      fail: '업데이트하지 못했어요. 다시 눌러 주세요', denied: '이 앱의 설치 허용을 켜야 업데이트할 수 있어요', check: '확인하는 중이에요…' })[up.st] || '';
  }
  const canInstall = () => up && ['has', 'cancel', 'fail', 'denied'].includes(up.st);
  function settings() {
    const s = data.set;
    let hours = '';
    for (let i = 6; i <= 23; i++) hours += '<option value="' + i + '"' + (s.hour === i ? ' selected' : '') + '>' + (i < 12 ? '오전 ' + i : '오후 ' + (i === 12 ? 12 : i - 12)) + '시</option>';
    return '<h1>설정</h1><h2>알림</h2><button class="row" role="switch" data-a="alert" aria-checked="' + s.alert + '"><span>전날 미리 알려주기</span><span class="sw"></span></button>'
      + (s.alert ? '<label class="row"><span>알림 시각</span><select id="hour">' + hours + '</select></label>' : '')
      + (s.alert && N && !N.notifAllowed() ? '<p class="note not">휴대폰에서 알림이 꺼져 있어요.</p><button class="btn" data-a="noti">알림 허용하기</button>' : '')
      + '<h2>백업</h2><p class="note">일정은 이 휴대폰에만 있어요. 앱을 지우거나 휴대폰을 바꾸기 전에 백업해 주세요.</p>'
      + '<button class="btn" data-a="bk">휴대폰에 백업 저장</button><input type="email" id="mail" aria-label="백업 받을 이메일" placeholder="백업 받을 이메일" value="' + esc(s.mail) + '">'
      + '<button class="btn" data-a="mail">이메일로 백업 보내기</button><button class="btn" data-a="open">백업 불러오기</button>'
      + '<h2>앱 버전</h2><p class="note">지금 버전 ' + (N ? esc(N.version()) : '미리보기') + '</p><p class="note" id="ups">' + upText() + '</p>'
      + '<button class="btn" data-a="' + (canInstall() ? 'inst' : 'chk') + '">' + (canInstall() ? '지금 업데이트' : '새 버전 확인') + '</button>';
  }

  /* ---------- 날짜 창 ---------- */
  function sheet() {
    const e = $('sheet');
    e.hidden = !open && !restore;
    if (restore) {
      e.innerHTML = '<div class="panel" role="dialog" aria-modal="true"><div class="ph"><h1>백업을 불러올까요?</h1></div><p>백업에 있는 일정 ' + Object.keys(restore.days).length
        + '일치로 바뀌고, 지금 휴대폰에 있는 일정 ' + Object.keys(data.days).length + '일치는 사라져요.</p><button class="btn" data-a="rok">불러오기</button><button class="btn" data-a="close">취소</button></div>';
      return;
    }
    if (!open) { e.innerHTML = ''; return; }
    const day = data.days[open] || {}, ps = P.places(data), old = e.querySelector('.panel'), y = old ? old.scrollTop : 0;
    e.innerHTML = '<div class="panel" role="dialog" aria-modal="true"><div class="ph"><h1>' + P.label(open) + '</h1><button data-a="close">닫기</button></div>'
      + P.SLOTS.map(([s, n]) => {
        const o = day[s];
        let h = '<section class="slot s-' + s + (o ? ' on' : '') + '"><button class="sh" data-a="slot" data-v="' + s + '" aria-pressed="' + !!o + '"><i>' + (o ? '✓' : '') + '</i><span>' + n + '</span>' + (o ? '' : '<small>눌러서 체크</small>') + '</button>';
        if (o) {
          h += '<div class="sb"><div class="its">' + P.ITEMS.map(([k, name]) => '<button class="it" data-a="item" data-s="' + s + '" data-v="' + k + '" aria-pressed="' + o[k] + '"><b>' + name + '</b>' + (o[k] ? '✓ 있음' : '없음') + '</button>').join('') + '</div>'
            + '<input type="text" maxlength="40" data-f="place" data-s="' + s + '" aria-label="' + n + ' 장소" placeholder="장소" value="' + esc(o.place) + '">'
            + (!o.place && ps.length ? '<div class="chips">' + ps.map(p => '<button data-a="place" data-s="' + s + '" data-v="' + esc(p) + '">' + esc(p) + '</button>').join('') + '</div>' : '')
            + '<textarea maxlength="500" data-f="memo" data-s="' + s + '" aria-label="' + n + ' 메모" placeholder="메모">' + esc(o.memo) + '</textarea></div>';
        }
        return h + '</section>';
      }).join('') + '</div>';
    e.querySelector('.panel').scrollTop = y;
  }

  function render() {
    $('view').innerHTML = (broken ? '<div class="bad">저장된 일정을 읽지 못했어요. 원래 파일은 그대로 두었어요. 설정에서 백업을 불러오면 다시 쓸 수 있어요.</div>' : '')
      + (tab !== 'set' && up && up.st === 'has' ? '<button class="btn" style="margin:0 0 12px" data-a="tab" data-v="set">새 버전이 나왔어요 · 업데이트</button>' : '')
      + ({ cal: calendar, list, set: settings })[tab]();
    $('nav').innerHTML = [['cal', '달력'], ['list', '다가오는 일정'], ['set', '설정']].map(([k, n]) => '<button data-a="tab" data-v="' + k + '"' + (tab === k ? ' aria-current="page"' : '') + '>' + n + '</button>').join('');
  }

  /* ---------- 누르기 ---------- */
  function close() { open = null; restore = null; sheet(); render(); }
  const undo = {}; // 실수로 체크를 풀어도 창을 닫기 전이면 다시 누를 때 내용이 돌아와요
  const file = () => '스케줄_백업_' + today() + '.json';
  const act = {
    tab(v) { tab = v; render(); scrollTo(0, 0); },
    today() { const d = new Date(); ym = [d.getFullYear(), d.getMonth() + 1]; render(); },
    mon(v) { const d = new Date(ym[0], ym[1] - 1 + Number(v), 1); ym = [d.getFullYear(), d.getMonth() + 1]; render(); document.querySelector('.grid').classList.add(v > 0 ? 'next' : 'prev'); },
    day(v) { for (const k in undo) delete undo[k]; open = v; sheet(); },
    close,
    slot(s) {
      const day = data.days[open] || (data.days[open] = {});
      if (day[s]) { undo[s] = day[s]; delete day[s]; if (!Object.keys(day).length) delete data.days[open]; }
      else {
        const other = P.SLOTS.map(([k]) => day[k]).find(o => o && o.place);
        day[s] = undo[s] || P.newSlot(other && other.place);
        if (N && data.set.alert && !data.set.asked && !N.notifAllowed()) { data.set.asked = true; N.askNotif(); }
      }
      save(); sheet();
    },
    item(k, b) { const o = data.days[open][b.dataset.s]; o[k] = !o[k]; save(); sheet(); },
    place(p, b) { data.days[open][b.dataset.s].place = p; save(); sheet(); },
    alert() { data.set.alert = !data.set.alert; save(); render(); if (N && data.set.alert && !N.notifAllowed()) N.askNotif(); },
    noti() { N.askNotif(); },
    bk() { N ? N.saveFile(file(), JSON.stringify(data)) : toast('휴대폰 앱에서 쓸 수 있어요'); },
    mail() { N ? N.mailBackup(data.set.mail.trim(), file(), JSON.stringify(data)) : toast('휴대폰 앱에서 쓸 수 있어요'); },
    open() { N ? N.openFile() : toast('휴대폰 앱에서 쓸 수 있어요'); },
    rok() { data = restore; broken = false; save(); close(); toast('일정을 불러왔어요'); },
    chk() { if (!N) return toast('휴대폰 앱에서 쓸 수 있어요'); up = { st: 'check' }; render(); N.checkUpdate(); },
    inst() { N.installUpdate(); }
  };
  document.addEventListener('click', e => {
    if (e.target.id === 'sheet') return close();
    const b = e.target.closest('[data-a]');
    if (b) act[b.dataset.a](b.dataset.v, b);
  });
  // 달력을 옆으로 밀기: 오른쪽 → 이전 달, 왼쪽 → 다음 달
  let from = null;
  const view = $('view');
  view.addEventListener('touchstart', e => { from = tab === 'cal' && e.touches.length === 1 ? [e.touches[0].clientX, e.touches[0].clientY] : null; }, { passive: true });
  view.addEventListener('touchcancel', () => { from = null; });
  view.addEventListener('touchend', e => {
    if (!from) return;
    const x = e.changedTouches[0].clientX - from[0], y = e.changedTouches[0].clientY - from[1];
    from = null;
    if (Math.abs(x) >= 50 && Math.abs(x) > Math.abs(y) * 1.5) act.mon(x > 0 ? -1 : 1);
  });
  document.addEventListener('input', e => {
    const x = e.target;
    if (x.dataset.f) { data.days[open][x.dataset.s][x.dataset.f] = x.value; save(); }
    else if (x.id === 'mail') { data.set.mail = x.value; save(); }
    else if (x.id === 'hour') { data.set.hour = Number(x.value); save(); }
  });

  /* ---------- 휴대폰과 주고받기 ---------- */
  window.onBack = () => {
    if (open || restore) { close(); return true; }
    if (tab !== 'cal') { act.tab('cal'); return true; }
    return false;
  };
  window.__native = (ev, json) => {
    const r = JSON.parse(json);
    if (ev === 'resume') { if (shown !== today()) { shown = today(); act.today(); } else if (tab === 'set' && document.activeElement.id !== 'mail') render(); alarms(); }
    else if (ev === 'notif') { if (tab === 'set') render(); if (!r.ok) toast('알림이 꺼져 있어요. 휴대폰 설정에서 켤 수 있어요'); }
    else if (ev === 'saved') toast(r.ok ? '백업을 저장했어요' : r.msg);
    else if (ev === 'mail') toast(r.msg);
    else if (ev === 'opened') {
      if (!r.ok) return toast(r.msg);
      let d = null; try { d = P.normalize(JSON.parse(r.text)); } catch (e) { /* 아래에서 안내 */ }
      if (!d) return toast('스케줄 백업 파일이 아니에요');
      open = null; restore = d; sheet();
    } else if (ev === 'update') {
      const was = up && up.st; up = r;
      if (r.st === 'down' && was === 'down' && $('ups')) $('ups').textContent = upText();
      else if (document.activeElement.id !== 'mail') render();
    }
  };

  load(); render(); alarms();
  if (N) N.checkUpdate();
})();
