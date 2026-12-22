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

// ---- 伏せの設定（キャリブレーション） ----

export interface CalibrationOptions {
  /** 測定ボタンを押した時の表向きの z。同じ向きのままでは保存しない。 */
  faceUpZ?: number;
  /** 「伏せている」とみなす |z| の下限 [g] */
  minAbsZ: number;
  /** 静止とみなす z のばらつき（最大−最小）の上限 [g] */
  maxSpread: number;
  /** 静止した伏せがこの時間続いたら測定を終える [ms] */
  holdMs: number;
}

/**
 * 伏せたときの z（生の値、符号そのまま）を測る。
 * |z| が minAbsZ 以上・同じ符号・ばらつき maxSpread 以下の状態が holdMs 続いたら、その平均を返す。
 * 条件が崩れたら（持ち上げた、揺れた、机が傾いている）その時点から測り直す。
 */
export class FaceDownCalibrator {
  private samples: number[] = [];
  private since = 0;
  private min = Infinity;
  private max = -Infinity;

  constructor(private readonly opts: CalibrationOptions) {}

  reset() {
    this.samples = [];
    this.min = Infinity;
    this.max = -Infinity;
  }

  /** 測定の進み具合（0〜1、表示用） */
  progress(nowMs: number): number {
    if (this.samples.length === 0) return 0;
    return Math.min(1, (nowMs - this.since) / this.opts.holdMs);
  }

  /** @returns 測定が終わったら伏せたときの z（平均）、まだなら null */
  update(z: number, nowMs: number): number | null {
    if (!Number.isFinite(z) || Math.abs(z) < this.opts.minAbsZ
      || (this.opts.faceUpZ !== undefined && Math.sign(z) === Math.sign(this.opts.faceUpZ))) {
      this.reset();
      return null;
    }
    const sameSign = this.samples.length === 0 || Math.sign(z) === Math.sign(this.samples[0]!);
    const min = Math.min(this.min, z);
    const max = Math.max(this.max, z);
    if (!sameSign || max - min > this.opts.maxSpread) {
      // 揺れた・向きが変わった → この値から測り直す
      this.reset();
    }
    if (this.samples.length === 0) this.since = nowMs;
    this.samples.push(z);
    this.min = Math.min(this.min, z);
    this.max = Math.max(this.max, z);

    if (nowMs - this.since >= this.opts.holdMs) {
      const mean = this.samples.reduce((a, b) => a + b, 0) / this.samples.length;
      this.reset();
      return mean;
    }
    return null;
  }
}

/**
 * 伏せの設定で測った z から、伏せ判定に使う符号としきい値を決める。
 * - zSign は測った z の符号
 * - downThreshold は「既定値」と「実測 |z| × downRatio」の小さいほう（少し傾いた机でも伏せと判定できるように）
 * - 未設定（null）なら既定の符号・しきい値のまま
 */
export function faceDownParams(
  calibratedZ: number | null,
  base: { downThreshold: number; upThreshold: number; defaultZSign: 1 | -1 },
  downRatio: number,
): { zSign: 1 | -1; downThreshold: number; upThreshold: number } {
  if (calibratedZ === null || !Number.isFinite(calibratedZ) || calibratedZ === 0) {
    return { zSign: base.defaultZSign, downThreshold: base.downThreshold, upThreshold: base.upThreshold };
  }
  const downThreshold = Math.min(base.downThreshold, Math.abs(calibratedZ) * downRatio);
  return {
    zSign: calibratedZ > 0 ? 1 : -1,
    downThreshold,
    // 表向きのしきい値は伏せのしきい値より必ず下にする（ヒステリシスを保つ）
    upThreshold: Math.min(base.upThreshold, downThreshold - 0.1),
  };
}
