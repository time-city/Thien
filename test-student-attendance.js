const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows: attendances } = await pool.query(`
    SELECT al.*, cs.date 
    FROM attendance_logs al
    JOIN class_sessions cs ON al."classSessionId" = cs.id
    WHERE al."studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c'
    ORDER BY cs.date ASC;
  `);
  
  console.log("Attendances:", attendances.length, "sessions.");
  console.dir(attendances, { depth: null });

  pool.end();
}

main().catch(console.error);
