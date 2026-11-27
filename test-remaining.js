const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT s."fullName", e."remainingSessions"
    FROM students s
    JOIN enrollments e ON s.id = e."studentId"
    WHERE s."fullName" = 'Lê Nguyễn Bá Thiên'
  `);
  console.log(rows);
  pool.end();
}
main().catch(console.error);
