const crypto = require('crypto');
const { promisify } = require('util');
const { query } = require('./database');

const scrypt = promisify(crypto.scrypt);
const SCRYPT_COST = { N: 16384, r: 8, p: 5 };
const SESSION_DAYS = 30;
// Verified when the username is unknown, so both cases take the same time
const DUMMY_HASH = `${'0'.repeat(32)}:${'0'.repeat(64)}`;

const BLOCKED_WORDS = [
	'fuck', 'shit', 'cunt', 'bitch', 'whore', 'slut', 'nigg', 'nigga', 'fagg', 'fagot', 'retard',
	'kike', 'chink', 'tranny', 'rapist', 'nazi', 'hitler', 'porn', 'penis', 'vagina', 'pussy', 'dildo',
];
// Each letter may repeat, so `fuuuck` matches too
const BLOCKED = new RegExp(BLOCKED_WORDS.map((word) => word.replace(/./g, '$&+')).join('|'));
const LEET = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 9: 'g', _: '' };

/** Returns why a new username is not allowed, or null. */
function usernameError(username) {
	if (typeof username !== 'string' || !/^[A-Za-z0-9_]{3,12}$/.test(username)) {
		return 'Username must be 3 to 12 letters, numbers, or underscores.';
	}
	if (BLOCKED.test(username.toLowerCase().replace(/[0134579_]/g, (c) => LEET[c]))) {
		return 'That username is not allowed.';
	}
	return null;
}

/** Returns why a new password is not allowed, or null. */
function passwordError(password) {
	return typeof password === 'string' && password.length >= 8 && password.length <= 128
		? null
		: 'Password must be 8 to 128 characters.';
}

let hashing = Promise.resolve();
let pending = 0;

/** Hashes one password at a time and refuses a long queue, so a login burst cannot stall games. */
async function queueScrypt(password, salt) {
	if (pending >= 10) throw Object.assign(new Error('Too many logins'), { code: 'HASH_QUEUE_FULL' });
	pending++;
	const hash = hashing.then(() => scrypt(password, salt, 32, SCRYPT_COST));
	hashing = hash.catch(() => {}).finally(() => pending--);
	return hash;
}

async function hashPassword(password, salt = crypto.randomBytes(16).toString('hex')) {
	const hash = await queueScrypt(password, salt);
	return `${salt}:${hash.toString('hex')}`;
}

async function verifyPassword(password, stored) {
	const hash = await hashPassword(password, stored.split(':')[0]);
	return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}

// Only a hash is stored, so a leaked table holds no usable sessions
const hashToken = (token) => crypto.createHash('sha256').update(token).digest('hex');

const readToken = (cookieHeader) => /(?:^|;\s*)login=([0-9a-f]{64})(?:;|$)/.exec(cookieHeader)?.[1];

/** Returns the id of the new user, or null when the username is taken. */
async function createUser(username, password) {
	try {
		const { insertId } = await query('INSERT INTO users (username, password_hash) VALUES (?, ?)', [
			username,
			await hashPassword(password),
		]);
		return insertId;
	} catch (error) {
		if (error.code === 'ER_DUP_ENTRY') return null;
		throw error;
	}
}

/** Returns the user when the password matches, or null. */
async function checkLogin(username, password) {
	const [user] = await query('SELECT id, username, score, password_hash FROM users WHERE username = ?', [
		username,
	]);
	const matches = await verifyPassword(password, user?.password_hash ?? DUMMY_HASH);
	return user && matches ? { id: user.id, username: user.username, score: user.score } : null;
}

/** Creates a session and returns its `Set-Cookie` value. */
async function createSession(userId) {
	const token = crypto.randomBytes(32).toString('hex');
	await query('DELETE FROM sessions WHERE expires_at < NOW()');
	await query(
		`INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, NOW() + INTERVAL ${SESSION_DAYS} DAY)`,
		[hashToken(token), userId]
	);
	return sessionCookie(token, SESSION_DAYS * 86400);
}

function sessionCookie(token, maxAge) {
	// Partitioned keeps a separate login per embedding site, so others cannot use this one
	const site =
		process.env.NODE_ENV === 'production' ? 'SameSite=None; Secure; Partitioned' : 'SameSite=Strict';
	return `login=${token}; Path=/; HttpOnly; Max-Age=${maxAge}; ${site}`;
}

/** Returns the logged-in user for a `Cookie` header, or null. Guests never touch the database. */
async function getSessionUser(cookieHeader) {
	const token = readToken(cookieHeader);
	if (!token) return null;
	const [user] = await query(
		`SELECT users.id, users.username, users.score FROM sessions
		JOIN users ON users.id = sessions.user_id
		WHERE sessions.token_hash = ? AND sessions.expires_at > NOW()`,
		[hashToken(token)]
	);
	return user ?? null;
}

/** Deletes the session and returns a `Set-Cookie` value that clears the cookie. */
async function endSession(cookieHeader) {
	const token = readToken(cookieHeader);
	if (token) await query('DELETE FROM sessions WHERE token_hash = ?', [hashToken(token)]);
	return sessionCookie('', 0);
}

/** Returns false when the username is taken. */
async function changeUsername(userId, username) {
	try {
		await query('UPDATE users SET username = ? WHERE id = ?', [username, userId]);
		return true;
	} catch (error) {
		if (error.code === 'ER_DUP_ENTRY') return false;
		throw error;
	}
}

/** Also logs out every other session of the user. */
async function changePassword(userId, password, cookieHeader) {
	await query('UPDATE users SET password_hash = ? WHERE id = ?', [await hashPassword(password), userId]);
	await query('DELETE FROM sessions WHERE user_id = ? AND token_hash <> ?', [
		userId,
		hashToken(readToken(cookieHeader)),
	]);
}

const addScore = (userId, points) =>
	query('UPDATE users SET score = score + ? WHERE id = ?', [points, userId]);

const getLeaderboard = () =>
	query('SELECT username, score FROM users ORDER BY score DESC, id LIMIT 1000');

module.exports = {
	usernameError,
	passwordError,
	hashPassword,
	verifyPassword,
	createUser,
	checkLogin,
	createSession,
	getSessionUser,
	endSession,
	changeUsername,
	changePassword,
	addScore,
	getLeaderboard,
};
