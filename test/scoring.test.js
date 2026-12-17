const test = require('node:test');
const assert = require('node:assert');
const GameManager = require('../server/game/gameManager');
const { hashPassword, usernameError, verifyPassword } = require('../server/accounts');

const io = { to: () => ({ emit: () => {} }) };

/** Plays a game with the given ballots and returns what it saved and the manager. */
function play(ballots, { gameMode = 'Development', spectator, beforeVote } = {}) {
	const saved = [];
	const tokens = Object.keys(ballots);
	const game = new GameManager({
		lobbyId: 'test',
		io,
		players: tokens.map((userToken) => ({ userToken })),
		hostUserToken: tokens[0],
		gameMode,
		saveScores: (finalScores) => saved.push(finalScores),
	});
	game.startNewGame();
	while (game.gameActive) {
		const { key } = game.phaseData;
		if (key === 'vote') {
			beforeVote?.(game);
			if (spectator) game.handleSpectatorVote('spectator', spectator);
			tokens.forEach((token) => game.handlePlayerAction(key, token, true, { vote: ballots[token] }));
		} else {
			game.game.rounds[game.currentRoundIndex].phases[game.currentPhaseIndex].stopPhase();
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

const bonuses = (game, token, round = 0) =>
	Object.keys(game.gameData.rounds[round].scores[token].bonuses).filter((key) => key !== 'total');

test('awards bonuses', () => {
	const ballots = { a: { b: 4, c: 1 }, b: { a: 5 }, c: { a: 2, b: 3 } };
	const { game } = play(ballots, {
		beforeVote: ({ roundData }) => {
			roundData.phases.find(({ key }) => key === 'caption').firstFinished = 'c';
			const video = roundData.videoAssignments.find(({ userToken }) => userToken === 'a');
			Object.assign(video, { prompterUserToken: 'c' });
		},
	});
	assert.deepStrictEqual(bonuses(game, 'a'), [
		'selfless', 'majority', 'diversity', 'superfan', 'generous', 'winner',
	]);
	assert.deepStrictEqual(bonuses(game, 'c'), ['selfless', 'generous', 'quickDraw', 'matchmaker']);
});

test('rewards streaks and comebacks', () => {
	let round = 0;
	const ballots = { a: { b: 5 }, b: { a: 5 }, c: { a: 5 } };
	const { game } = play(ballots, {
		gameMode: 'Standard',
		beforeVote: () => {
			if (++round === 3) Object.assign(ballots, { a: { c: 5 }, b: { c: 5 }, c: {} });
		},
	});
	assert.ok(bonuses(game, 'a', 1).includes('consistency'));
	assert.ok(bonuses(game, 'c', 2).includes('comeback'));
	assert.ok(!bonuses(game, 'a', 0).includes('comeback'));
});

test('counts spectator votes', () => {
	const votes = (spectator) =>
		play({ a: {}, b: {} }, { spectator }).game.gameData.rounds[0].scores.a.votesReceived;
	assert.strictEqual(votes({ a: 3 }), 3);
	assert.strictEqual(votes({ a: 6 }), 0);
});

test('does not wait for players who are away', () => {
	const { game } = play({ a: { b: 5 }, b: { a: 5 } });
	game.players[1].idle = true;
	game.startNewGame();
	while (game.phaseData.key !== 'prompt') game.game.rounds[0].phases[game.currentPhaseIndex].stopPhase();
	game.handlePlayerAction('prompt', 'a', true, { prompt: 'cat', videoURL: 'x' });
	assert.notStrictEqual(game.phaseData.key, 'prompt');
	assert.strictEqual(game.roundData.videoAssignments[0].video, 'x');
	game.stop();
});

test('the host sets the number of rounds, and later ones are worth more', () => {
	const game = (players, rounds) =>
		new GameManager({ lobbyId: 'x', io: {}, players: players.map((userToken) => ({ userToken })), rounds });
	const { rounds } = game(['a', 'b'], 5).gameModeConfig;
	assert.deepEqual(rounds.map(({ multiplier }) => multiplier), [1, 1.5, 2, 2.5, 3]);
	assert.equal(game(['a', 'b'], 1).gameModeConfig.rounds.length, 1);
});

test('voting lasts a minute for each player', () => {
	const game = new GameManager({ lobbyId: 'x', io, players: [{ userToken: 'a' }, { userToken: 'b' }, { userToken: 'c' }] });
	game.initGameData();
	const { phases } = game.gameData.rounds[0];
	assert.equal(phases.find(({ key }) => key === 'vote').duration, 180);
	assert.equal(phases.find(({ key }) => key === 'caption').duration, 80);
});

test('takes points from players who did not vote', () => {
	const { game } = play({ a: { b: 5 }, b: {} });
	const { scores } = game.gameData.rounds[0];
	assert.strictEqual(scores.b.bonuses.noVote.pts, -100);
	assert.ok(!bonuses(game, 'b').includes('selfless'));
	assert.ok(!bonuses(game, 'a').includes('noVote'));
});
