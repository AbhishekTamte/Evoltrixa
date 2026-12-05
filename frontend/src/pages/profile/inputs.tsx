import { useEffect, useState } from "react";
import type { Field } from "./model";

/** Comma or line separated list. Keeps what is being typed while reporting a clean array. */
export function ListInput({ value, onChange, lines, label }: { value: string[]; onChange(v: string[]): void; lines?: boolean; label: string }) {
  const parse = (raw: string) => raw.split(lines ? "\n" : ",").map((x) => x.trim()).filter(Boolean);
  const joined = value.join(lines ? "\n" : ", ");
  const [raw, setRaw] = useState(joined);
  useEffect(() => { setRaw((old) => (JSON.stringify(parse(old)) === JSON.stringify(value) ? old : joined)); }, [joined]);
  const change = (next: string) => { setRaw(next); onChange(parse(next)); };
  return lines
    ? <textarea aria-label={label} className="input min-h-24 py-2" value={raw} onChange={(e) => change(e.target.value)} />
    : <input aria-label={label} className="input" value={raw} onChange={(e) => change(e.target.value)} />;
}

export function EntryField({ field, value, onChange }: { field: Field; value: string | string[]; onChange(v: string | string[]): void }) {
  const wide = field.kind === "area" || field.kind === "lines";
  return (
    <label className={`block min-w-0 text-sm font-medium ${wide ? "sm:col-span-2" : ""}`}>{field.label}
      <div className="mt-1">
        {field.kind === "list" || field.kind === "lines"
          ? <ListInput label={field.label} lines={field.kind === "lines"} value={Array.isArray(value) ? value : []} onChange={onChange} />
          : field.kind === "area"
            ? <textarea className="input min-h-24 py-2" maxLength={field.max} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />
            : <input className="input" maxLength={field.max} value={String(value ?? "")} onChange={(e) => onChange(e.target.value)} />}
      </div>
    </label>
  );
}
