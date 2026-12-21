import { BALLOT_MS, samePlan, type BallotMsg, type Plan } from '../ballot.ts';
import { MODES } from '../modes.ts';
import { LEVEL_LABELS } from '../botlevel.ts';

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export const MODE_TITLES: Record<number, string> = { 0: 'Free for all', 1: 'Arms race', 2: 'Long Night', 3: 'Team deathmatch', 4: 'Bomb 5v5' };
export const MAP_TITLES = ['Arena', 'Pine Ridge', 'Brine Works', 'Frostline Station', 'Tramway Square', 'Quarry Gate', 'Kestrel Junction'];
const BOT_WORDS = ['no bots', 'bots when alone', 'bots in empty spots'];

// Says only what would change, beyond the mode and the map.
export function planWords(p: Plan, now: Plan): string {
  const bits = [`${MODE_TITLES[p.mode]} on ${MAP_TITLES[p.map]}`];
  const noBots = MODES[p.mode]?.noBots === true;
  if (!noBots && p.bots !== now.bots) bits.push(BOT_WORDS[p.bots]);
  if (!noBots && p.bots !== 0 && p.level !== now.level) bits.push(`${LEVEL_LABELS[p.level].toLowerCase()} bots`);
  return bits.join(', ');
}

export interface VoteView { ballot: BallotMsg | null; leftMs: number; mySlot: number; name: string; now: Plan }

export const VOTE_CSS = `
#vote{width:min(340px,calc(100vw - 44px));padding:12px 14px;pointer-events:auto;z-index:6;cursor:default}
#vote p{margin:0;font-size:var(--fs-caption);color:var(--muted)}
#vote b{display:block;margin:2px 0 8px;font-size:var(--fs-ui);font-weight:600;overflow-wrap:anywhere}
#vote .row{display:flex;gap:8px;align-items:center}
#vote .row button{flex:1}
#vote .row[hidden]{display:none}
#vote .row+p{margin-top:8px}
#vote .ui-btn--primary kbd{color:inherit;background:transparent;border-color:currentColor}
#card #vote{width:auto;flex:none;margin:12px 0;background:var(--surface-raised)}
#vote .row kbd{margin-right:6px;min-width:18px;padding:0 5px}
#vote .time{height:3px;margin-top:10px;border-radius:2px;background:var(--line);overflow:hidden}
#vote .time i{display:block;height:100%;background:var(--accent)}
`;

// The vote on what to play next. It shows over the game and over the menu alike, and Y or N answers it without leaving the fight.
export class VoteHud {
  readonly root = el('div', 'panel hidden');
  private readonly who = el('p');
  private readonly what = el('b');
  private readonly buttons = el('div', 'row');
  private readonly count = el('p');
  private readonly bar = el('i');
  private asked: BallotMsg | null = null;
  private answered = -1;

  constructor(private readonly onVote: (id: number, yes: boolean) => void, private readonly tell: (text: string) => void) {
    this.root.id = 'vote';
    this.root.setAttribute('role', 'status');
    for (const [key, word, yes] of [['Y', 'Yes', true], ['N', 'No', false]] as const) {
      const b = el('button', yes ? 'ui-btn ui-btn--primary ui-btn--sm' : 'ui-btn ui-btn--sm');
      b.type = 'button';
      b.append(el('kbd', '', key), word);
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.answer(yes);
      });
      this.buttons.append(b);
    }
    const time = el('div', 'time');
    time.append(this.bar);
    this.root.append(this.who, this.what, this.buttons, this.count, time);
    this.root.addEventListener('click', (e) => e.stopPropagation());
    window.addEventListener('keydown', (e) => {
      if (e.repeat || e.altKey || e.ctrlKey || e.metaKey || this.buttons.hidden || !this.asked) return;
      if (e.code === 'KeyY' || e.code === 'KeyN') this.answer(e.code === 'KeyY');
    });
  }

  private answer(yes: boolean): void {
    if (!this.asked) return;
    this.answered = this.asked.id;
    this.onVote(this.asked.id, yes);
    this.buttons.hidden = true;
  }

  update(v: VoteView): void {
    const b = v.ballot;
    if (!b) {
      if (this.asked) this.tell(samePlan(this.asked.plan, v.now) ? `Now playing ${planWords(v.now, v.now)}` : 'The vote did not pass. The match goes on.');
      this.asked = null;
      // A new host counts its votes from the start again, so an old number must not look answered.
      this.answered = -1;
      this.root.classList.add('hidden');
      return;
    }
    this.asked = b;
    this.root.classList.remove('hidden');
    const said = b.yes.includes(v.mySlot) || b.no.includes(v.mySlot) || this.answered === b.id;
    this.set(this.who, b.by === v.mySlot ? 'You suggested' : `${v.name} suggests`);
    this.set(this.what, planWords(b.plan, v.now));
    this.buttons.hidden = said;
    this.set(this.count, `${b.yes.length} yes, ${b.no.length} no${said ? '. Waiting for the others.' : ''}`);
    this.bar.style.width = `${Math.max(0, Math.min(100, (v.leftMs / BALLOT_MS) * 100))}%`;
  }

  private set(e: HTMLElement, text: string): void {
    if (e.textContent !== text) e.textContent = text;
  }
}
