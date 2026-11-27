const fs = require('fs');
const content = fs.readFileSync('./src/app/admin/tuition/TuitionClient.tsx', 'utf-8');
const lines = content.split('\n');
const lineNum = lines.findIndex(l => l.includes('Còn {c.remainingSessions} phiếu'));
console.log(lines.slice(Math.max(0, lineNum - 20), lineNum + 5).join('\n'));
