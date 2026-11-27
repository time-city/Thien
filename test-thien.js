const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT al.id, cs.date, al."createdAt"
    FROM attendance_logs al
    JOIN class_sessions cs ON al."classSessionId" = cs.id
    WHERE al."studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c'
    ORDER BY al."createdAt" DESC
    LIMIT 5;
  `);
  console.log("Recent attendances for Thien:");
  console.table(rows);
  pool.end();
}
main().catch(console.error);
