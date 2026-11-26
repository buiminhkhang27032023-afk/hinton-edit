// JSON Patch (RFC 6902) tối giản cho EditPlan — dùng chung logic với engine/plan.py
export type Op = { op: "add" | "remove" | "replace" | "test" | "move" | "copy"; path: string; value?: any; from?: string };

const parse = (p: string) => (p === "" ? [] : p.slice(1).split("/").map((s) => s.replace(/~1/g, "/").replace(/~0/g, "~")));
const get = (doc: any, parts: string[]) => parts.reduce((c, k) => (Array.isArray(c) ? c[+k] : c[k]), doc);

export function applyPatch<T>(doc: T, ops: Op[]): T {
  let d: any = structuredClone(doc);
  for (const op of ops) {
    const parts = parse(op.path);
    const parent = get(d, parts.slice(0, -1));
    const key = parts[parts.length - 1];
    if (op.op === "add" || op.op === "replace") {
      const v = structuredClone(op.value);
      if (Array.isArray(parent)) {
        if (key === "-") parent.push(v);
        else if (op.op === "add") parent.splice(+key, 0, v);
        else parent[+key] = v;
      } else parent[key] = v;
    } else if (op.op === "remove") {
      if (Array.isArray(parent)) parent.splice(+key, 1); else delete parent[key];
    } else if (op.op === "move" || op.op === "copy") {
      const fp = parse(op.from!);
      const v = structuredClone(get(d, fp));
      if (op.op === "move") { const pp = get(d, fp.slice(0, -1)); Array.isArray(pp) ? pp.splice(+fp[fp.length - 1], 1) : delete pp[fp[fp.length - 1]]; }
      d = applyPatch(d, [{ op: "add", path: op.path, value: v }]);
    }
  }
  return d;
}

/** Áp lần lượt, bỏ qua thay đổi lỗi (dùng khi hoàn tác 1 thay đổi giữa danh sách) */
export function replay<T>(base: T, changes: { ops: Op[] }[]): T {
  let d = base;
  for (const c of changes) { try { d = applyPatch(d, c.ops); } catch { /* bỏ qua */ } }
  return d;
}
