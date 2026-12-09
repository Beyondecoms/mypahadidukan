// Rebuilds assets/delivery-pincodes.json, the list the product page's pincode
// check uses (snippets/delivery-pincode-check.liquid).
//
//   1. In the "Delivery Serviceable Pincodes" Google Sheet:
//      File > Download > Comma Separated Values (.csv).
//   2. node scripts/build-delivery-pincodes.js "path/to/downloaded.csv"
//   3. Commit the changed assets/delivery-pincodes.json.
//
// Only the first column (the pincode) is read; the other columns are ignored.
// The file format is described at the top of assets/delivery-pincode-check.js.

import { readFileSync, writeFileSync } from 'node:fs';

const csvPath = process.argv[2];
if (!csvPath) {
  console.error('Usage: node scripts/build-delivery-pincodes.js <sheet.csv>');
  process.exit(1);
}

const rows = readFileSync(csvPath, 'utf8').split(/\r?\n/).filter((line) => line.trim());
const firstCell = (row) => row.split(',')[0].trim().replace(/^"|"$/g, '');
const isPincode = (value) => /^[1-9]\d{5}$/.test(value);

// Skip a header row ("Delivery Pincodes") if there is one.
const dataRows = isPincode(firstCell(rows[0] ?? '')) ? rows : rows.slice(1);
const pincodes = new Set();
dataRows.forEach((row, index) => {
  const pincode = firstCell(row);
  if (!isPincode(pincode)) {
    console.error(`Line ${index + 1 + rows.length - dataRows.length}: "${pincode}" is not a 6-digit pincode`);
    process.exit(1);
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
console.log(`Wrote ${sorted.length} pincodes (${runs.length} runs) to assets/delivery-pincodes.json`);
