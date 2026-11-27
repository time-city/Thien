const { Pool } = require('pg');
require('dotenv').config();
const pool = new Pool({ connectionString: process.env.DIRECT_URL });

async function main() {
  const { rows } = await pool.query(`
    SELECT s.id, s."fullName", s."phoneParent", e."classId", e."remainingSessions"
    FROM students s
    JOIN enrollments e ON s.id = e."studentId"
    WHERE s."fullName" IN ('Đào Ngọc Bảo', 'Ngô Tú Anh', 'Vũ Ngọc Thanh', 'Nguyễn Ngọc Cát Tiên')
  `);
  console.log("Other students:");
  console.dir(rows, { depth: null });
  pool.end();
}
main().catch(console.error);
