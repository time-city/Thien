const fs = require('fs');
const content = fs.readFileSync('./src/app/admin/tuition/page.tsx', 'utf-8');
console.log(content.slice(0, 1000));
