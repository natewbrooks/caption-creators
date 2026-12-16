const test = require('node:test');
const assert = require('node:assert');
const GameManager = require('../server/game/gameManager');
const { hashPassword, usernameError, verifyPassword } = require('../server/accounts');

const io = { to: () => ({ emit: () => {} }) };

/** Plays a one-round game with the given ballots and returns what it saved and the manager. */
function play(ballots) {
	const saved = [];
	const tokens = Object.keys(ballots);
	const game = new GameManager({
		lobbyId: 'test',
		io,
		players: tokens.map((userToken) => ({ userToken })),
		hostUserToken: tokens[0],
		gameMode: 'Development',
		saveScores: (finalScores) => saved.push(finalScores),
	});
	game.startNewGame();
	while (game.gameActive) {
		const { key } = game.phaseData;
		if (key === 'vote') {
			tokens.forEach((token) => game.handlePlayerAction(key, token, true, { vote: ballots[token] }));
		} else {
			game.game.rounds[0].phases[game.currentPhaseIndex].stopPhase();
		}
	}
	return { saved, game };
}

test('saves scores once for a game with 2 players', () => {
	const { saved, game } = play({ a: { b: 5 }, b: { a: 5 } });
	assert.strictEqual(saved.length, 1);
	// 5 votes at 100 points and 4.5x, plus selfless 25, majority 100, and winner 200
	assert.strictEqual(saved[0].a.pts.total, 2575);

	['a', 'b'].forEach((token) => game.handlePlayerAction('outro', token, true, {}));
	assert.strictEqual(saved.length, 1);
});

test('does not save solo games', () => {
	assert.strictEqual(play({ a: { a: 5 } }).saved.length, 0);
});

test('ignores forged ballots', () => {
	for (const vote of [{ a: 6 }, { a: 1e9 }, { a: 2.5 }, { a: -5 }, { stranger: 5 }, 'a', null]) {
		const { saved } = play({ a: vote, b: {} });
		assert.strictEqual(saved[0].a.pts.total, saved[0].b.pts.total, JSON.stringify(vote));
	}
});

test('limits usernames', () => {
	for (const name of ['Nova', 'a_b', 'Player_12345']) assert.strictEqual(usernameError(name), null);
	for (const name of ['ab', 'thirteenchars', 'a b', 'ádam', '<b>', "x'--", 'Sh1t_head', 'fuuuck', null, {}]) {
		assert.ok(usernameError(name), String(name));
	}
});

test('verifies password hashes', async () => {
	const stored = await hashPassword('correct horse');
	assert.ok(await verifyPassword('correct horse', stored));
	assert.ok(!(await verifyPassword('wrong horse', stored)));
});
