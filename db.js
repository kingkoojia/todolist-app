function convertParams(sql) {
  // PostgreSQL $1 $2 -> SQLite ? ?
  let i = 0;
  return sql.replace(/\$(\d+)/g, () => '?');
}

import initSqlJs from 'sql.js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import pg from 'pg';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
let db = null;
let dbType = 'sqlite';

async function initPG() {
  const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
  const client = await pool.connect();
  try { await client.query('SELECT 1'); } finally { client.release(); }

  await pool.query(`CREATE TABLE IF NOT EXISTS users (
    id SERIAL PRIMARY KEY, username VARCHAR(255) UNIQUE NOT NULL,
    email VARCHAR(255) UNIQUE NOT NULL, password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, remember_token VARCHAR(255),
    ical_token VARCHAR(255) UNIQUE
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS tasks (
    id SERIAL PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id),
    content TEXT NOT NULL, status VARCHAR(50) DEFAULT 'pending',
    progress TEXT DEFAULT '', deadline DATE,
    urgency VARCHAR(50) DEFAULT 'normal', event_time TIMESTAMP,
    remind_before INTEGER DEFAULT 1440, remind_email_sent INTEGER DEFAULT 0,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);
  await pool.query(`CREATE TABLE IF NOT EXISTS progress_logs (
    id SERIAL PRIMARY KEY, task_id INTEGER NOT NULL REFERENCES tasks(id),
    content TEXT NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
  )`);

  db = pool; dbType = 'pg';
  console.log('✓ PostgreSQL 数据库初始化完成');
}

async function initSQLite() {
  const SQL = await initSqlJs();
  const dbPath = process.env.DB_PATH || path.join(__dirname, 'data.db');
  if (fs.existsSync(dbPath)) db = new SQL.Database(fs.readFileSync(dbPath));
  else db = new SQL.Database();

  db.run('PRAGMA journal_mode = WAL'); db.run('PRAGMA foreign_keys = ON');
  db.run(`CREATE TABLE IF NOT EXISTS users (id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT UNIQUE NOT NULL, email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    remember_token TEXT, ical_token TEXT UNIQUE)`);
  db.run(`CREATE TABLE IF NOT EXISTS tasks (id INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id INTEGER NOT NULL, content TEXT NOT NULL, status TEXT DEFAULT "pending",
    progress TEXT DEFAULT "", deadline DATE, urgency TEXT DEFAULT "normal",
    event_time DATETIME, remind_before INTEGER DEFAULT 1440,
    remind_email_sent INTEGER DEFAULT 0,
    created_at TEXT DEFAULT CURRENT_TIMESTAMP, updated_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (user_id) REFERENCES users(id))`);
  db.run(`CREATE TABLE IF NOT EXISTS progress_logs (
    id INTEGER PRIMARY KEY AUTOINCREMENT, task_id INTEGER NOT NULL,
    content TEXT NOT NULL, created_at TEXT DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (task_id) REFERENCES tasks(id))`);

  saveSQLiteDb(); setInterval(saveSQLiteDb, 60000);
  dbType = 'sqlite';
  console.log('✓ SQLite 数据库初始化完成');
}

function saveSQLiteDb() {
  if (!db || dbType !== 'sqlite') return;
  fs.writeFileSync(process.env.DB_PATH || path.join(__dirname, 'data.db'), Buffer.from(db.export()));
}

function sqliteToObject(stmt) {
  const names = stmt.getColumnNames(), values = stmt.get();
  if (!values) return null;
  const obj = {};
  for (let i = 0; i < names.length; i++) obj[names[i]] = values[i];
  return obj;
}

export async function getOne(sql, params = []) {
  if (dbType === 'pg') {
    const r = await db.query(sql, params);
    return r.rows[0] || null;
  }
  const stmt = db.prepare(convertParams(sql));
  if (params.length > 0) stmt.bind(params);
  let row = null;
  if (stmt.step()) row = sqliteToObject(stmt);
  stmt.free(); return row;
}

export async function getAll(sql, params = []) {
  if (dbType === 'pg') {
    const r = await db.query(sql, params);
    return r.rows;
  }
  const stmt = db.prepare(convertParams(sql));
  if (params.length > 0) stmt.bind(params);
  const rows = [];
  while (stmt.step()) rows.push(sqliteToObject(stmt));
  stmt.free(); return rows;
}

export async function runSQL(sql, params = []) {
  if (dbType === 'pg') {
    const r = await db.query(sql, params);
    const lastId = r.rows[0]?.id || (await db.query('SELECT lastval() as id')).rows[0]?.id || null;
    return { lastInsertRowid: lastId, changes: r.rowCount || 0 };
  }
  db.run(convertParams(sql), params);
  const lastId = await getOne('SELECT last_insert_rowid() as id');
  const changes = await getOne('SELECT changes() as c');
  saveSQLiteDb();
  return { lastInsertRowid: lastId ? lastId.id : null, changes: changes ? changes.c : 0 };
}

export async function initDB() {
  if (process.env.DATABASE_URL) await initPG();
  else await initSQLite();
}

export async function saveDB() {
  if (dbType === 'sqlite') saveSQLiteDb();
}
