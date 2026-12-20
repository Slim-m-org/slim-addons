import { padNav } from './padnav.ts';

const make = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = ''): HTMLElementTagNameMap[K] => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  return e;
};

export type Page = 'home' | 'settings' | 'game' | 'board' | 'camo' | 'controls';

export interface MenuParts {
  play: HTMLButtonElement;
  who: HTMLElement;
  perks: HTMLElement;
  ask: HTMLElement;
  modes: HTMLElement;
  maps: HTMLElement;
  gameRest: HTMLElement[];
  settings: HTMLElement;
  board: HTMLElement;
  camo: HTMLElement;
  controls: HTMLElement;
  leave: () => void;
}

const MATCH_SETUP = 'Match setup';
const TITLES: Record<Exclude<Page, 'home'>, string> = { settings: 'Settings', game: MATCH_SETUP, board: 'Leaderboard', camo: 'Camo', controls: 'Controls' };

// The two menus of the game: the main menu before a match, and the short pause menu in one. Each opens its parts as a page of their own.
export class Menu {
  readonly root = make('div', 'menu');
  private readonly home = make('div', 'menuhome');
  private readonly pages = new Map<Page, HTMLElement>();
  private readonly pause = make('div', 'menulist');
  private readonly tabs = make('div', 'menutabs');
  private readonly game: HTMLElement;
  private readonly picks = make('div', 'menupicks');
  private readonly pageHead = make('div', 'pagehead');
  private readonly pageTitle = make('h2');
  private page: Page = 'home';
  private main = true;
  // Somebody in a match asked for the main menu, which stays up until the menu is closed.
  private asked = false;

  constructor(private readonly p: MenuParts) {
    this.game = make('div', 'menupage');
    this.game.append(...p.gameRest);
    const back = make('button', 'ui-btn ui-btn--sm', 'Back');
    back.type = 'button';
    back.addEventListener('click', () => this.show('home'));
    this.pageHead.append(back, this.pageTitle);
    for (const [name, body] of [['settings', p.settings], ['board', p.board], ['camo', p.camo], ['controls', p.controls]] as const) this.pages.set(name, body);
    this.pages.set('game', this.game);
    const tab = (page: Exclude<Page, 'home'>, text: string): HTMLButtonElement => {
      const b = make('button', 'ui-btn', text);
      b.type = 'button';
      b.addEventListener('click', () => this.show(page));
      return b;
    };
    this.tabs.append(tab('game', MATCH_SETUP), tab('settings', 'Settings'), tab('board', 'Leaderboard'), tab('camo', 'Camo'), tab('controls', 'Controls'));
    const toMain = make('button', 'ui-btn', 'Return to main menu');
    toMain.type = 'button';
    toMain.addEventListener('click', () => {
      this.setKind(true);
      this.asked = true;
    });
    const leave = make('button', 'ui-btn', 'Quit game');
    leave.type = 'button';
    leave.addEventListener('click', p.leave);
    this.pause.append(tab('settings', 'Settings'), toMain, leave);
    this.root.append(this.home, this.pageHead);
    this.root.addEventListener('keydown', (e) => {
      if (e.key !== 'Escape' || this.page === 'home') return;
      e.stopPropagation();
      this.show('home');
    });
    padNav(this.root, () => (this.page === 'home' ? null : () => this.show('home')));
    this.layout();
  }

  // Before a match the main menu, in a match the pause menu.
  setKind(main: boolean, fresh = false): void {
    if (fresh) this.asked = false;
    if (this.main === main || this.asked) return;
    this.main = main;
    this.show('home');
  }

  get current(): Page {
    return this.page;
  }

  show(page: Page): void {
    this.page = page;
    this.layout();
    const first = this.root.querySelector<HTMLElement>(page === 'home' ? '.menuhome .ui-btn--primary, .menuhome button' : '.pagehead button');
    first?.focus({ preventScroll: true });
  }

  private layout(): void {
    const home = this.page === 'home';
    this.root.classList.toggle('pausehome', home && !this.main);
    this.home.hidden = !home;
    this.pageHead.hidden = home;
    for (const [name, body] of this.pages) body.hidden = name !== this.page;
    this.root.querySelectorAll('.menupage-host').forEach((n) => n.remove());
    if (!home) {
      this.pageTitle.textContent = TITLES[this.page as Exclude<Page, 'home'>];
      this.pageHead.after(this.pages.get(this.page) as HTMLElement);
      if (this.page === 'game') this.game.prepend(this.p.ask, this.p.modes, this.p.maps);
      return;
    }
    for (const body of this.pages.values()) body.remove();
    this.home.textContent = '';
    if (this.main) this.home.append(this.p.play, this.picks, this.p.who, this.tabs);
    else this.home.append(this.p.play, this.pause, this.p.perks, this.p.who);
    if (this.main) this.picks.append(this.p.ask, this.p.modes, this.p.maps);
  }
}
