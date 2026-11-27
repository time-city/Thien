const fs = require('fs');
const content = fs.readFileSync('./src/actions/queries.ts', 'utf-8');
const lines = content.split('\n');
const getTuitionDataStart = lines.findIndex(l => l.includes('export async function getTuitionData'));
if (getTuitionDataStart !== -1) {
  console.log(lines.slice(getTuitionDataStart, getTuitionDataStart + 100).join('\n'));
} else {
  console.log("Not found in queries.ts");
}
