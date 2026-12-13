// Rebuilds assets/delivery-pincodes.json, the list the product page's pincode
// check uses (snippets/delivery-pincode-check.liquid).
//
//   1. Export the pincode serviceability CSV from Shiprocket
//      (columns: pincode, district, state, serviceable, couriers, min_days,
//      max_days, recommended_days).
//   2. node scripts/build-delivery-pincodes.js "path/to/export.csv"
//   3. Commit the changed assets/delivery-pincodes.json.
//
// The pincode must be the first column, and the header must name the
// "serviceable", "min_days" and "max_days" columns. Rows marked serviceable
// "no" are left out. min_days and max_days are stored as Shiprocket gives
// them; the product page adds a day to both before showing them.
// The file format is described at the top of assets/delivery-pincode-check.js.

import { readFileSync, writeFileSync } from 'node:fs';

// One character per pincode picks its delivery days (see "days" below).
// Must match DAY_CODES in assets/delivery-pincode-check.js.
const DAY_CODES = '0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ';

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('Usage: node scripts/build-delivery-pincodes.js <export.csv>');
  process.exit(1);
}

const rows = readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((line) => line.trim());
const cells = (row) => row.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
const isPincode = (value) => /^[1-9]\d{5}$/.test(value);
const isDays = (value) => /^\d+$/.test(value);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

const header = cells(rows[0] ?? '').map((name) => name.toLowerCase());
const column = (name) => {
  const index = header.indexOf(name);
  if (index === -1) fail(`The first line must be a header with a "${name}" column (Shiprocket serviceability export).`);
  return index;
};
const serviceableColumn = column('serviceable');
const minDaysColumn = column('min_days');
const maxDaysColumn = column('max_days');

const daysByPincode = new Map();
let notServiceable = 0;
rows.slice(1).forEach((row, index) => {
  const line = index + 2;
  const values = cells(row);
  const pincode = values[0];
  if (!isPincode(pincode)) fail(`Line ${line}: "${pincode}" is not a 6-digit pincode`);

  const serviceable = (values[serviceableColumn] ?? '').toLowerCase();
  if (serviceable !== 'yes' && serviceable !== 'no') {
    fail(`Line ${line}: serviceable is "${serviceable}", expected yes or no`);
  }
  if (serviceable === 'no') {
    notServiceable++;
    return;
  }

  const minDays = values[minDaysColumn] ?? '';
  const maxDays = values[maxDaysColumn] ?? '';
  if (!isDays(minDays) || !isDays(maxDays) || Number(minDays) > Number(maxDays)) {
    fail(`Line ${line}: min_days "${minDays}" and max_days "${maxDays}" should be whole numbers, min no more than max`);
  }
  daysByPincode.set(Number(pincode), `${Number(minDays)}-${Number(maxDays)}`);
});

// Group consecutive pincodes into runs, then write each run as
// "<gap>" or "<gap>-<extra>" in base 36 (see assets/delivery-pincode-check.js).
const sorted = [...daysByPincode.keys()].sort((a, b) => a - b);
const runs = [];
for (const pincode of sorted) {
  const last = runs[runs.length - 1];
  if (last && pincode === last.end + 1) last.end = pincode;
  else runs.push({ start: pincode, end: pincode });
}

let previousEnd = 0;
const ranges = runs
  .map(({ start, end }) => {
    const gap = (start - previousEnd).toString(36);
    previousEnd = end;
    return end > start ? `${gap}-${(end - start).toString(36)}` : gap;
  })
  .join(',');

// Each distinct min-max pair becomes one entry of "days", most common first,
// and each pincode gets the DAY_CODES character for its entry.
const pairCounts = new Map();
for (const pair of daysByPincode.values()) pairCounts.set(pair, (pairCounts.get(pair) ?? 0) + 1);
const pairs = [...pairCounts.keys()].sort((a, b) => pairCounts.get(b) - pairCounts.get(a));
if (pairs.length > DAY_CODES.length) {
  fail(`${pairs.length} different min/max day pairs; the format holds at most ${DAY_CODES.length}`);
}
const pairCode = new Map(pairs.map((pair, index) => [pair, DAY_CODES[index]]));

const output = {
  updated: new Date().toISOString().slice(0, 10),
  count: sorted.length,
  ranges,
  days: pairs.map((pair) => pair.split('-').map(Number)),
  dayCodes: sorted.map((pincode) => pairCode.get(daysByPincode.get(pincode))).join(''),
};
writeFileSync(new URL('../assets/delivery-pincodes.json', import.meta.url), JSON.stringify(output) + '\n');
console.log(
  `Wrote ${sorted.length} pincodes (${runs.length} runs, ${pairs.length} min/max day pairs) to ` +
    `assets/delivery-pincodes.json; skipped ${notServiceable} marked not serviceable`
);
