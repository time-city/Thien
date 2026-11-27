const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows: students } = await pool.query(`
    SELECT * FROM students 
    WHERE "phoneParent" = '0905442076' OR "phoneStudent" = '0905442076' OR "fullName" ILIKE '%Lê Nguyễn Bá Thiên%';
  `);
  
  if (students.length === 0) {
    console.log("No students found.");
    return;
  }

  const student = students[0];
  console.log("Student:", student);

  const { rows: enrollments } = await pool.query(`
    SELECT * FROM enrollments WHERE "studentId" = $1;
  `, [student.id]);
  console.log("Enrollments:", enrollments);

  const { rows: invoices } = await pool.query(`
    SELECT * FROM invoices WHERE "studentId" = $1;
  `, [student.id]);
  console.log("Invoices:", invoices);

  const { rows: payments } = await pool.query(`
    SELECT * FROM payment_history WHERE "studentId" = $1;
  `, [student.id]);
  console.log("Payments:", payments);

  pool.end();
}

main().catch(console.error);
