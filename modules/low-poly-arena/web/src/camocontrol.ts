import { camoById, CAREER_CAMOS, careerPoints } from './camo.ts';
import type { Career } from './career.ts';
import type { Renderer3D } from './render/scene3d.ts';
import type { Session } from './session.ts';
import { CamoMenu } from './ui/camomenu.ts';
import type { Ui } from './ui/ui.ts';

// Joins the camo menu, what is saved, the match and the gun in hand.
export class CamoControl {
  private readonly menu: CamoMenu;
  private held = -1;
  private seen = -1;
  private pointsNow = 0;

  constructor(
    ui: Ui,
    private readonly career: Career,
    private readonly session: () => Session,
    private readonly renderer: () => Renderer3D | null,
    private readonly notice: (text: string) => void,
    private readonly rnd: () => number,
  ) {
    this.menu = new CamoMenu({
      pick: (id) => {
        career.camos.pick(id, this.pointsNow);
        this.apply();
      },
      open: () => void this.open(),
    });
    ui.addPick(this.menu.root);
  }

  private async open(): Promise<void> {
    const got = await this.career.camos.open(Date.now(), this.rnd);
    if (got === 'offline') this.menu.told('The crate could not be opened. Try again in a moment.');
    else if (got === 'taken') this.menu.told('Today\'s crate was already opened on another device.');
    else {
      const name = camoById(got.won)?.name ?? '';
      this.menu.told(got.repeat ? `${name} again. The set is complete.` : `You got ${name}.`, got.won);
      this.apply();
    }
  }

  // Puts the saved pick on the gun in hand and tells the room, once it differs from what is shown.
  private apply(): void {
    const id = this.career.camos.effective(this.pointsNow);
    if (id === this.held && this.renderer()) return;
    this.session().setCamo(id);
    this.renderer()?.vm.setCamo(id);
    if (this.renderer()) this.held = id;
  }

  update(nowMs: number, visible: boolean, weapon: number): void {
    this.career.camos.ensure(nowMs);
    this.pointsNow = this.career.points();
    this.apply();
    const open = CAREER_CAMOS.filter((c) => c.need <= this.pointsNow).length;
    if (this.career.stats.synced && this.seen >= 0 && open > this.seen) this.notice(`New camo: ${CAREER_CAMOS[open - 1].name}`);
    if (this.career.stats.synced) this.seen = Math.max(this.seen, open);
    if (!visible) return;
    this.menu.update({ weapon, points: careerPoints(this.career.stats.lifetime()), save: this.career.camos.state, loaded: this.career.camos.loaded, nowMs: Date.now(), held: this.career.camos.effective(this.pointsNow) });
  }
}
