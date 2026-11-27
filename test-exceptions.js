const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows } = await pool.query(`
    SELECT * FROM tuition_exceptions 
    WHERE "studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c';
  `);
  console.log("Tuition Exceptions:", rows);
  pool.end();
}

main().catch(console.error);
