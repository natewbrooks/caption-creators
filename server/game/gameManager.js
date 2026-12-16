const gameModeConfig = require('./gameModes.json');
const Game = require('./sequence/game');

const MAX_VOTES = 5; // Matches `totalVotes` in `VoteComponent`
const POINTS_PER_VOTE = 100;
const BONUSES = {
	selfless: 25, // No votes for yourself
	majority: 100, // More votes than half the number of players
	diversity: 100, // A vote from every other player
	superfan: 50, // All votes of one player
	generous: 25, // Voted for every other player
	quickDraw: 50, // First to finish a caption
	matchmaker: 75, // Found the video that won
	comeback: 150, // Won the round from last place
	pityParty: 10, // No votes at all
	winner: 200,
	consistency: 50, // Per win in a row, from the second one
};

class GameManager {
	constructor({ lobbyId, io, players, hostUserToken, gameMode = 'Standard', rounds, saveScores }) {
		this.lobbyId = lobbyId;
		this.io = io;
		this.players = players;
		this.saveScores = saveScores;
		this.videos = {};

		this.game = null;
		this.gameActive = false;
		this.currentPhaseKey = '';
		this.currentRoundIndex = 0;
		this.currentPhaseIndex = 0;
		this.usersFinishedCurrentPhase = [];
		this.transitionPhaseKeys = ['transition', 'intro', 'outro'];
		this.previewsDuration = 0;

		this.gameMode = gameMode;
		this.gameModeConfig = this.initGameConfig(gameMode, rounds);
		this.gameData = {
			gameMode: gameMode,
			lobbyId: lobbyId,
			hostUserToken: hostUserToken,
			timeElapsed: 0,
			finalScores: {},
			rounds: [],
		};

		this.roundData = {};
		this.phaseData = {};
	}

	resetGameData() {
		this.gameData = {
			gameMode: this.gameMode,
			lobbyId: this.lobbyId,
			hostUserToken: this.hostUserToken,
			timeElapsed: 0,
			finalScores: {},
			rounds: [],
		};

		this.roundData = {};
		this.phaseData = {};
		this.currentPhaseKey = '';
		this.currentRoundIndex = 0;
		this.currentPhaseIndex = 0;
	}

	/** Extra rounds repeat the last one, each worth more. Alone there is nobody else's video to preview. */
	initGameConfig(gameMode, rounds) {
		const mode = gameModeConfig.gameModes.find((mode) => mode.name === gameMode);
		if (!mode) {
			throw new Error(`Game mode '${gameMode}' not found`);
		}

		const last = mode.rounds.length - 1;
		return {
			...mode,
			rounds: Array.from({ length: rounds ?? mode.rounds.length }, (_, i) => {
				const { multiplier, phases } = mode.rounds[Math.min(i, last)];
				return {
					multiplier: multiplier + Math.max(0, i - last) * 0.5,
					phases: phases.filter(({ key }) => key !== 'preview' || this.players.length > 1),
				};
			}),
		};
	}

	initGameData() {
		if (!this.gameModeConfig) {
			console.error('No rounds configuration found');
			return;
		}

		this.gameModeConfig.rounds.forEach((roundConfig, roundIndex) => {
			const phaseData = roundConfig.phases.map((phaseConfig) => {
				const phaseDuration = phaseConfig.duration;
				let totalPreviewDuration;
				if (phaseConfig.key === 'preview') {
					totalPreviewDuration = phaseDuration * this.players.length;
				}

				return {
					name: phaseConfig.name,
					key: phaseConfig.key,
					duration: phaseConfig.key === 'preview' ? totalPreviewDuration : phaseDuration,
					options: phaseConfig.options,
					userData: this.players.map((player) => ({
						userToken: player.userToken,
						results: {},
					})),
				};
			});

			const roundData = {
				round: roundIndex + 1,
				multiplier: roundConfig.multiplier,
				scores: {
					winner: null,
				},
				videoAssignments: this.players.map((player) => ({
					userToken: player.userToken,
					prompterUserToken: null,
					prompt: '',
					video: null,
				})),
				phases: phaseData,
			};

			this.gameData.rounds.push(roundData);
		});

		this.updateRoundAndPhaseData();
	}

	updateRoundAndPhaseData() {
		this.roundData = this.gameData.rounds[this.currentRoundIndex];
		this.phaseData = this.roundData.phases[this.currentPhaseIndex];

		this.notifyPlayers('game_data_update', {
			gameData: this.gameData,
			roundData: this.roundData,
			phaseData: this.phaseData,
			roundIndex: this.currentRoundIndex,
			phaseIndex: this.currentPhaseIndex,
		});
	}

	startNewGame() {
		if (this.game !== null) {
			this.resetGameData();
		}
		this.initGameData();
		this.notifyPlayers('game_start', {
			hostUserToken: this.gameData.hostUserToken,
			gameData: this.gameData,
			roundData: this.roundData,
			phaseData: this.phaseData,
		});

		this.game = new Game(
			this.gameData,
			this.gameModeConfig,
			this.players,
			this.notifyPlayers.bind(this),
			this.updateCurrentRoundIndex.bind(this),
			this.updateCurrentPhaseIndex.bind(this),
			this.calculateFinalScores.bind(this)
		);

		this.gameActive = true;
		this.game.start();
	}

	/** Brings a player who reconnected back to the current moment. */
	resync(socket) {
		const notify = (event, data) => socket.emit('notify_players', { event, data });
		const { gameData, roundData, phaseData } = this;
		notify('game_start', { hostUserToken: gameData.hostUserToken, gameData, roundData, phaseData });
		if (!this.gameActive) return notify('game_end');

		const phase = this.game.rounds[this.currentRoundIndex].phases[this.currentPhaseIndex];
		notify('round_start', { roundIndex: this.currentRoundIndex, multiplier: roundData.multiplier });
		notify('users_finished', { usersFinished: this.usersFinishedCurrentPhase });
		notify('phase_start', {
			key: phase.key,
			phaseIndex: this.currentPhaseIndex,
			duration: phase.duration - phase.timeElapsed,
		});
	}

	/** Scores the round that just ended. */
	calculatePoints() {
		this.updateRoundAndPhaseData();
		const { roundData, players } = this;
		const { multiplier, scores } = roundData;
		const votePhase = roundData.phases.find((phase) => phase.key === 'vote');
		const captionPhase = roundData.phases.find((phase) => phase.key === 'caption');
		// Players who left or never voted have no vote
		const ballots = votePhase.userData.map(({ userToken, results }) => [userToken, results.vote ?? {}]);
		const spectatorBallots = Object.values(votePhase.spectatorVotes ?? {});
		const isGroup = players.length >= 3; // Some bonuses are a given with 2 players

		const award = (userToken, key, pts = BONUSES[key]) => {
			const { bonuses, pts: points } = scores[userToken];
			bonuses[key] = { received: true, pts };
			bonuses.total += pts;
			points.total += pts;
		};

		players.forEach(({ userToken }) => {
			const fromPlayers = ballots
				.filter(([voter]) => voter !== userToken)
				.map(([, vote]) => vote[userToken] ?? 0);
			const ownVote = ballots.find(([voter]) => voter === userToken)?.[1] ?? {};
			const selfVotes = ownVote[userToken] ?? 0;
			const votes = [...fromPlayers, ...spectatorBallots.map((vote) => vote[userToken] ?? 0)].reduce(
				(sum, count) => sum + count,
				0
			);
			const votePts = votes * multiplier * POINTS_PER_VOTE;
			const selfVotePts = selfVotes * multiplier * (POINTS_PER_VOTE / 2);

			scores[userToken] = {
				pts: {
					total: votePts + selfVotePts,
					selfVote: selfVotePts,
					vote: votePts,
					voteBeforeMultiplier: votes * POINTS_PER_VOTE,
				},
				bonuses: { total: 0 },
				votesReceived: votes,
				selfVotesReceived: selfVotes,
			};

			const others = players.filter((player) => player.userToken !== userToken);
			if (selfVotes === 0) award(userToken, 'selfless');
			if (votes > players.length / 2) award(userToken, 'majority');
			if (votes === 0) award(userToken, 'pityParty');
			if (isGroup && fromPlayers.filter(Boolean).length === others.length) award(userToken, 'diversity');
			if (isGroup && fromPlayers.includes(MAX_VOTES)) award(userToken, 'superfan');
			if (isGroup && others.every((other) => ownVote[other.userToken] > 0)) award(userToken, 'generous');
			if (captionPhase?.firstFinished === userToken) award(userToken, 'quickDraw');
		});

		const highestScore = Math.max(...players.map(({ userToken }) => scores[userToken].pts.total));
		const winners = players
			.map(({ userToken }) => userToken)
			.filter((token) => scores[token].votesReceived > 0 && scores[token].pts.total === highestScore);
		const standings = this.getStandings(this.currentRoundIndex);
		const lowest = Math.min(...Object.values(standings));
		const hadLead = Object.values(standings).some((total) => total > lowest);

		winners.forEach((userToken) => {
			award(userToken, 'winner');
			scores.winner = userToken;

			let winsInARow = 1;
			for (let i = this.currentRoundIndex - 1; this.gameData.rounds[i]?.scores.winner === userToken; i--) {
				winsInARow++;
			}
			if (winsInARow > 1) award(userToken, 'consistency', BONUSES.consistency * winsInARow);
			if (hadLead && standings[userToken] === lowest) award(userToken, 'comeback');

			const { prompterUserToken } =
				roundData.videoAssignments.find((v) => v.userToken === userToken) ?? {};
			if (scores[prompterUserToken] && prompterUserToken !== userToken) {
				award(prompterUserToken, 'matchmaker');
			}
		});

		this.updateRoundAndPhaseData();
		this.notifyPlayers('score_data_update', {
			roundScoreData: roundData.scores,
		});
	}

	/** Returns everyone's total points before a round. */
	getStandings(roundIndex) {
		const rounds = this.gameData.rounds.slice(0, roundIndex);
		return Object.fromEntries(
			this.players.map(({ userToken }) => [
				userToken,
				rounds.reduce((sum, { scores }) => sum + (scores[userToken]?.pts.total ?? 0), 0),
			])
		);
	}

	calculateFinalScores() {
		this.updateRoundAndPhaseData();
		if (!this.gameData || !this.gameData.finalScores) {
			console.error('Invalid gameData or missing final scores:', this.gameData);
			return;
		}

		// Initialize final scores for each player
		this.gameData.finalScores = {
			winner: null,
		};

		this.players.forEach((player) => {
			this.gameData.finalScores[player.userToken] = {
				pts: {
					total: 0,
				},
			};
		});

		let winningPlayer = null;
		let winningPlayerScore = 0;

		// Aggregate scores from all rounds
		this.gameData.rounds.forEach((round) => {
			Object.keys(round.scores).forEach((userToken) => {
				if (this.gameData.finalScores[userToken]) {
					const points = round.scores[userToken].pts.total;

					// Update the total points
					this.gameData.finalScores[userToken].pts.total += points;

					if (points > winningPlayerScore) {
						winningPlayer = userToken;
						winningPlayerScore = points;
					}
				}
			});
		});

		this.gameActive = false;
		this.gameData.finalScores.winner = winningPlayer;
		// Solo games do not count toward the leaderboard
		if (this.players.length >= 2) this.saveScores(this.gameData.finalScores);
		this.updateRoundAndPhaseData();
	}

	handlePlayerAction(key, userToken, isFinished, data) {
		this.updateRoundAndPhaseData();
		if (!this.phaseData) {
			console.error('gameManager ERROR - No phase data found in handlePlayerAction()');
			return;
		}
		// Ignore late submissions, and never let a player end a timed phase or a finished game
		if (!this.gameActive || key !== this.phaseData.key || this.transitionPhaseKeys.includes(key)) {
			return;
		}

		const playerData = this.phaseData.userData?.find((player) => player.userToken === userToken); // Find current phase data of the player provided
		// If the phase changes restart users finished
		if (!playerData) {
			return;
		}
		// A reload forgets that the player submitted, so ignore a second keyword
		if (key === 'prompt' && this.usersFinishedCurrentPhase.includes(userToken)) return;

		if (isFinished && !this.usersFinishedCurrentPhase.includes(userToken)) {
			// Add player to finished if not in already
			this.usersFinishedCurrentPhase.push(userToken);
		} else if (!isFinished && this.usersFinishedCurrentPhase.includes(userToken)) {
			// If user was finished and isnt anymore (voting) then unfinish them
			let utIndex = this.usersFinishedCurrentPhase.indexOf(userToken);
			if (utIndex > -1) {
				this.usersFinishedCurrentPhase.splice(utIndex, 1);
			}
		}

		this.currentPhaseKey = key;
		switch (key) {
			case 'prompt':
				let generatedVideo = data.videoURL;
				if (generatedVideo.trim() === '') {
					generatedVideo = this.getFallbackVideo();
				}

				const prompt = String(data.prompt).slice(0, 24);
				playerData.results.prompt = prompt;
				playerData.results.generatedVideo = generatedVideo;
				// TODO: base the video assignment off the gameMode config
				const isIdle = ({ userToken }) =>
					this.players.some((player) => player.userToken === userToken && player.idle);
				const free = this.roundData.videoAssignments.filter((v) => v.video === null);
				const present = free.filter((v) => !isIdle(v));
				let unassignedPlayers = present.length > 0 ? present : free;
				if (unassignedPlayers.length > 0) {
					// Randomly pick one unassigned player to assign a video
					let randomIndex = Math.floor(Math.random() * unassignedPlayers.length);
					let selectedPlayer = unassignedPlayers[randomIndex];
					selectedPlayer.prompterUserToken = userToken;
					// A fallback video has nothing to do with the keyword
					selectedPlayer.prompt = data.videoURL ? prompt : '';
					selectedPlayer.video = generatedVideo;
				}
				break;
			case 'caption':
				playerData.results.caption = String(data.caption).slice(0, 64);
				break;
			case 'vote':
				playerData.results.vote = this.cleanVote(data.vote);
				break;
		}

		this.updateRoundAndPhaseData();
		this.notifyPlayers('player_action_response', {
			userToken: userToken,
			isFinished: isFinished,
			usersFinished: [...this.usersFinishedCurrentPhase],
		});

		this.skipIfDone();
	}

	/** Ends the phase once everyone who is around has finished it. */
	skipIfDone() {
		if (!this.gameActive || this.transitionPhaseKeys.includes(this.phaseData.key)) return;
		const present = this.players.filter((player) => !player.idle);
		if (
			present.length > 0 &&
			present.every(({ userToken }) => this.usersFinishedCurrentPhase.includes(userToken))
		) {
			this.game.rounds[this.currentRoundIndex].phases[this.currentPhaseIndex].stopPhase();
			this.updateRoundAndPhaseData();
		}
	}

	/** Counts a spectator's vote without waiting for it. */
	handleSpectatorVote(userToken, vote) {
		if (!this.gameActive || this.phaseData.key !== 'vote') return;
		this.phaseData.spectatorVotes = {
			...this.phaseData.spectatorVotes,
			[userToken]: this.cleanVote(vote),
		};
	}

	/** Keeps whole votes for seated players. A ballot over the limit counts as empty. */
	cleanVote(vote) {
		const votes = Object.entries(vote ?? {}).filter(
			([userToken, count]) =>
				Number.isInteger(count) &&
				count > 0 &&
				this.players.some((player) => player.userToken === userToken)
		);
		const used = votes.reduce((sum, [, count]) => sum + count, 0);
		return used <= MAX_VOTES ? Object.fromEntries(votes) : {};
	}

	/** Stops the timers of a game nobody is in anymore. */
	stop() {
		this.game.rounds[this.currentRoundIndex]?.phases[this.currentPhaseIndex]?.stopPhaseTimer();
		this.game.stopGameTimer();
	}

	/** Drops a departed player so the rest do not wait on them or their video. */
	removePlayer(userToken) {
		this.gameData.rounds.forEach((round) => {
			round.videoAssignments = round.videoAssignments.filter((v) => v.userToken !== userToken);
		});
		this.usersFinishedCurrentPhase = this.usersFinishedCurrentPhase.filter((u) => u !== userToken);
		this.updateRoundAndPhaseData();
		this.skipIfDone();
	}

	/** Skips the videos that nobody captioned because their player is gone. */
	dropAbandonedVideos({ userData }) {
		const kept = this.roundData.videoAssignments.filter(({ userToken }) => {
			const player = this.players.find((player) => player.userToken === userToken);
			const { caption } = userData.find((data) => data.userToken === userToken)?.results ?? {};
			return caption || !player?.idle;
		});
		if (kept.length > 0) this.roundData.videoAssignments = kept;
	}

	/** Picks a curated video, avoiding repeats within a game while possible. */
	getFallbackVideo() {
		const shortURLS = [
			'https://www.youtube.com/shorts/x6iwZSURP44',
			'https://www.youtube.com/shorts/PF_eNg2DRHU',
			'https://www.youtube.com/shorts/u6e_YSVby3E',
			'https://www.youtube.com/shorts/sxmTTS4qros',
			'https://www.youtube.com/shorts/HiDGfFOzfnk',
			'https://www.youtube.com/shorts/IGaTcA3Y-CY',
			'https://www.youtube.com/shorts/tSE--hsBe-4',
			'https://www.youtube.com/shorts/63IX34q4Us0',
			'https://www.youtube.com/shorts/nzFabfxNCpE',
		];
		const used = this.gameData.rounds.flatMap((r) => r.videoAssignments.map((v) => v.video));
		const unused = shortURLS.filter((url) => !used.includes(url));
		const pool = unused.length > 0 ? unused : shortURLS;
		return pool[Math.floor(Math.random() * pool.length)];
	}

	notifyPlayers(event, data) {
		this.io.to(this.lobbyId).emit('notify_players', { event, data });
	}

	updateCurrentRoundIndex(index) {
		this.currentRoundIndex = index;
		this.updateRoundAndPhaseData();
	}

	updateCurrentPhaseIndex(index) {
		this.currentPhaseIndex = index;
		this.updateRoundAndPhaseData();
		this.currentPhaseKey = this.phaseData.key;

		// Once prompting is over, fill in players who did not get a video. Earlier would block submitted ones.
		if (this.roundData.phases[index - 1]?.key === 'prompt') {
			this.roundData.videoAssignments.forEach((assignment) => {
				if (!assignment.video) assignment.video = this.getFallbackVideo();
			});
		}

		const previousPhase = this.roundData.phases[index - 1];
		if (previousPhase?.key === 'caption') {
			previousPhase.firstFinished = this.usersFinishedCurrentPhase[0];
			this.dropAbandonedVideos(previousPhase);
		}

		// If its a transition phase key then don't reset usersFinishedCurrentPhaseArray so those phases can utilize its data
		if (!this.transitionPhaseKeys.includes(this.currentPhaseKey)) {
			this.usersFinishedCurrentPhase = [];
		} else if (this.currentPhaseKey === 'outro') {
			this.calculatePoints(this.roundData);
		}

		this.updateRoundAndPhaseData();
		this.notifyPlayers('users_finished', {
			usersFinished: [...this.usersFinishedCurrentPhase],
		});
	}
}

module.exports = GameManager;
