// Track geometry and car movement. The car is driven by fraction of lap (0 to 1).
export const CHECKPOINTS = 7;
const TRACK = 'M 58 150 C 18 118 28 44 108 38 C 158 35 168 74 200 72 C 240 70 246 22 298 28 C 346 34 352 104 320 132 C 292 158 246 150 216 168 C 186 186 112 186 58 150 Z';
const SVGNS = 'http://www.w3.org/2000/svg';
const reduced = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export class TrackView {
  private readonly base: SVGPathElement;
  private readonly trail: SVGPathElement;
  private readonly car: SVGGElement;
  private readonly checks: SVGGElement;
  private readonly total: number;
  private frac = 0;

  constructor(svg: SVGSVGElement) {
    const kerbRed = this.add(svg, 'path', { d: TRACK, fill: 'none', stroke: '#e10600', 'stroke-width': 30, 'stroke-dasharray': '7 7', 'stroke-linejoin': 'round' }) as SVGPathElement;
    const kerbWhite = this.add(svg, 'path', { d: TRACK, fill: 'none', stroke: '#f4f4f2', 'stroke-width': 30, 'stroke-dasharray': '7 7', 'stroke-dashoffset': 7, 'stroke-linejoin': 'round' }) as SVGPathElement;
    void kerbWhite;
    this.base = this.add(svg, 'path', { d: TRACK, fill: 'none', stroke: '#17171b', 'stroke-width': 22, 'stroke-linejoin': 'round' }) as SVGPathElement;
    this.add(svg, 'path', { d: TRACK, fill: 'none', stroke: '#2b2b33', 'stroke-width': 1.5, 'stroke-dasharray': '4 6' });
    this.trail = this.add(svg, 'path', { d: TRACK, fill: 'none', stroke: '#e10600', 'stroke-width': 3, 'stroke-linecap': 'round', opacity: 0.55 }) as SVGPathElement;
    void kerbRed;
    this.checks = this.add(svg, 'g', {}) as SVGGElement;
    this.car = this.add(svg, 'g', {}) as SVGGElement;
    this.car.innerHTML = `<rect x="-5" y="-9" width="10" height="18" rx="2" fill="#f4f4f2"/>
      <rect x="-9" y="-10" width="18" height="3" fill="#e10600"/><rect x="-9" y="7" width="18" height="3" fill="#e10600"/>
      <circle cx="0" cy="-3" r="2" fill="#0b0b0d"/>`;
    this.total = this.base.getTotalLength();
    this.drawCheckpoints();
    this.place(0);
  }

  private add(parent: SVGElement, tag: string, attrs: Record<string, string | number>): SVGElement {
    const el = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, String(v));
    parent.appendChild(el);
    return el;
  }

  private point(f: number): { x: number; y: number; angle: number } {
    const clamped = Math.min(Math.max(f, 0), 1);
    const l = clamped * this.total;
    const p = this.base.getPointAtLength(l);
    const ahead = this.base.getPointAtLength(Math.min(l + 1, this.total));
    const behind = this.base.getPointAtLength(Math.max(l - 1, 0));
    const angle = (Math.atan2(ahead.y - behind.y, ahead.x - behind.x) * 180) / Math.PI;
    return { x: p.x, y: p.y, angle };
  }

  private drawCheckpoints(): void {
    for (let k = 0; k < CHECKPOINTS; k++) {
      const { x, y, angle } = this.point((k + 1) / CHECKPOINTS);
      const g = this.add(this.checks, 'g', { class: 'check', transform: `translate(${x} ${y}) rotate(${angle + 90})` });
      this.add(g, 'rect', { x: -12, y: -1.5, width: 24, height: 3, fill: '#f4f4f2', class: 'bar' });
      this.add(g, 'circle', { r: 5, class: 'dot' });
      this.add(g, 'circle', { r: 10, class: 'ring' });
    }
  }

  // Marks checkpoints done (index < completed) and current (index === completed).
  updateCheckpoints(completed: number): void {
    const groups = this.checks.querySelectorAll('g.check');
    groups.forEach((g, i) => {
      g.classList.toggle('done', i < completed);
      g.classList.toggle('current', i === completed && completed < CHECKPOINTS);
    });
  }

  place(f: number): void {
    const { x, y, angle } = this.point(f);
    this.car.setAttribute('transform', `translate(${x} ${y}) rotate(${angle + 90})`);
    const len = Math.min(Math.max(f, 0), 1) * this.total;
    this.trail.style.strokeDasharray = `${len} ${this.total}`;
    this.frac = f;
  }

  animateTo(target: number, ms: number): Promise<void> {
    const from = this.frac;
    if (ms <= 0 || reduced()) {
      this.place(target);
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      const start = performance.now();
      const step = (now: number) => {
        const t = Math.min((now - start) / ms, 1);
        this.place(from + (target - from) * ease(t));
        if (t < 1) requestAnimationFrame(step);
        else resolve();
      };
      requestAnimationFrame(step);
    });
  }
}
