// 伏せ検知のロジック（React やセンサーに依存しない純粋なクラス。単体テストしやすい）。

export type Orientation = 'faceDown' | 'faceUp';

export interface FaceDownOptions {
  downThreshold: number;
  upThreshold: number;
  holdMs: number;
}

/**
 * 加速度の z（伏せ方向が正になるよう符号をそろえた値）を入れていくと、
 * 状態が「一定時間続いて確定した」ときだけ変化を返す。
 *
 * - z > downThreshold が holdMs 続いたら 'faceDown'
 * - z < upThreshold が holdMs 続いたら 'faceUp'
 * - その間の値では状態を変えない（小さな揺れで切り替わらない）
 */
export class FaceDownDetector {
  private stable: Orientation = 'faceUp';
  private candidate: Orientation | null = null;
  private candidateSince = 0;

  constructor(private readonly opts: FaceDownOptions) {}

  get current(): Orientation {
    return this.stable;
  }

  reset(initial: Orientation = 'faceUp') {
    this.stable = initial;
    this.candidate = null;
  }

  /** @returns 状態が確定して変わったときだけ新しい状態、それ以外は null */
  update(zSigned: number, nowMs: number): Orientation | null {
    let observed: Orientation | null = null;
    if (zSigned > this.opts.downThreshold) observed = 'faceDown';
    else if (zSigned < this.opts.upThreshold) observed = 'faceUp';

    if (observed === null || observed === this.stable) {
      // 中間の値、または今の状態と同じ → 候補を取り消す
      this.candidate = null;
      return null;
    }
    if (this.candidate !== observed) {
      this.candidate = observed;
      this.candidateSince = nowMs;
      return null;
    }
    if (nowMs - this.candidateSince >= this.opts.holdMs) {
      this.stable = observed;
      this.candidate = null;
      return observed;
    }
    return null;
  }
}
