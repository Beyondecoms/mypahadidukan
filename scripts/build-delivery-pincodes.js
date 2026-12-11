// Rebuilds assets/delivery-pincodes.json, the list the product page's pincode
// check uses (snippets/delivery-pincode-check.liquid).
//
//   1. Export the pincode serviceability CSV from Shiprocket
//      (columns: pincode, district, state, serviceable, ...).
//   2. node scripts/build-delivery-pincodes.js "path/to/export.csv"
//   3. Commit the changed assets/delivery-pincodes.json.
//
// The pincode must be the first column. If the header has a "serviceable"
// column, only rows marked "yes" are kept; other columns are ignored. A CSV
// with no "serviceable" column (a plain list of pincodes) keeps every row.
// The file format is described at the top of assets/delivery-pincode-check.js.

import { readFileSync, writeFileSync } from 'node:fs';

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('Usage: node scripts/build-delivery-pincodes.js <export.csv>');
  process.exit(1);
}

const rows = readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((line) => line.trim());
const cells = (row) => row.split(',').map((cell) => cell.trim().replace(/^"|"$/g, ''));
const isPincode = (value) => /^[1-9]\d{5}$/.test(value);
const fail = (message) => {
  console.error(message);
  process.exit(1);
};

// Skip a header row if there is one, and find its "serviceable" column.
const hasHeader = !isPincode(cells(rows[0] ?? '')[0]);
const header = hasHeader ? cells(rows[0]).map((name) => name.toLowerCase()) : [];
const serviceableColumn = header.indexOf('serviceable');
const dataRows = hasHeader ? rows.slice(1) : rows;

const pincodes = new Set();
let notServiceable = 0;
dataRows.forEach((row, index) => {
  const line = index + 1 + (hasHeader ? 1 : 0);
  const values = cells(row);
  const pincode = values[0];
  if (!isPincode(pincode)) fail(`Line ${line}: "${pincode}" is not a 6-digit pincode`);

  if (serviceableColumn !== -1) {
    const serviceable = (values[serviceableColumn] ?? '').toLowerCase();
    if (serviceable !== 'yes' && serviceable !== 'no') {
      fail(`Line ${line}: serviceable is "${serviceable}", expected yes or no`);
    }
    if (serviceable === 'no') {
      notServiceable++;
      return;
    }
  }
  pincodes.add(Number(pincode));
});

// Group consecutive pincodes into runs, then write each run as
// "<gap>" or "<gap>-<extra>" in base 36 (see assets/delivery-pincode-check.js).
const sorted = [...pincodes].sort((a, b) => a - b);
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

const output = {
  updated: new Date().toISOString().slice(0, 10),
  count: sorted.length,
  ranges,
};
writeFileSync(new URL('../assets/delivery-pincodes.json', import.meta.url), JSON.stringify(output) + '\n');
console.log(
  `Wrote ${sorted.length} pincodes (${runs.length} runs) to assets/delivery-pincodes.json` +
    (serviceableColumn !== -1 ? `; skipped ${notServiceable} marked not serviceable` : '')
);
