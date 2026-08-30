import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });

async function runQuery() {
  const query = `
    SELECT id, "startDate", "endDate", status, "renterId", "createdAt"
    FROM "Booking"
    WHERE "listingId" = 'f100155c-69a6-4d8a-9763-b259493eacd2'
    ORDER BY "startDate";
  `;
  try {
    const res = await pool.query(query);
    console.table(res.rows);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

runQuery();
