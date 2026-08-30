import 'dotenv/config';
import { Pool } from 'pg';

const connectionString = process.env.DATABASE_URL;
const pool = new Pool({ connectionString });

async function runQuery() {
  const query = `
    DELETE FROM "Booking"
    WHERE "listingId" = 'f100155c-69a6-4d8a-9763-b259493eacd2'
      AND status = 'PENDING_PAYMENT';
  `;
  try {
    const res = await pool.query(query);
    console.log(`Deleted ${res.rowCount} stale PENDING_PAYMENT bookings.`);
  } catch (err) {
    console.error(err);
  } finally {
    await pool.end();
  }
}

runQuery();
