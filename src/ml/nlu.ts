// Runs Opeska's trained bill-understanding model on the phone, offline, in plain
// TypeScript (no ML library to download). Same maths as ml/train_nlu.py:
// character CNN + word hash embedding → 2 attention layers → a tag per word and
// a "shop talk" score. ~0.5 M numbers, a few milliseconds per sentence.
import { keyWords } from "../lib/kannada";
import { charIds, hashToken, MAX_CHARS, MAX_TOKENS, TAGS, tokenize, type Tag } from "./features";

interface TensorInfo { name: string; shape: number[]; dtype: "f32" | "i8"; offset: number; scale_offset?: number }
export interface Manifest {
  version: number;
  created: string;
  tags: string[];
  config: { d: number; char_d: number; conv: number; layers: number; heads: number; ff: number };
  max_tokens: number;
  metrics: Record<string, { span_f1: number; exact: number; talk_acc: number }>;
  tensors: TensorInfo[];
}

export interface Tagged {
  tokens: string[];
  tags: Tag[];
  /** probability of each word's tag */
  probs: number[];
  /** probability that the sentence is shop talk, not billing */
  talk: number;
  logits: Float32Array[];
  talkLogit: number;
}

type W = Map<string, Float32Array>;

export class NluModel {
  constructor(readonly manifest: Manifest, private w: W) {}

  static fromBuffers(manifest: Manifest, bin: ArrayBuffer): NluModel {
    const w: W = new Map();
    for (const t of manifest.tensors) {
      const size = t.shape.reduce((a, b) => a * b, 1);
      if (t.dtype === "f32") {
        w.set(t.name, new Float32Array(bin.slice(t.offset, t.offset + size * 4)));
      } else {
        const rows = t.shape[0];
        const per = size / rows;
        const q = new Int8Array(bin, t.offset, size);
        const scale = new Float32Array(bin.slice(t.scale_offset!, t.scale_offset! + rows * 4));
        const out = new Float32Array(size);
        for (let r = 0; r < rows; r++) for (let j = 0; j < per; j++) out[r * per + j] = q[r * per + j] * scale[r];
        w.set(t.name, out);
      }
    }
    return new NluModel(manifest, w);
  }

  private get(name: string): Float32Array {
    const t = this.w.get(name);
    if (!t) throw new Error(`model is missing ${name}`);
    return t;
  }

  /**
   * Tag a sentence. A long one (someone talking on and on, then an order) is read in overlapping
   * parts of MAX_TOKENS words; each word keeps the tag from the part where it stands furthest from a cut.
   */
  run(text: string): Tagged {
    const all = keyWords(text);
    if (all.length > MAX_TOKENS) return this.runLong(all);
    return this.runTokens(tokenize(text));
  }

  private runLong(tokens: string[]): Tagged {
    const step = MAX_TOKENS / 2;
    const out: Tagged = { tokens, tags: [], probs: [], talk: 1, logits: [], talkLogit: Infinity };
    const depth: number[] = tokens.map(() => -1);
    for (let from = 0; ; from += step) {
      const start = Math.min(from, tokens.length - MAX_TOKENS);
      const part = this.runTokens(tokens.slice(start, start + MAX_TOKENS));
      part.tags.forEach((tag, j) => {
        const i = start + j;
        const d = Math.min(i === j ? MAX_TOKENS : j, i === tokens.length - 1 - (MAX_TOKENS - 1 - j) ? MAX_TOKENS : MAX_TOKENS - 1 - j);
        if (d <= depth[i]) return;
        depth[i] = d;
        out.tags[i] = tag;
        out.probs[i] = part.probs[j];
        out.logits[i] = part.logits[j];
      });
      if (part.talk < out.talk) Object.assign(out, { talk: part.talk, talkLogit: part.talkLogit }); // an order anywhere makes it one
      if (start + MAX_TOKENS >= tokens.length) return out;
    }
  }

  runTokens(tokens: string[]): Tagged {
    const { d, char_d: cd, conv, layers, heads, ff } = this.manifest.config;
    const T = tokens.length;
    const K = TAGS.length;
    if (!T) return { tokens, tags: [], probs: [], talk: 1, logits: [], talkLogit: 0 };

    // word vectors: char-CNN (max over positions) ‖ hash embedding, + position
    const ce = this.get("char_emb.weight");
    const cw = this.get("char_conv.weight"); // [conv, cd, 3]
    const cb = this.get("char_conv.bias");
    const he = this.get("hash_emb.weight"); // [buckets, d - conv]
    const pe = this.get("pos.weight");
    const x: Float32Array[] = [];
    for (let t = 0; t < T; t++) {
      const ids = charIds(tokens[t]);
      const v = new Float32Array(d);
      for (let o = 0; o < conv; o++) {
        let best = -Infinity;
        for (let c = 0; c < MAX_CHARS; c++) {
          let s = cb[o];
          for (let k = 0; k < 3; k++) {
            const p = c + k - 1;
            if (p < 0 || p >= MAX_CHARS) continue;
            const e = ids[p] * cd;
            const wo = (o * cd) * 3 + k;
            for (let i = 0; i < cd; i++) s += cw[wo + i * 3] * ce[e + i];
          }
          if (s < 0) s = 0;
          if (s > best) best = s;
        }
        v[o] = best;
      }
      const h = hashToken(tokens[t]) * (d - conv);
      for (let j = 0; j < d - conv; j++) v[conv + j] = he[h + j];
      for (let j = 0; j < d; j++) v[j] += pe[t * d + j];
      x.push(v);
    }

    for (let l = 0; l < layers; l++) this.block(x, `blocks.${l}`, d, heads, ff);
    const xs = x.map((v) => layerNorm(v, this.get("norm.weight"), this.get("norm.bias")));

    const tw = this.get("tag_head.weight");
    const tb = this.get("tag_head.bias");
    const logits = xs.map((v) => linear(v, tw, tb, K));
    const pooled = new Float32Array(d);
    for (const v of xs) for (let j = 0; j < d; j++) pooled[j] += v[j] / T;
    const talkLogit = linear(pooled, this.get("talk_head.weight"), this.get("talk_head.bias"), 1)[0];

    const tags: Tag[] = [];
    const probs: number[] = [];
    for (const lg of logits) {
      const sm = softmax(lg);
      let bi = 0;
      for (let k = 1; k < K; k++) if (sm[k] > sm[bi]) bi = k;
      tags.push(TAGS[bi]);
      probs.push(sm[bi]);
    }
    return { tokens, tags, probs, talk: 1 / (1 + Math.exp(-talkLogit)), logits, talkLogit };
  }

  private block(x: Float32Array[], p: string, d: number, heads: number, ff: number) {
    const T = x.length;
    const dh = d / heads;
    const y = x.map((v) => layerNorm(v, this.get(`${p}.ln1.weight`), this.get(`${p}.ln1.bias`)));
    const q = y.map((v) => linear(v, this.get(`${p}.q.weight`), this.get(`${p}.q.bias`), d));
    const k = y.map((v) => linear(v, this.get(`${p}.k.weight`), this.get(`${p}.k.bias`), d));
    const vv = y.map((v) => linear(v, this.get(`${p}.v.weight`), this.get(`${p}.v.bias`), d));
    const scale = 1 / Math.sqrt(dh);
    for (let t = 0; t < T; t++) {
      const att = new Float32Array(d);
      for (let h = 0; h < heads; h++) {
        const s = new Float32Array(T);
        for (let u = 0; u < T; u++) {
          let dot = 0;
          for (let j = 0; j < dh; j++) dot += q[t][h * dh + j] * k[u][h * dh + j];
          s[u] = dot * scale;
        }
        const a = softmax(s);
        for (let u = 0; u < T; u++) for (let j = 0; j < dh; j++) att[h * dh + j] += a[u] * vv[u][h * dh + j];
      }
      const o = linear(att, this.get(`${p}.o.weight`), this.get(`${p}.o.bias`), d);
      for (let j = 0; j < d; j++) x[t][j] += o[j];
    }
    for (let t = 0; t < T; t++) {
      const z = layerNorm(x[t], this.get(`${p}.ln2.weight`), this.get(`${p}.ln2.bias`));
      const hdn = linear(z, this.get(`${p}.f1.weight`), this.get(`${p}.f1.bias`), ff);
      for (let j = 0; j < ff; j++) hdn[j] = gelu(hdn[j]);
      const o = linear(hdn, this.get(`${p}.f2.weight`), this.get(`${p}.f2.bias`), d);
      for (let j = 0; j < d; j++) x[t][j] += o[j];
    }
  }
}

function linear(v: Float32Array, w: Float32Array, b: Float32Array, out: number): Float32Array {
  const n = v.length;
  const r = new Float32Array(out);
  for (let o = 0; o < out; o++) {
    let s = b[o];
    const base = o * n;
    for (let i = 0; i < n; i++) s += w[base + i] * v[i];
    r[o] = s;
  }
  return r;
}

function layerNorm(v: Float32Array, g: Float32Array, b: Float32Array): Float32Array {
  const n = v.length;
  let mean = 0;
  for (let i = 0; i < n; i++) mean += v[i];
  mean /= n;
  let vr = 0;
  for (let i = 0; i < n; i++) vr += (v[i] - mean) ** 2;
  const inv = 1 / Math.sqrt(vr / n + 1e-5);
  const r = new Float32Array(n);
  for (let i = 0; i < n; i++) r[i] = (v[i] - mean) * inv * g[i] + b[i];
  return r;
}

function softmax(v: Float32Array): Float32Array {
  let m = -Infinity;
  for (const x of v) if (x > m) m = x;
  const r = new Float32Array(v.length);
  let s = 0;
  for (let i = 0; i < v.length; i++) s += r[i] = Math.exp(v[i] - m);
  for (let i = 0; i < v.length; i++) r[i] /= s;
  return r;
}

const GELU_C = Math.sqrt(2 / Math.PI);
const gelu = (x: number) => 0.5 * x * (1 + Math.tanh(GELU_C * (x + 0.044715 * x * x * x)));

// ── loading in the app (cached by the browser; the app works without it) ──
let model: NluModel | null = null;
let loading: Promise<NluModel | null> | null = null;

export function getModel(): NluModel | null {
  return model;
}

/** Use a model loaded some other way (tests, or a newer model). */
export function setModel(m: NluModel | null): void {
  model = m;
}

export function loadModel(base = "/models/"): Promise<NluModel | null> {
  if (model) return Promise.resolve(model);
  if (!loading) {
    loading = (async () => {
      try {
        const [m, b] = await Promise.all([fetch(base + "nlu.json"), fetch(base + "nlu.bin")]);
        if (!m.ok || !b.ok) return null;
        model = NluModel.fromBuffers((await m.json()) as Manifest, await b.arrayBuffer());
        return model;
      } catch {
        return null; // offline on first open or no model yet: the rules still work
      } finally {
        loading = null;
      }
    })();
  }
  return loading;
}
