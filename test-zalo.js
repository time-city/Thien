const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows: msgs } = await pool.query(`
    SELECT * FROM zalo_message_logs 
    WHERE "studentId" = 'ba360e84-69df-45dc-917c-2f655bc42e5c'
    ORDER BY "sentAt" DESC;
  `);
  console.log("Zalo Messages:", msgs);
  pool.end();
}

main().catch(console.error);
