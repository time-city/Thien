const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT al.*, s."fullName", c.name as class_name
    FROM attendance_logs al
    JOIN students s ON al."studentId" = s.id
    JOIN class_sessions cs ON al."classSessionId" = cs.id
    JOIN classes c ON cs."classId" = c.id
    WHERE al."createdAt" >= '2026-07-31T00:00:00Z'
    ORDER BY al."createdAt" DESC
    LIMIT 10
  `);
  console.log("Recent attendances today:");
  console.dir(rows, { depth: null });
  pool.end();
}
main().catch(console.error);
