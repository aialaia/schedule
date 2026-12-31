const assert = require('assert');
const P = require('../app/src/main/assets/www/plan.js');
const d = P.empty();
d.days['2027-01-02'] = { night: { ...P.newSlot('용평'), gear: true }, am: { ...P.newSlot(), gear: true, wear: true, ticket: true } };
d.days['2026-12-30'] = { pm: P.newSlot('비발디') };

assert.deepStrictEqual(P.missing(d.days['2027-01-02'].night), ['옷', '표']);
assert.strictEqual(P.dayMissing(d.days['2027-01-02']), true);
assert.strictEqual(P.diff('2026-12-31', '2027-01-02'), 2);
assert.strictEqual(P.label('2027-01-02'), '1월 2일 (토)');

const up = P.upcoming(d, '2026-12-31');
assert.strictEqual(up.length, 1);
assert.deepStrictEqual(up[0].slots.map(x => x[1]), ['오전', '야간']);

const a = P.alerts(d, new Date(2026, 11, 31, 14));
assert.strictEqual(a.length, 1);
assert.strictEqual(a[0].at, new Date(2027, 0, 1, 20).getTime());
assert.strictEqual(a[0].title, '내일 오전·야간 일정이 있어요');
assert.strictEqual(a[0].text, '오전 — 준비 완료\n야간 용평 — 옷, 표 없음');
assert.strictEqual(P.alerts(d, new Date(2027, 0, 1, 20)).length, 0);
d.set.alert = false; assert.strictEqual(P.alerts(d, new Date(2026, 11, 31)).length, 0); d.set.alert = true;

assert.deepStrictEqual(P.places(d), ['용평', '비발디']);
assert.deepStrictEqual(P.normalize(JSON.parse(JSON.stringify(d))), d);
assert.strictEqual(P.normalize({ a: 1 }), null);
assert.strictEqual(P.normalize([]), null);
const n = P.normalize({ days: { '2027-02-30': { am: {} }, x: 1, '2027-02-01': { am: { gear: 'yes', place: 3 }, zz: {} } }, set: { hour: 99 } });
assert.deepStrictEqual(n.days, { '2027-02-01': { am: P.newSlot() } });
assert.strictEqual(n.set.hour, 20);
console.log('모든 테스트 통과');
