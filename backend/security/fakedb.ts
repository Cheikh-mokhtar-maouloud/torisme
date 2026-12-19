/**
 * In-memory stand-in for MongoDB used by the security tests: Mongoose models keep their schemas,
 * casting and validation, but reads and writes go to plain arrays (matched with the `mingo` query engine).
 * Only what the API routes use is implemented.
 */
import mongoose from "mongoose";
import { Query as Mingo } from "mingo";

export const store: Record<string, any[]> = {};
// Simulated network round-trip to the database (ms), so concurrent requests interleave as in production
const LATENCY = Number(process.env.DB_LATENCY_MS ?? 0);
const wait = () => (LATENCY ? new Promise((r) => setTimeout(r, LATENCY * (0.5 + Math.random()))) : Promise.resolve());
const col = (m: any) => (store[m.modelName] ??= []);
const plain = (d: any) => JSON.parse(JSON.stringify(d));

// Operators the in-memory matcher cannot evaluate are dropped ($text, $near)
function clean(filter: any): any {
  if (!filter || typeof filter !== "object") return filter;
  const out: any = Array.isArray(filter) ? [] : {};
  for (const [k, v] of Object.entries(filter)) {
    if (k === "$text") continue;
    if (v && typeof v === "object" && "$near" in (v as any)) continue;
    out[k] = v instanceof mongoose.Types.ObjectId ? String(v) : v instanceof Date ? v.toISOString() : clean(v);
  }
  return out;
}
const match = (m: any, filter: any) => {
  // cast the filter through the schema exactly like Mongoose does against a real database ("false" → false, ids…)
  const casted = new (mongoose as any).Query({}, {}, m, m.collection).cast(m, clean(filter ?? {}));
  const q = new Mingo(plain(casted));
  return col(m).filter((d) => q.test(d));
};

function projection(docs: any[], select?: string) {
  if (!select) return docs;
  const fields = select.split(/\s+/).filter(Boolean);
  const excl = fields.filter((f) => f.startsWith("-")).map((f) => f.slice(1));
  const incl = fields.filter((f) => !f.startsWith("-") && !f.startsWith("+"));
  return docs.map((d) => {
    let o = { ...d };
    if (incl.length) o = Object.fromEntries(Object.entries(o).filter(([k]) => k === "_id" || incl.includes(k)));
    for (const e of excl) {
      const [a, b] = e.split(".");
      if (b && o[a]) o[a] = { ...o[a], [b]: undefined };
      else delete o[a];
    }
    return o;
  });
}

class FakeQuery {
  private _skip = 0;
  private _limit = 0;
  private _select?: string;
  private _withHidden = false;
  constructor(private m: any, private filter: any, private one: boolean) {}
  skip(n: number) { this._skip = n; return this; }
  limit(n: number) { this._limit = n; return this; }
  sort() { return this; }
  private _populate: { path: string; match?: any }[] = [];
  populate(spec: any) { this._populate.push(typeof spec === "string" ? { path: spec } : spec); return this; }
  private fill(docs: any[]) {
    for (const { path, match: m } of this._populate) {
      const [a, b] = path.split(".");
      const sp: any = b ? this.m.schema.path(a)?.schema?.path(b) : this.m.schema.path(a);
      const ref = sp?.options?.ref;
      if (!ref) continue;
      const target = mongoose.model(ref);
      const test = m ? new Mingo(m) : null;
      // like Mongoose: a linked record that fails the match becomes null
      const lookup = (id: any) => {
        const found = col(target).find((x) => x._id === String(id));
        return found && (!test || test.test(found)) ? found : null;
      };
      for (const d of docs) {
        if (b && Array.isArray(d[a])) d[a] = d[a].map((x: any) => ({ ...x, [b]: lookup(x[b]) }));
        else if (!b && d[a]) d[a] = lookup(d[a]);
      }
    }
    return docs;
  }
  select(s: string) {
    if (s.includes("+")) this._withHidden = true;
    this._select = s.replace(/\+\S+/g, "").trim() || undefined;
    return this;
  }
  private rows() {
    let r = match(this.m, this.filter).slice(this._skip);
    if (this._limit) r = r.slice(0, this._limit);
    // fields marked select:false in the schema are hidden unless "+field" was asked
    const hidden = Object.entries(this.m.schema.paths).filter(([, p]: any) => p.options?.select === false).map(([k]) => k);
    r = r.map((d) => { const o = { ...d }; if (!this._withHidden) hidden.forEach((h) => delete o[h]); return o; });
    return this.fill(projection(r, this._select));
  }
  async lean() {
    await wait();
    const r = this.rows();
    return Promise.resolve(this.one ? r[0] ?? null : r);
  }
  then(res: any, rej: any) {
    return wait().then(() => {
      const r = this.rows().map((d) => this.m.hydrate(d));
      return this.one ? r[0] ?? null : r;
    }).then(res, rej);
  }
}

export function installFakeDb() {
  const M: any = mongoose.Model;
  (mongoose as any).connect = async () => mongoose;
  M.find = function (f: any) { return new FakeQuery(this, f, false); };
  M.findOne = function (f: any) { return new FakeQuery(this, f, true); };
  M.findById = function (id: any) { return new FakeQuery(this, { _id: String(id) }, true); };
  M.countDocuments = async function (f: any) { await wait(); return match(this, f).length; };
  M.aggregate = async function () { return []; };
  M.create = async function (data: any) {
    const doc = new this(data);
    await doc.validate();
    await wait();
    col(this).push(plain(doc.toObject()));
    return doc;
  };
  M.insertMany = async function (docs: any[]) { return Promise.all(docs.map((d) => this.create(d))); };
  const applyUpdate = (d: any, u: any) => {
    for (const [k, v] of Object.entries(u)) {
      if (k === "$inc") for (const [p, n] of Object.entries(v as any)) setDeep(d, p, (getDeep(d, p) ?? 0) + (n as number));
      else if (k === "$set") for (const [p, n] of Object.entries(v as any)) setDeep(d, p, n);
      else if (!k.startsWith("$")) setDeep(d, k, v);
    }
  };
  M.updateOne = async function (f: any, u: any) {
    const d = match(this, f)[0];
    if (d) applyUpdate(d, plain(u));
    return { matchedCount: d ? 1 : 0 };
  };
  M.findByIdAndUpdate = function (id: any, u: any) {
    const d = col(this).find((x) => x._id === String(id));
    if (d) {
      // cast through the schema like Mongoose does (unknown fields dropped)
      const casted = plain(new this({ ...d, ...plain(u) }).toObject());
      Object.assign(d, casted);
    }
    return new FakeQuery(this, { _id: String(id) }, true);
  };
  M.deleteMany = async function (f: any) {
    await wait();
    const c = col(this);
    const hit = new Set(match(this, f).map((d) => d._id));
    store[this.modelName] = c.filter((d) => !hit.has(d._id));
    return { deletedCount: hit.size };
  };
  M.deleteOne = async function (f: any) {
    const d = match(this, f)[0];
    if (d) store[this.modelName] = col(this).filter((x) => x !== d);
    return { deletedCount: d ? 1 : 0 };
  };
  M.updateMany = async function (f: any, u: any) {
    const ds = match(this, f);
    for (const d of ds) applyUpdate(d, plain(u));
    return { matchedCount: ds.length };
  };
  M.findByIdAndDelete = async function (id: any) {
    const c = col(this);
    const i = c.findIndex((x) => x._id === String(id));
    return i >= 0 ? c.splice(i, 1)[0] : null;
  };
  M.prototype.save = async function () {
    // like Mongoose: fields that were not loaded (select:false) are neither validated nor overwritten
    const hidden = Object.entries((this.constructor as any).schema.paths).filter(([, p]: any) => p.options?.select === false).map(([k]) => k);
    const c = col(this.constructor);
    const o = plain(this.toObject());
    const i = c.findIndex((x) => x._id === o._id);
    void i;
    await this.validate(undefined, { pathsToSkip: i >= 0 ? hidden : [] });
    await wait();
    const j = c.findIndex((x) => x._id === o._id);
    if (j >= 0) {
      const cur = c[j];
      // like Mongoose's $push for modified arrays: items added concurrently are all kept
      for (const [k, v] of Object.entries(o)) {
        if (Array.isArray(v) && Array.isArray(cur[k]) && (this as any).isModified?.(k)) {
          const seen = new Set(cur[k].map((x: any) => JSON.stringify(x)));
          o[k] = [...cur[k], ...v.filter((x: any) => !seen.has(JSON.stringify(x)))];
        }
      }
      c[j] = { ...cur, ...o };
    } else c.push(o);
    return this;
  };
}

const getDeep = (o: any, p: string) => p.split(".").reduce((v, k) => v?.[k], o);
function setDeep(o: any, p: string, v: any) {
  const ks = p.split(".");
  ks.slice(0, -1).forEach((k) => (o = o[k] ??= {}));
  o[ks[ks.length - 1]] = v;
}
