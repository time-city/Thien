const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT al."createdAt", cs.date
    FROM attendance_logs al
    JOIN class_sessions cs ON al."classSessionId" = cs.id
    WHERE al."studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c'
    ORDER BY cs.date ASC;
  `);
  console.log("All Attendances for student:");
  console.dir(rows, { depth: null });
  
  const { rows: enr } = await pool.query(`
    SELECT "remainingSessions", "currentVoucher" FROM enrollments 
    WHERE "studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c';
  `);
  console.log("Current Enrollment:", enr[0]);
  pool.end();
}
main().catch(console.error);
