// German medicine packs: PZN barcode (Code 39) and securPharm Data Matrix (GS1 or IFA/PPN).
// No imports: scripts/check-pzn.mjs runs this file with node.

export interface Pack {
  pzn: string;
  expires_on?: string;
}

/** PZN8 check digit; a remainder of 10 never matches. */
const valid = (pzn: string) =>
  [...pzn.slice(0, 7)].reduce((sum, d, i) => sum + Number(d) * (i + 1), 0) % 11 === Number(pzn[7]);

/** YYMMDD -> ISO date; day 00 = last day of the month; "" if it is no date. */
function isoDate(yymmdd: string): string {
  const [, y, m, d] = /^(\d\d)(\d\d)(\d\d)$/.exec(yymmdd)?.map(Number) ?? [];
  if (!(m >= 1 && m <= 12)) return "";
  const last = new Date(Date.UTC(2000 + y, m, 0)).getUTCDate();
  if (d > last) return "";
  return new Date(Date.UTC(2000 + y, m - 1, d || last)).toISOString().slice(0, 10);
}

/** GS1 element string (plain, or "(01)..(17).."): AI -> value. Fixed lengths for GTIN and dates,
 *  every other element runs to the next separator: lot and serial may contain "01" or "17". */
function gs1(s: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (s.startsWith("(")) {
    for (const [, ai, value] of s.matchAll(/\((\d\d)\)(.*?)(?=\(\d\d\)|\x1d|$)/g)) out[ai] = value;
    return out;
  }
  for (let i = 0; i < s.length;) {
    const ai = s.slice(i, i + 2);
    const fixed = ai === "01" ? 14 : ai === "17" || ai === "11" ? 6 : 0;
    const gs = s.indexOf("\x1d", i);
    const end = fixed ? i + 2 + fixed : gs < 0 ? s.length : gs;
    out[ai] = s.slice(i + 2, end);
    i = s[end] === "\x1d" ? end + 1 : end;
  }
  return out;
}

/** The PZN (and expiry date) of a scanned medicine code, else null. */
export function parsePack(raw: string): Pack | null {
  const s = raw.trim().replace(/^\]d2/, "").replace(/^\x1d/, "");
  let pzn: string | undefined;
  let date: string | undefined;
  if (/^-\d{8}$/.test(s)) pzn = s.slice(1);
  else if (/^(01|\()/.test(s)) {
    const el = gs1(s);
    pzn = /^04150(\d{8})\d$/.exec(el["01"] ?? "")?.[1];
    date = el["17"];
  } else {
    // IFA/PPN: "[)>" RS "06" GS fields ... RS EOT; the header may be missing.
    // No "$" after the PPN: scanners typing as a keyboard may drop the separators.
    const fields = s.replace(/^\[\)>\x1e?(06)?\x1d?/, "").split(/[\x1d\x1e\x04]/);
    for (const f of fields) {
      pzn ??= /^9N11(\d{8})\d\d/.exec(f)?.[1];
      date ??= /^D(\d{6})$/.exec(f)?.[1];
    }
  }
  if (!pzn || !valid(pzn)) return null;
  const expires_on = isoDate(date ?? "");
  return expires_on ? { pzn, expires_on } : { pzn };
}
