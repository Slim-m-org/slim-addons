import test from 'node:test';
import assert from 'node:assert/strict';
import { SHOTGUN, SMG } from '../src/combat.ts';
import { GRENADE_KILL } from '../src/grenades.ts';
import { SPECS } from '../src/weapons/specs.ts';
import {
  ATTACK, attackersIn, beepGap, blastAt, CHARGE_MS, DEFUSE_MS, DEFUSE_PAY, FREEZE_MS, HALF_ROUNDS, KIT_DEFUSE_MS, MAX_MONEY, OT_HALF, OT_MONEY, START_STREAK, PLANT_PAY, PLANTED_LOSS_PAY, ROUND_MS, START_MONEY, WIN_ROUNDS, DEFEND, defuseMs, END_BLAST, END_DEFUSE, END_TIME, END_WIPE, halfOf, isOvertime, killPay, lossPay,
  matchWinner, roundOutcome, sidesChange, sideOf, startMoney, winPay, addMoney, type RoundView,
} from '../src/bomb/rules.ts';

const view = (o: Partial<RoundView>): RoundView => ({ attackersAlive: 5, defendersAlive: 5, planted: false, blown: false, defused: false, timeUp: false, ...o });

test('team 0 attacks the first half and defends the second', () => {
  for (const r of [1, 6, 12]) assert.equal(attackersIn(r), 0, `round ${r}`);
  for (const r of [13, 20, 24]) assert.equal(attackersIn(r), 1, `round ${r}`);
  assert.equal(sideOf(0, 1), ATTACK);
  assert.equal(sideOf(1, 1), DEFEND);
  assert.equal(sideOf(0, 13), DEFEND);
});

test('sides change at the half and at every overtime half, and only then', () => {
  const swaps = Array.from({ length: 36 }, (_, i) => i + 1).filter(sidesChange);
  assert.deepEqual(swaps, [1, 13, 25, 28, 31, 34]);
  assert.deepEqual([24, 25, 27, 28, 30, 31].map(halfOf), [1, 2, 2, 3, 3, 4]);
});

test('money starts at 800 in regulation and 10000 in overtime', () => {
  assert.equal(startMoney(1), 800);
  assert.equal(startMoney(13), 800);
  assert.equal(startMoney(25), 10000);
  assert.equal(isOvertime(24), false);
  assert.equal(isOvertime(25), true);
});

test('thirteen rounds win regulation; a 12-12 tie goes to overtime, first to four of six, again until somebody wins', () => {
  assert.equal(matchWinner([13, 0]), 0);
  assert.equal(matchWinner([11, 13]), 1);
  assert.equal(matchWinner([12, 12]), -1);
  assert.equal(matchWinner([13, 12]), -1);
  assert.equal(matchWinner([15, 14]), -1);
  assert.equal(matchWinner([16, 14]), 0);
  assert.equal(matchWinner([13, 16]), 1);
  assert.equal(matchWinner([15, 15]), -1);
  assert.equal(matchWinner([18, 18]), -1);
  assert.equal(matchWinner([19, 17]), 0);
});

test('round outcomes: wipes, the charge, and the clock', () => {
  assert.equal(roundOutcome(view({})), null);
  assert.deepEqual(roundOutcome(view({ defendersAlive: 0 })), { side: ATTACK, why: END_WIPE });
  assert.deepEqual(roundOutcome(view({ attackersAlive: 0 })), { side: DEFEND, why: END_WIPE });
  assert.equal(roundOutcome(view({ attackersAlive: 0, planted: true })), null, 'a planted charge keeps the round going');
  assert.deepEqual(roundOutcome(view({ timeUp: true })), { side: DEFEND, why: END_TIME });
  assert.equal(roundOutcome(view({ timeUp: true, planted: true })), null, 'the round clock stops counting once the charge is down');
  assert.deepEqual(roundOutcome(view({ planted: true, blown: true, defendersAlive: 0 })), { side: ATTACK, why: END_BLAST });
  assert.deepEqual(roundOutcome(view({ planted: true, defused: true })), { side: DEFEND, why: END_DEFUSE });
});

test('pay: wins by how, losses growing with the streak and capped', () => {
  assert.equal(winPay(END_WIPE), 3250);
  assert.equal(winPay(END_TIME), 3250);
  assert.equal(winPay(END_BLAST), 3500);
  assert.equal(winPay(END_DEFUSE), 3500);
  assert.deepEqual([0, 1, 2, 3, 4, 5, 9].map(lossPay), [1400, 1900, 2400, 2900, 3400, 3400, 3400]);
  assert.equal(addMoney(15500, 3000), 16000);
  assert.equal(addMoney(100, -500), 0);
  assert.equal(MAX_MONEY, 16000);
});

test('a kill pays by the class of the weapon, found through the registry', () => {
  const pay = (cls: string): number[] => SPECS.flatMap((s, i) => (s.cls === cls && s.killPay === undefined ? [killPay(i)] : []));
  assert.ok(pay('knife').length > 0 && pay('knife').every((v) => v === 1500), 'knives pay 1500');
  assert.ok(pay('shotgun').length > 0 && pay('shotgun').every((v) => v === 900), 'shotguns pay 900');
  assert.ok(pay('sniper').length > 0 && pay('sniper').every((v) => v === 100), 'the bolt sniper pays 100');
  assert.equal(killPay(SMG), 600);
  for (const cls of ['rifle', 'carbine', 'pistol', 'revolver', 'marksman', 'lmg', 'chaingun', 'crossbow', 'energy', 'heavy']) {
    assert.ok(pay(cls).length > 0 && pay(cls).every((v) => v === 300), `${cls} pays 300`);
  }
  assert.equal(killPay(GRENADE_KILL), 300);
});

test('the auto shotgun pays less than the pump, by a field on its spec', () => {
  const cinder = SPECS.findIndex((x) => x.killPay !== undefined);
  assert.ok(cinder >= 0, 'a spec carries an override');
  assert.equal(SPECS[cinder].cls, 'shotgun');
  assert.equal(killPay(cinder), 600);
  assert.equal(killPay(SHOTGUN), 900);
});

test('the round, charge, defuse and freeze clocks are the competitive ones', () => {
  assert.deepEqual([ROUND_MS, CHARGE_MS, DEFUSE_MS, KIT_DEFUSE_MS, FREEZE_MS], [115000, 40000, 10000, 5000, 15000]);
  assert.deepEqual([START_MONEY, OT_MONEY, PLANT_PAY, DEFUSE_PAY, PLANTED_LOSS_PAY], [800, 10000, 300, 300, 800]);
  assert.deepEqual([WIN_ROUNDS, HALF_ROUNDS, OT_HALF], [13, 12, 3]);
});

test('both teams start a half one loss in, so the first loss pays the second level', () => {
  assert.equal(START_STREAK, 1);
  assert.equal(lossPay(START_STREAK), 1900);
});

test('a charge beeps slower when the fuse is long and quicker as it runs down', () => {
  assert.equal(beepGap(CHARGE_MS), 900);
  assert.ok(beepGap(20000) < beepGap(30000) && beepGap(5000) < beepGap(20000));
  assert.equal(beepGap(0), 150);
});

test('defusing takes ten seconds, five with a kit; the blast fades to nothing at twenty metres', () => {
  assert.equal(defuseMs(false), 10000);
  assert.equal(defuseMs(true), 5000);
  assert.equal(blastAt(0), 450);
  assert.equal(blastAt(10), 113);
  assert.equal(blastAt(20), 0);
  assert.ok(blastAt(5) > 200, 'standing on the charge is fatal');
});
