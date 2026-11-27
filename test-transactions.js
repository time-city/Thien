const { Pool } = require('pg');
require('dotenv').config();

const pool = new Pool({
  connectionString: process.env.DIRECT_URL
});

async function main() {
  const { rows: txs } = await pool.query(`
    SELECT * FROM pending_transactions 
    WHERE "transferContent" ILIKE '%Thien%' 
       OR "transferContent" ILIKE '%Thiên%'
       OR "transferContent" ILIKE '%0905442076%';
  `);
  console.log("Pending Transactions:", txs);
  pool.end();
}

main().catch(console.error);
