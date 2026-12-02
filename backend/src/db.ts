import { Pool, type PoolClient } from "pg";
import dotenv from "dotenv";

// https://node-postgres.com/guides/project-structure

dotenv.config({ path: ".env.local" });

const pool = new Pool();

export const query = (text: string, params: any[]) => {
  return pool.query(text, params);
};

// On Vercel, point SUPABASE_POSTGRESS_CONNECTION_STRING at Supabase's transaction
// pooler (port 6543): serverless functions open many short-lived connections and
// the pooler shares them. Transaction mode doesn't support named prepared
// statements or session settings; we use neither (pg only prepares when a query
// is given a `name`), and withTransaction keeps BEGIN..COMMIT on one connection.
// Locally (.env.local), the direct connection (port 5432) is fine.
export const supabasePool = new Pool({
  connectionString: process.env.SUPABASE_POSTGRESS_CONNECTION_STRING,
  ssl: {
    rejectUnauthorized: false,
  },
});

// Runs fn inside BEGIN/COMMIT on a single checked-out connection ("client").
// If anything inside fn throws, the whole transaction is rolled back, so either
// every query in fn is saved or none are.
// A transaction must stay on one connection, which is why fn receives `client`
// and must use client.query(...) rather than supabasePool.query(...).
export async function withTransaction<T>(
  fn: (client: PoolClient) => Promise<T>,
): Promise<T> {
  const client = await supabasePool.connect();
  try {
    await client.query("BEGIN");
    const result = await fn(client);
    await client.query("COMMIT");
    return result;
  } catch (err) {
    await client.query("ROLLBACK");
    throw err;
  } finally {
    // Always hand the connection back to the pool, even after an error
    client.release();
  }
}
