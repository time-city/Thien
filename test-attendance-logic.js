const { Pool } = require('pg');
const fs = require('fs');

async function check() {
  const code = fs.readFileSync('./src/actions/schedule.ts', 'utf-8');
  const lines = code.split('\n');
  const decreaseLines = lines.filter(l => l.includes('remainingSessions'));
  console.log("Found remainingSessions updates in schedule.ts:");
  console.log(decreaseLines);
}
check();
