import { checkLogin, createSession, endSession, getSessionUser } from '../../../server/accounts';
import { fail, isAccountLimited, isRateLimited, readJson, tooMany, withDatabase } from '../helpers';

const publicUser = (user) => user && { username: user.username, score: user.score };

// Request to get the logged-in user
export const GET = withDatabase(async (req) => {
	const user = await getSessionUser(req.headers.get('cookie'));
	return Response.json({ user: publicUser(user) });
});

// Request to log in
export const POST = withDatabase(async (req) => {
	if (isRateLimited(req, 'login', 20, 15)) return tooMany();

	const { username, password } = await readJson(req);
	const plausible =
		typeof username === 'string' && /^\w{3,12}$/.test(username) && typeof password === 'string';
	if (plausible && isAccountLimited(username)) return tooMany();

	const user = plausible && (await checkLogin(username, password));
	if (!user) return fail('Wrong username or password.', 401);

	return Response.json(
		{ user: publicUser(user) },
		{ headers: { 'Set-Cookie': await createSession(user.id) } }
	);
});

// Request to log out
export const DELETE = withDatabase(async (req) =>
	Response.json({ user: null }, { headers: { 'Set-Cookie': await endSession(req.headers.get('cookie')) } })
);
