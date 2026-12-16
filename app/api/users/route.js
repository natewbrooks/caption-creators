import {
	changePassword,
	changeUsername,
	checkLogin,
	createSession,
	createUser,
	getSessionUser,
	passwordError,
	usernameError,
} from '../../../server/accounts';
import { fail, isAccountLimited, isRateLimited, readJson, tooMany, withDatabase } from '../helpers';

// Request to add a new user and log them in
export const POST = withDatabase(async (req) => {
	const { username, password } = await readJson(req);
	const invalid = usernameError(username) || passwordError(password);
	if (invalid) return fail(invalid, 400);
	if (isRateLimited(req, 'register', 10, 60)) return tooMany();

	const userId = await createUser(username, password);
	if (!userId) return fail('Username already in use.', 409);

	return Response.json(
		{ user: { username, score: 0 } },
		{ status: 201, headers: { 'Set-Cookie': await createSession(userId) } }
	);
});

// Request to update a username or password. With only `currentPassword` it just confirms the password.
export const PUT = withDatabase(async (req) => {
	const cookie = req.headers.get('cookie');
	const user = await getSessionUser(cookie);
	if (!user) return fail('You are not logged in.', 401);
	if (isAccountLimited(user.username)) return tooMany();

	const { currentPassword, username, password } = await readJson(req);
	if (typeof currentPassword !== 'string' || !(await checkLogin(user.username, currentPassword))) {
		return fail('That is not your current password.', 403);
	}

	const invalid = (username && usernameError(username)) || (password && passwordError(password));
	if (invalid) return fail(invalid, 400);
	if (username && !(await changeUsername(user.id, username))) {
		return fail('Username already in use.', 409);
	}
	if (password) await changePassword(user.id, password, cookie);

	return Response.json({ user: { username: username || user.username, score: user.score } });
});
