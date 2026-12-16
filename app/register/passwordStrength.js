const COMMON = /^(pass|qwerty|asdf|1234|abc|letmein|iloveyou|admin|welcome|monkey|dragon|football|baseball)/i;

export const MIN_PASSWORD = 8; // Matches `passwordError` on the server

/** Rates a password from 0 (too short) to 4 (strong). Length counts most. */
export function getPasswordStrength(password) {
	if (password.length < MIN_PASSWORD) return 0;
	if (COMMON.test(password) || new Set(password.toLowerCase()).size < 5) return 1;
	const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z\d]/].filter((kind) => kind.test(password)).length;
	return Math.min(4, 1 + (password.length >= 12) + (password.length >= 16) + (kinds >= 2) + (kinds >= 3));
}
