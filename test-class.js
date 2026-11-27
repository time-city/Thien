const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows: classes } = await pool.query(`
    SELECT * FROM classes WHERE id = '3d66e89f-5f7e-468b-a632-a69e9f6724f5';
  `);
  console.log("Class:", classes[0]);
  pool.end();
}

main().catch(console.error);
