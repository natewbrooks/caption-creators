const MAX_BODY = 2048;
const hits = new Map(); // Rate limit counters, kept only in memory

/** Counts a hit against `key` and returns true once it passes `max` within the window. */
function isOverLimit(key, max, minutes) {
	const now = Date.now();
	if (hits.size > 5000) {
		for (const [oldKey, hit] of hits) if (hit.resetAt < now) hits.delete(oldKey);
	}
	const hit = hits.get(key);
	if (!hit || hit.resetAt < now) {
		hits.set(key, { count: 1, resetAt: now + minutes * 60000 });
		return false;
	}
	return ++hit.count > max;
}

/** Limits an action per client. The shared cap holds even when a client fakes its IP headers. */
export function isRateLimited(req, action, max, minutes) {
	const ip =
		req.headers.get('x-real-ip') || req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
	return (
		isOverLimit(action, max * 20, minutes) || isOverLimit(`${action}:${ip.slice(0, 45)}`, max, minutes)
	);
}

/** Limits password guesses against one account. */
export const isAccountLimited = (username) =>
	isOverLimit(`account:${username.toLowerCase()}`, 10, 15);

export const fail = (error, status) => Response.json({ error }, { status });

export const tooMany = () => fail('Too many attempts. Try again later.', 429);

/** Parses a small JSON object body. Anything else becomes an empty object. */
export async function readJson(req) {
	let size = 0;
	const chunks = [];
	for await (const chunk of req.body ?? []) {
		size += chunk.length;
		// Read to the end, since stopping early drops a connection that a proxy may share
		if (size <= MAX_BODY) chunks.push(chunk);
	}
	if (size > MAX_BODY) return {};
	try {
		return JSON.parse(Buffer.concat(chunks).toString()) ?? {};
	} catch {
		return {};
	}
}

/** Wraps a handler so database trouble becomes one generic response. */
export const withDatabase = (handler) => async (req) => {
	try {
		return await handler(req);
	} catch (error) {
		console.error('Account request failed:', error.code || error.name);
		return fail('Accounts are unavailable right now.', 503);
	}
};
