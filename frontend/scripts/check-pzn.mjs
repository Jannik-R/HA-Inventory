// Unit check of the medicine code parser (node strips the types; runs in CI via `npm run test:unit`).
// The Data Matrix strings are what zxing-wasm returns for such symbols.
import assert from "node:assert/strict";
import { parsePack } from "../src/pzn.ts";

const pzn = "12345678";
const full = (expires_on) => ({ pzn, expires_on });
const cases = [
  ["-12345678", { pzn }],
  ["-12345679", null], // wrong check digit
  ["12345678", null], // bare digits stay an EAN
  ["01041501234567821715010110ABC1234567\x1d21123456789012", full("2015-01-01")],
  ["010415012345678210AB17\x1d210117\x1d17280200", full("2028-02-29")], // lot with "17", day 00
  ["]d201041501234567821728133121X", { pzn }], // invalid date
  ["(01)04150123456782(17)150101(10)ABC1234567(21)123456789012", full("2015-01-01")],
  ["01040060400530261715010110A", null], // a food GTIN
  ["[)>\x1e06\x1d9N111234567842\x1d1TAB12\x1dD260131\x1dS12345\x1e\x04", full("2026-01-31")],
  ["9N111234567842\x1dD260200", full("2026-02-28")],
  ["[)>069N1112345678421TAB12D260131S12345", { pzn }], // separators dropped by a keyboard scanner
  ["4006040053026", null],
  ["PTRY:4006040053026:2027-01-31", null],
];
for (const [raw, want] of cases) assert.deepEqual(parsePack(raw), want, JSON.stringify(raw));
console.log("pzn ok");
