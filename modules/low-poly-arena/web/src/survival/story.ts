const SHOW_MS = 4000;
const FADE_MS = 500;
const queue: string[] = [];
let node: HTMLDivElement | null = null;
let busy = false;

function host(): HTMLDivElement {
  if (node) return node;
  const style = document.createElement('style');
  style.textContent = `.svt-story{position:absolute;left:50%;bottom:min(150px,22vh);transform:translateX(-50%);max-width:min(520px,80vw);text-align:center;font:500 15px system-ui,sans-serif;font-style:italic;letter-spacing:.03em;color:#eaf2ff;text-shadow:0 1px 3px #000,0 0 10px rgba(0,0,0,.8);opacity:0;transition:opacity ${FADE_MS}ms;pointer-events:none}@media(prefers-reduced-motion:reduce){.svt-story{transition:none}}`;
  document.head.appendChild(style);
  node = document.createElement('div');
  node.className = 'svt-story';
  node.dataset.slot = 'story';
  document.querySelector('.hud')?.appendChild(node) ?? document.body.appendChild(node);
  return node;
}

function next(): void {
  const text = queue.shift();
  if (text === undefined) {
    busy = false;
    return;
  }
  busy = true;
  const n = host();
  n.textContent = text;
  n.style.opacity = '1';
  window.setTimeout(() => {
    n.style.opacity = '0';
    window.setTimeout(next, FADE_MS + 100);
  }, SHOW_MS);
}

// One story line, small and low in the centre for four seconds; lines wait their turn and fade in and out.
export function storyLine(text: string): void {
  if (queue.includes(text)) return;
  queue.push(text);
  if (!busy) next();
}
