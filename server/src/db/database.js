import { DatabaseSync } from 'node:sqlite';
import { env } from '../config/env.js';
import { SCHEMA_SQL } from './schema.js';

let dbInstance = null;

export function getDb() {
  if (!dbInstance) {
    dbInstance = new DatabaseSync(env.sqliteDbPath);
    dbInstance.exec(SCHEMA_SQL);
  }
  return dbInstance;
}

/**
 * Execute a callback inside an IMMEDIATE atomic SQLite transaction.
 * BEGIN IMMEDIATE acquires a RESERVED write lock immediately, guaranteeing
 * strict serializability for concurrent pickup claims and inventory updates.
 */
export function runTransaction(fn) {
  const db = getDb();
  db.exec('BEGIN IMMEDIATE');
  try {
    const result = fn(db);
    db.exec('COMMIT');
    return result;
  } catch (err) {
    try {
      db.exec('ROLLBACK');
    } catch {
      // Ignore rollback errors if connection already rolled back
    }
    throw err;
  }
}

export function closeDb() {
  if (dbInstance) {
    dbInstance.close();
    dbInstance = null;
  }
}
