// Counts what we pay for in a day, in the D1 database, for the functions that cost money
export const today = () => new Date().toISOString().slice(0, 10);

// The limit from the settings, or ours. One that isn't a number lets nobody through.
export function limitFrom(setting: string | undefined, ours: number) {
  const chosen = Number(setting?.trim() || ours);
  return Number.isFinite(chosen) ? chosen : 0;
}

// True if there was room for it. Book before spending, so people who ask at the same moment can't go over together.
export async function book(db: D1Database, what: string, day: string, amount: number, limit: number) {
  const [, booked] = await db.batch([
    db.prepare('CREATE TABLE IF NOT EXISTS daily_use (what TEXT, day TEXT, amount INTEGER NOT NULL, PRIMARY KEY (what, day))'),
    // One statement checks and adds, so nothing can get in between. It returns no row if the day is full.
    db.prepare(`INSERT INTO daily_use (what, day, amount) SELECT ?1, ?2, ?3 WHERE ?3 <= ?4
      ON CONFLICT (what, day) DO UPDATE SET amount = amount + ?3 WHERE amount + ?3 <= ?4
      RETURNING amount`).bind(what, day, amount, limit),
  ]);
  return booked.results.length > 0;
}

export const correct = (db: D1Database, what: string, day: string, amount: number) =>
  db.prepare('UPDATE daily_use SET amount = amount + ?3 WHERE what = ?1 AND day = ?2').bind(what, day, amount).run();
