const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT * FROM attendance_logs 
    WHERE "createdAt" >= '2026-07-31T00:00:00Z'
  `);
  console.log("Attendances created today:", rows.length);
  pool.end();
}
main().catch(console.error);
