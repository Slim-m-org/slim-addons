export interface VisibilitySource {
  readonly hidden: boolean;
  addEventListener(type: 'visibilitychange', fn: () => void): void;
}

export interface YieldingSession {
  flushForYield(): void;
  resync(): void;
}

export interface YieldingNet {
  setYield(on: boolean): void;
}

// A hidden page cannot step the match, so it hands the host role on; coming back it only asks to be eligible again.
export function watchVisibility(doc: VisibilitySource, session: YieldingSession, net: YieldingNet): void {
  const apply = (): void => {
    if (doc.hidden) {
      session.flushForYield();
      net.setYield(true);
    } else {
      session.resync();
      net.setYield(false);
    }
  };
  doc.addEventListener('visibilitychange', apply);
  if (doc.hidden) apply();
}
