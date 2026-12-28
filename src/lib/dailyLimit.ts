// Counts what the functions with a daily limit use, in the D1 database
export const today = () => new Date().toISOString().slice(0, 10);

const TABLE = 'CREATE TABLE IF NOT EXISTS daily_use (what TEXT, day TEXT, amount INTEGER NOT NULL, PRIMARY KEY (what, day))';

// The limit from the settings, or ours. One that isn't a number lets nobody through.
export function limitFrom(setting: string | undefined, ours: number) {
  const chosen = Number(setting?.trim() || ours);
  return Number.isFinite(chosen) ? chosen : 0;
}

// True if there was room for it. Book before spending, so people who ask at the same moment can't go over together.
export async function book(db: D1Database, what: string, day: string, amount: number, limit: number) {
  const [, booked] = await db.batch([
    db.prepare(TABLE),
    // One statement checks and adds, so nothing can get in between. It returns no row if the day is full.
    db.prepare(`INSERT INTO daily_use (what, day, amount) SELECT ?1, ?2, ?3 WHERE ?3 <= ?4
      ON CONFLICT (what, day) DO UPDATE SET amount = amount + ?3 WHERE amount + ?3 <= ?4
      RETURNING amount`).bind(what, day, amount, limit),
  ]);
  return booked.results.length > 0;
}

// How much of a limit is left. Someone else can use it up right after, so book as well.
export async function left(db: D1Database, what: string, day: string, limit: number) {
  const [, used] = await db.batch([
    db.prepare(TABLE),
    db.prepare('SELECT amount FROM daily_use WHERE what = ?1 AND day = ?2').bind(what, day),
  ]);
  return Math.max(0, limit - ((used.results[0] as { amount: number } | undefined)?.amount ?? 0));
}

export const correct = (db: D1Database, what: string, day: string, amount: number) =>
  db.prepare('UPDATE daily_use SET amount = amount + ?3 WHERE what = ?1 AND day = ?2').bind(what, day, amount).run();
