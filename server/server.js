const { createServer } = require('http');
const { Server } = require('socket.io');
const { customAlphabet } = require('nanoid');
const next = require('next');
const { join } = require('path');
const fs = require('fs');
const path = require('path');
const GameManager = require('./game/gameManager');
const { query } = require('./database');
const { addScore, getSessionUser } = require('./accounts');

const alphabet = '0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz';
const nanoid = customAlphabet(alphabet, 4);

const IDLE_AFTER = 10 * 1000; // Then the others stop waiting for a player who is away
const SEAT_HELD_FOR = 15 * 60 * 1000;
const EMPTY_LOBBY_HELD_FOR = 5 * 60 * 1000; // When everyone in it is away
const MAX_PLAYERS = 9;
const MAX_SPECTATORS = 20;
const MAX_ROUNDS = 8; // Matches the options in the lobby

const port = process.env.PORT || 3000;
const dev = process.env.NODE_ENV !== 'production';
const app = next({ dev });
const handle = app.getRequestHandler();

const lobbies = {}; // Maps lobby IDs to lobby details
const activeGames = {}; // Maps lobby IDs to active GameManager instances

app.prepare().then(() => {
	// Creates the tables. Games work without a database, and later requests retry.
	query('SELECT 1').catch((error) => console.error('Accounts are off:', error.code || error.name));

	const server = createServer((req, res) => handle(req, res));
	// Next 14 proxies upgrade requests with an absolute URL to any host (GHSA-c4j6-fc7j-m34r)
	server.on('upgrade', (req) => {
		if (!req.url.startsWith('/')) req.url = '/';
	});

	const io = new Server(server, { maxHttpBufferSize: 1e4 });

	io.on('connection', (socket) => {
		// Only the session cookie decides which account earns points
		getSessionUser(socket.handshake.headers.cookie)
			.then((user) => (socket.data.userId = user?.id))
			.catch(() => {});

		// A bad payload must not crash the process for every other lobby
		const on = (event, handler) =>
			socket.on(event, (data) => {
				try {
					handler(data ?? {});
				} catch (error) {
					console.error(`Error handling ${event}:`, error);
				}
			});
		// `userToken` is visible to the whole lobby, so only accept it from the socket in that seat
		const onSeat = (event, handler) =>
			on(event, (data) => {
				if (findSeat(data.lobbyId, data.userToken)?.id === socket.id) handler(data);
			});
		const onPlayer = (event, handler) =>
			onSeat(event, (data) => {
				if (findPlayerInLobby(data.lobbyId, data.userToken)) handler(data);
			});

		on('create_lobby', (data) => createLobby(socket, data, io));
		on('join_lobby', (data) => joinLobby(socket, data, io));
		on('leave_lobby', () => leaveLobby(socket, io));
		onPlayer('return_to_lobby', (data) => bringPartyToLobby(socket, data, io));
		onPlayer('update_player_name', (data) =>
			updatePlayerName(data.lobbyId, data.userToken, data.socket, data.playerName, io)
		);
		onPlayer('set_game_mode', (data) => setGameMode(socket, data, io));
		onPlayer('update_settings', (data) => updateSettings(data, io));
		on('fetch_lobby_details', (data) => fetchLobbyDetails(socket, data, io));
		onPlayer('avatar_selected', (data) => avatarSelected(socket, data, io));

		onSeat('game_page_loaded', (data) => handleGamePageLoaded(socket, data, io));
		// Create new GameManager object for new game and hash it with lobbyID as key
		onPlayer('start_game', (data) => startGame(data, io));
		// Generalized socket connection with standardized data format to delegate to lobbyID's active GameManager
		onSeat('game_action', (data) => {
			handleGameAction(socket, data);
		});

		on('disconnect', () => stepAway(socket, io));
		on('step_away', () => stepAway(socket, io));
		on('restore_session', (data) => restoreSession(socket, data, io));
		// Lets a phone that was asleep find out whether its connection survived
		socket.on('still_connected', (reply) => typeof reply === 'function' && reply());
	});

	server.listen(port, () => console.log(`> Ready on http://localhost:${port}`));
});

function handleGamePageLoaded(socket, { lobbyId, userToken }, io) {
	const lobby = lobbies[lobbyId];
	if (activeGames[lobbyId]) return;
	if (!lobby.starting) {
		// The party went back to the lobby while this player was away
		socket.emit('navigate_to_lobby', { path: `/lobby/${lobbyId}` });
		return;
	}

	if (findPlayerInLobby(lobbyId, userToken) && !lobby.gamePageLoaded.includes(userToken)) {
		lobby.gamePageLoaded.push(userToken);
	}
	io.to(lobbyId).emit('users_loaded_game_page', lobby.gamePageLoaded);
	// Send signal to /lobby/${lobbyId} to move pages if a player missed the first signal
	io.to(lobbyId).emit('navigate_to_game', { path: `/game/${lobbyId}` });
	startWhenLoaded(lobbyId, io);
}

/** Starts the game once every player who is around has loaded the game page. */
function startWhenLoaded(lobbyId, io) {
	const lobby = lobbies[lobbyId];
	if (!lobby?.starting || lobby.gamePageLoaded.length === 0) return;
	if (lobby.members.some((m) => !m.idle && !lobby.gamePageLoaded.includes(m.userToken))) return;

	lobby.starting = false;
	activeGames[lobbyId] = new GameManager({
		lobbyId: lobbyId,
		io: io,
		players: lobby.members,
		hostUserToken: lobby.hostUserToken,
		gameMode: lobby.gameMode,
		rounds: lobby.settings.rounds,
		saveScores: (finalScores) => saveScores(lobby, finalScores, io),
	});
	activeGames[lobbyId].startNewGame();
}

/** Adds final scores to the accounts behind each seat. An account in several seats gets its best score once. */
function saveScores({ members, accounts }, finalScores, io) {
	const best = {};
	members.forEach(({ id, userToken }) => {
		const socket = io.sockets.sockets.get(id);
		const userId = socket ? socket.data.userId : accounts[userToken];
		if (userId) best[userId] = Math.max(best[userId] ?? 0, finalScores[userToken].pts.total);
	});
	Object.entries(best).forEach(([userId, points]) => {
		addScore(userId, points).catch((error) =>
			console.error('Saving a score failed:', error.code || error.name)
		);
	});
}

/**
 * Gives a seat back to whoever held it, also in a new tab or after leaving a running game.
 * @returns {boolean} whether this browser has a seat in the lobby
 */
function restoreSession(socket, { lobbyId, userToken }, io) {
	const lobby = lobbies[lobbyId];
	const seat = findSeat(lobbyId, userToken);
	const { secret } = socket.handshake.auth;
	if (!seat || !secret || lobby.secrets[userToken] !== secret) return false;

	const otherTab = seat.id !== socket.id && io.sockets.sockets.get(seat.id);
	if (otherTab) {
		otherTab.leave(lobbyId);
		otherTab.emit('seat_moved');
	}

	Object.assign(seat, { id: socket.id, away: null, idle: false, left: false });
	// Whoever made the lobby hosts it again after a break
	if (userToken === lobby.creator) lobby.hostUserToken = userToken;
	socket.join(lobbyId);
	updateLobby(lobbyId, io);
	activeGames[lobbyId]?.resync(socket);
	return true;
}

/** Holds the seats of someone who closed the page, lost the connection, or switched apps. */
function stepAway(socket, io) {
	findSeats(socket).forEach(([lobbyId, seat]) => {
		const since = Date.now();
		seat.away = since;
		lobbies[lobbyId].accounts[seat.userToken] = socket.data.userId;
		updateLobby(lobbyId, io);

		const whenStillAway = (delay, callback) =>
			setTimeout(() => {
				if (seat.away === since && findSeat(lobbyId, seat.userToken) === seat) callback();
			}, delay).unref();
		whenStillAway(IDLE_AFTER, () => stopWaitingFor(lobbyId, seat, io));
		whenStillAway(EMPTY_LOBBY_HELD_FOR, () => {
			if (lobbies[lobbyId].members.every(({ away }) => away)) closeLobby(lobbyId, io);
		});
		whenStillAway(SEAT_HELD_FOR, () => removeSeat(lobbyId, seat, io));
	});
}

/** Lets the others go on without a player, who can still come back. */
function stopWaitingFor(lobbyId, seat, io) {
	seat.idle = true;
	updateLobby(lobbyId, io);
	startWhenLoaded(lobbyId, io);
	activeGames[lobbyId]?.skipIfDone();
}

/** Passes the host role on while the host is away. */
function updateHost(lobby) {
	const isHost = ({ userToken }) => userToken === lobby.hostUserToken;
	if (lobby.members.some((member) => isHost(member) && !member.away)) return;
	const next =
		lobby.members.find((member) => !member.away) ?? lobby.members.find(isHost) ?? lobby.members[0];
	lobby.hostUserToken = next.userToken;
}

/** Returns the seat of a player or a spectator. */
function findSeat(lobbyId, userToken) {
	const lobby = lobbies[lobbyId];
	if (!lobby) return undefined;
	return [...lobby.members, ...lobby.spectators].find((seat) => seat.userToken === userToken);
}

/** Returns the lobby ID and seat of every seat a connection holds. */
function findSeats(socket) {
	return Object.entries(lobbies).flatMap(([lobbyId, { members, spectators }]) =>
		[...members, ...spectators].filter(({ id }) => id === socket.id).map((seat) => [lobbyId, seat])
	);
}

// Searches for a player in a lobby using their user token and returns the player object or null if not found.
function findPlayerInLobby(lobbyId, userToken) {
	const lobby = lobbies[lobbyId];
	if (!lobby) return null; // Return null if the lobby doesn't exist.
	const player = lobby.members.find((member) => member.userToken === userToken);
	return player || null; // Return the found player or null if not found.
}

const isUserToken = (value) => typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);

const cleanName = (name) => String(name).slice(0, 12);

// Creates a new lobby with a unique ID and adds the host as the first member.
function createLobby(socket, { hostUserToken, playerName }, io) {
	if (!isUserToken(hostUserToken)) return;
	leaveLobby(socket, io);

	/* Generate unique lobby ID with 4 digits (no underscores or hyphens), 62! possible combinations */
	let lobbyId = nanoid();
	// If the lobbyId is already in use create a new one until it isn't already used
	while (lobbies[lobbyId]) {
		lobbyId = nanoid();
	}

	getRandomAvatars(12, (err, range) => {
		if (err) {
			socket.emit('error', 'Failed to initialize avatar range.');
			return;
		}

		lobbies[lobbyId] = {
			hostUserToken: hostUserToken, // Store the host's user token.
			creator: hostUserToken,
			gameMode: 'Standard',
			settings: { spectators: true, spectatorVotes: false, rounds: 3 },
			starting: false, // Whether players are loading the game page
			gamePageLoaded: [], // Store array of players who have successfully loaded game page
			members: [
				{
					id: socket.id,
					name: cleanName(playerName),
					userToken: hostUserToken,
					avatar: null,
				},
			],
			spectators: [], // People who joined during a game
			avatars: range,
			takenAvatars: {},
			secrets: { [hostUserToken]: socket.handshake.auth.secret }, // Never sent to clients
			accounts: {}, // Of players whose connection dropped, so they still earn points
		};
		socket.join(lobbyId); // Add the host's socket to the lobby room.
		updateLobby(lobbyId, io); // Update all clients with the new lobby details.
		socket.emit('lobby_created', { lobbyId, hostUserToken }); // Notify the host that the lobby has been created.
	});
}

// Allows a player to join an existing lobby if it exists and they are not already a member.
function joinLobby(socket, { lobbyId, playerName, userToken }, io) {
	if (!isUserToken(userToken)) return;

	const lobby = lobbies[lobbyId];
	if (!lobby) {
		socket.emit('error_joining', 'Lobby does not exist.'); // Inform the player if the lobby doesn't exist.
		return;
	}

	const joined = () =>
		socket.emit('lobby_joined', {
			lobbyId,
			gameMode: lobby.gameMode,
			inGame: isInGame(lobbyId),
		});

	// Already has a seat here, for example after typing the code again
	if (findSeat(lobbyId, userToken)) {
		if (restoreSession(socket, { lobbyId, userToken }, io)) joined();
		return;
	}

	leaveLobby(socket, io); // One seat per connection

	if (activeGames[lobbyId]) {
		if (!lobby.settings.spectators) {
			socket.emit('error_joining', 'Game in progress.');
			return;
		}
		if (lobby.spectators.length >= MAX_SPECTATORS) {
			socket.emit('error_joining', 'Lobby is full.');
			return;
		}
		lobby.secrets[userToken] = socket.handshake.auth.secret;
		lobby.spectators.push({ id: socket.id, name: cleanName(playerName), userToken, avatar: null });
		socket.join(lobbyId);
		updateLobby(lobbyId, io);
		joined();
		return;
	}

	if (lobby.members.length >= MAX_PLAYERS) {
		socket.emit('error_joining', 'Lobby is full.'); // Inform the player if the lobby is full.
		return;
	}

	// Add the new player to the lobby members list.
	addLobbyMember(socket, {
		id: socket.id,
		lobbyId: lobbyId,
		name: cleanName(playerName),
		userToken: userToken,
		avatar: lobby.avatar,
	});

	socket.join(lobbyId); // Add the player's socket to the lobby room.
	updateLobby(lobbyId, io); // Update all clients with the new lobby details.
	joined(); // Notify the player that they have joined the lobby.
}

function addLobbyMember(socket, { lobbyId, name, userToken, avatar }) {
	const lobby = lobbies[lobbyId];
	try {
		lobby.secrets[userToken] = socket.handshake.auth.secret;
		lobby.members.push({
			id: socket.id,
			name: name,
			userToken: userToken,
			avatar: avatar || null,
		});
	} catch (error) {
		socket.emit('lobby_error', {
			message: `Error adding user ${userToken} to lobby:  ${error},`,
		});
	}
}

function bringPartyToLobby(socket, { lobbyId, userToken }, io) {
	const lobby = lobbies[lobbyId];
	if (lobby) {
		const isRequestByHost = lobby.hostUserToken === userToken;
		if (!isRequestByHost) return;

		if (activeGames[lobbyId]) {
			io.to(lobbyId).emit('navigate_to_lobby', {
				path: `/lobby/${lobbyId}`,
			});

			activeGames[lobbyId].stop();
			delete activeGames[lobbyId];
			dropPlayersWhoLeft(lobby);
			// Spectators can play the next game
			lobby.members.push(
				...lobby.spectators.splice(0, MAX_PLAYERS - lobby.members.length)
			);
			updateLobby(lobbyId, io);
		}
	}
	return null; // Return null if the lobby is not found
}

/** Frees the seats that were only held in case those players came back to the same game. */
function dropPlayersWhoLeft(lobby) {
	lobby.members
		.filter(({ left }) => left)
		.forEach((member) => {
			lobby.members.splice(lobby.members.indexOf(member), 1);
			freeAvatar(lobby, member);
		});
}

function freeAvatar(lobby, { userToken }) {
	Object.keys(lobby.takenAvatars).forEach((avatar) => {
		if (lobby.takenAvatars[avatar] === userToken) delete lobby.takenAvatars[avatar];
	});
}

const isInGame = (lobbyId) => Boolean(activeGames[lobbyId] || lobbies[lobbyId]?.starting);

// Sends updated lobby details to all clients in the lobby.
function updateLobby(lobbyId, io) {
	const lobby = lobbies[lobbyId];
	const game = activeGames[lobbyId];
	if (!lobby) return; // Do nothing if the lobby doesn't exist.
	updateHost(lobby);
	io.to(lobbyId).emit('update_lobby', {
		members: lobby.members,
		spectators: lobby.spectators,
		settings: lobby.settings,
		hostUserToken: lobby.hostUserToken,
		gameMode: lobby.gameMode,
		takenAvatars: lobby.takenAvatars,
	});

	if (!game) return;
	game.gameData.hostUserToken = lobby.hostUserToken;
}

/** Handles someone leaving on purpose. During a game their seat stays, so they can come back to it. */
function leaveLobby(socket, io) {
	findSeats(socket).forEach(([lobbyId, seat]) => {
		const lobby = lobbies[lobbyId];
		socket.leave(lobbyId);

		const othersArePlaying = lobby.members.some((member) => member !== seat && !member.left);
		if (activeGames[lobbyId]?.gameActive && lobby.members.includes(seat) && othersArePlaying) {
			seat.left = true;
			seat.away = Date.now();
			stopWaitingFor(lobbyId, seat, io);
		} else {
			removeSeat(lobbyId, seat, io);
		}
	});
}

function closeLobby(lobbyId, io) {
	activeGames[lobbyId]?.stop();
	delete activeGames[lobbyId];
	delete lobbies[lobbyId];
	io.to(lobbyId).emit('error_fetching_lobby_details', 'Lobby does not exist.');
}

/** Frees a seat for good. Deletes the lobby with its last player. */
function removeSeat(lobbyId, seat, io) {
	const lobby = lobbies[lobbyId];
	const seats = lobby.members.includes(seat) ? lobby.members : lobby.spectators;
	seats.splice(seats.indexOf(seat), 1);
	delete lobby.secrets[seat.userToken];
	freeAvatar(lobby, seat);

	if (lobby.members.every(({ left }) => left)) {
		closeLobby(lobbyId, io);
		return;
	}

	if (seats === lobby.members) activeGames[lobbyId]?.removePlayer(seat.userToken);
	updateLobby(lobbyId, io); // Update all clients with the new lobby details.
	startWhenLoaded(lobbyId, io);
}

function startGame({ lobbyId, userToken }, io) {
	const lobby = lobbies[lobbyId];
	if (lobby && lobby.hostUserToken === userToken) {
		if (!activeGames[lobbyId]) {
			lobby.starting = true;
			lobby.gamePageLoaded = [];
			// Send players to game page
			io.to(lobbyId).emit('navigate_to_game', {
				path: `/game/${lobbyId}`,
			});
		} else {
			// If there is a winner (meaning the game is over) allow restart
			if (!activeGames[lobbyId].gameActive) {
				dropPlayersWhoLeft(lobby);
				updateLobby(lobbyId, io);
				activeGames[lobbyId].hostUserToken = userToken;
				activeGames[lobbyId].startNewGame();
			}
		}
	} else {
		io.to(lobbyId).emit('start_game_error', 'Only the host can start the game.');
	}
}

// Fetches and sends the details of a specific lobby to a requesting client.
function fetchLobbyDetails(socket, { lobbyId }, io) {
	const lobby = lobbies[lobbyId];
	if (!lobby) {
		socket.emit('error_fetching_lobby_details', 'Lobby does not exist.');
		return;
	}

	socket.emit('lobby_details', {
		members: lobby.members,
		spectators: lobby.spectators,
		settings: lobby.settings,
		hostUserToken: lobby.hostUserToken,
		gameMode: lobby.gameMode,
		inGame: isInGame(lobbyId),
		avatars: lobby.avatars,
		takenAvatars: lobby.takenAvatars,
	});
}

function setGameMode(socket, { lobbyId, userToken, gameMode }, io) {
	const lobby = lobbies[lobbyId];
	if (lobby && userToken === lobby.hostUserToken) {
		// Ensure only the host can change the mode
		lobby.gameMode = gameMode;
		updateLobby(lobbyId, io);
	} else {
		socket.emit('error_setting_game_mode', 'Only the host can change the game mode.');
	}
}

/** Changes who may watch and how long the game is. Only the host can. */
function updateSettings({ lobbyId, userToken, settings }, io) {
	const lobby = lobbies[lobbyId];
	if (userToken !== lobby.hostUserToken) return;
	const rounds = settings?.rounds;
	const validRounds = Number.isInteger(rounds) && rounds >= 1 && rounds <= MAX_ROUNDS;
	lobby.settings = {
		spectators: Boolean(settings?.spectators),
		spectatorVotes: Boolean(settings?.spectators && settings.spectatorVotes),
		rounds: validRounds ? rounds : lobby.settings.rounds,
	};
	updateLobby(lobbyId, io);
}

function handleGameAction(socket, { lobbyId, key, userToken, isFinished, data }) {
	const gameManager = activeGames[lobbyId];
	if (gameManager) {
		try {
			if (!findPlayerInLobby(lobbyId, userToken)) {
				const canVote = lobbies[lobbyId].settings.spectatorVotes && key === 'vote';
				if (canVote) gameManager.handleSpectatorVote(userToken, data.vote);
				return;
			}
			gameManager.handlePlayerAction(key, userToken, isFinished, data);
		} catch (error) {
			console.error('Error handling action:', error);
			socket.emit('error', { message: 'Error processing action' });
		}
	} else {
		socket.emit('error', { message: 'Game session not found.' });
	}
}

function getRandomAvatars(count, callback) {
	const avatarDirectory = path.join(__dirname, '..', 'public', 'avatars');

	fs.readdir(avatarDirectory, (err, files) => {
		if (err) {
			console.error('Error accessing avatar directory:', err);
			callback(err);
			return;
		}

		// filter only .png files
		const pngFiles = files.filter((file) => file.endsWith('.png'));

		const totalAvatars = pngFiles.length;
		if (totalAvatars < count) {
			console.error('Not enough avatars to select from.');
			callback(new Error('Not enough avatars to select from.'));
			return;
		}

		// accounts for client /public/ path
		const publicFilePath = pngFiles.map((file) => `/avatars/${file}`);

		// shuffle and pick `count` avatars
		const shuffledFiles = publicFilePath.sort(() => 0.5 - Math.random());
		const selectedAvatars = shuffledFiles.slice(0, count);

		callback(null, selectedAvatars);
	});
}

// Fetches and sends the details of a specific lobby to a requesting client.
function avatarSelected(socket, { lobbyId, userToken, avatarSrc }, io) {
	const lobby = lobbies[lobbyId];
	if (!lobby?.avatars.includes(avatarSrc)) {
		socket.emit('error', 'Avatar not found.');
		return;
	}

	// Update taken avatars in the server-side state
	const takenAvatars = lobby.takenAvatars || {};
	// Remove previous avatar selection
	for (const key in takenAvatars) {
		if (takenAvatars[key] === userToken) {
			delete takenAvatars[key];
		}
	}

	// Assign the new avatar
	takenAvatars[avatarSrc] = userToken;
	lobby.takenAvatars = takenAvatars;
	lobby.members.find((player) => player.userToken === userToken).avatar = avatarSrc;

	updateLobby(lobbyId, io);

	socket.emit('avatar_selection_response', {
		success: true,
		message: 'Avatar selected successfully.',
	});
}

// Updates the name of a player in a lobby.
function updatePlayerName(lobbyId, userToken, socket, playerName, io) {
	const lobby = lobbies[lobbyId];
	const member = findPlayerInLobby(lobbyId, userToken);

	const nameExists = lobby.members.some(
		(member) =>
			member.name.toLowerCase() === playerName.toLowerCase() && member.userToken !== userToken
	);

	if (nameExists) {
		if (socket) {
			socket.emit('update_name_error', 'Name is already taken by another player.');
		}
		return;
	}
	if (member && playerName) {
		member.name = cleanName(playerName); // Update the player's name.
		updateLobby(lobbyId, io); // Update all clients with the new lobby details.
	}
}
