/** 临界阻尼弹簧：歌词滚动的「电影感」来自它，而不是 CSS transition。 */
export class Spring {
  value: number;
  target: number;
  velocity = 0;
  stiffness: number;
  damping: number;
  precision: number;

  constructor(initial = 0, stiffness = 120, damping = 22, precision = 0.001) {
    this.value = initial;
    this.target = initial;
    this.stiffness = stiffness;
    this.damping = damping;
    this.precision = precision;
  }

  step(dt: number): number {
    // 固定上限，避免切后台回来后 dt 巨大导致弹飞
    const h = Math.min(1 / 30, Math.max(1 / 240, dt));
    const force = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
    this.velocity += force * h;
    this.value += this.velocity * h;
    if (Math.abs(this.value - this.target) < this.precision && Math.abs(this.velocity) < this.precision) {
      this.value = this.target;
      this.velocity = 0;
    }
    return this.value;
  }

  /** 直接落位（切歌、跳转时避免长距离滑动）。 */
  snap(value: number): void {
    this.value = value;
    this.target = value;
    this.velocity = 0;
  }
}
