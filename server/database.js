const mysql = require('mysql2/promise');

const TABLES = [
	`CREATE TABLE IF NOT EXISTS users (
		id INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
		username VARCHAR(12) CHARACTER SET ascii COLLATE ascii_general_ci NOT NULL UNIQUE,
		password_hash CHAR(97) CHARACTER SET ascii NOT NULL,
		score INT UNSIGNED NOT NULL DEFAULT 0,
		created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
		INDEX (score)
	)`,
	`CREATE TABLE IF NOT EXISTS sessions (
		token_hash CHAR(64) CHARACTER SET ascii PRIMARY KEY,
		user_id INT UNSIGNED NOT NULL,
		expires_at DATETIME NOT NULL,
		INDEX (expires_at),
		FOREIGN KEY (user_id) REFERENCES users (id) ON DELETE CASCADE
	)`,
];
const TIMEOUT = 5000;

// Next bundles its own copy of this module, so both copies share one pool
const state = (globalThis.captionCreatorsDb ??= { pool: null });

async function connect() {
	const pool = mysql.createPool({
		uri: process.env.DATABASE_URL,
		connectionLimit: 5,
		connectTimeout: TIMEOUT,
	});
	try {
		for (const sql of TABLES) await pool.query({ sql, timeout: TIMEOUT });
		return pool;
	} catch (error) {
		pool.end().catch(() => {});
		throw error;
	}
}

/** Runs a prepared statement. Connects and creates the tables on first use, and retries after a failure. */
async function query(sql, params = []) {
	if (!process.env.DATABASE_URL) {
		throw Object.assign(new Error('No database configured'), { code: 'NO_DATABASE_URL' });
	}
	state.pool ??= connect().catch((error) => {
		state.pool = null;
		throw error;
	});
	const pool = await state.pool;
	const [result] = await pool.execute({ sql, timeout: TIMEOUT }, params);
	return result;
}

module.exports = { query };
