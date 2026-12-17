// How long the graphics card spends on a frame, where the browser lets a page ask; results arrive a few frames late.
interface TimerExt { TIME_ELAPSED_EXT: number; GPU_DISJOINT_EXT: number }

const MAX_PENDING = 6;

export class GpuTimer {
  private readonly ext: TimerExt | null;
  private readonly pending: WebGLQuery[] = [];
  private open = false;
  // The newest finished frame's time in milliseconds, or null while nothing has been measured.
  last: number | null = null;

  constructor(private readonly gl: WebGL2RenderingContext) {
    this.ext = gl.getExtension('EXT_disjoint_timer_query_webgl2') as TimerExt | null;
  }

  begin(): void {
    if (!this.ext || this.pending.length >= MAX_PENDING) return;
    const q = this.gl.createQuery();
    this.gl.beginQuery(this.ext.TIME_ELAPSED_EXT, q);
    this.pending.push(q);
    this.open = true;
  }

  end(): void {
    if (!this.ext || !this.open) return;
    this.open = false;
    this.gl.endQuery(this.ext.TIME_ELAPSED_EXT);
    this.collect(this.ext);
  }

  private collect(ext: TimerExt): void {
    const { gl } = this;
    while (this.pending.length && !(this.open && this.pending.length === 1)) {
      const q = this.pending[0];
      if (!gl.getQueryParameter(q, gl.QUERY_RESULT_AVAILABLE)) break;
      this.pending.shift();
      if (!gl.getParameter(ext.GPU_DISJOINT_EXT)) this.last = (gl.getQueryParameter(q, gl.QUERY_RESULT) as number) / 1e6;
      gl.deleteQuery(q);
    }
  }
}
