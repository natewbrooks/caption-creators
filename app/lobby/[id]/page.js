'use client';
import { FixedSizeList as List } from 'react-window';
import { useParams, useRouter } from 'next/navigation';
import { useState, useEffect, useCallback } from 'react';
import { FaPencil, FaCheck, FaChevronDown, FaCopy } from 'react-icons/fa6';
import { LuUnplug } from 'react-icons/lu';
import TopBar from '@/app/components/game/modules/TopBar';
import Image from 'next/image';
import { useAuth } from '@/app/contexts/UserAuthContext';
import LobbyInfoSelectModal from '@/app/components/lobby/LobbyInfoSelectModal';
import AutoSizer from 'react-virtualized-auto-sizer';
import DropdownNotification from '@/app/components/game/modules/DropdownNotification';
import { useSocket } from '@/app/contexts/SocketContext';
import ActionAlertModal from '@/app/components/game/modules/ActionAlertModal';
import ShareButton from '@/app/components/game/modules/ShareButton';
import { FaWalking } from 'react-icons/fa';
import { BiSolidTrafficCone } from 'react-icons/bi';
import gameModesData from '@/server/game/gameModes.json';

function PlayerRow({ index, style, data }) {
	const player = data.players[index];
	const isHost = player.userToken === data.hostUserToken;
	const isCurrentUser = player.userToken === data.userToken;
	const editingName = data.editingName;
	const setPlayerName = data.setPlayerName;
	const handlePlayerNameSubmit = data.handlePlayerNameSubmit;
	const setEditingName = data.setEditingName;
	const playerName = data.playerName;
	const takenAvatars = data.takenAvatars;
	const avatars = data.avatars;
	const playerAvatar = Object.keys(takenAvatars).find(
		(key) => takenAvatars[key] === player.userToken
	);

	return (
		<li
			style={style}
			className={`py-2 ${
				index % 2 === 0 ? 'bg-darkAccent' : 'bg-dark'
			} relative w-full font-manga text-3xl flex space-x-2 justify-center text-center items-center rounded-md`}>
			{player.away && (
				<LuUnplug
					size={18}
					title='Away'
					className='absolute right-4 text-red-300'
				/>
			)}
			<div className={`relative w-fit flex justify-center items-center `}>
				<div
					className={`relative flex flex-col items-center justify-center ${
						playerAvatar && (isHost || isCurrentUser) ? '-translate-y-2' : ''
					}`}>
					{playerAvatar && (
						<div className='relative w-[40px] h-[40px] md:w-[42px] md:h-[42px]'>
							<Image
								src={playerAvatar}
								fill={true}
								className={`outline-dark outline-2 outline rounded-full`}
								alt={`Selected Player Avatar ${index + 1}`}
								priority={true}
							/>
						</div>
					)}

					<div
						style={{ width: !playerAvatar ? 48 : '', height: !playerAvatar ? 48 : '' }}
						className={`${
							isHost ? 'text-green-300' : isCurrentUser ? 'text-yellow-300' : ''
						} select-none  ${
							playerAvatar ? '-bottom-[1.55rem] md:-bottom-[1.85rem] absolute' : 'translate-y-3'
						} font-sunny text-xl md:text-2xl`}>
						{isHost ? 'HOST' : isCurrentUser ? 'YOU' : ''}
					</div>
				</div>

				<div className={`px-4`}>
					{isCurrentUser && editingName ? (
						<input
							type='text'
							value={playerName}
							onChange={(e) => setPlayerName(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === 'Enter') {
									handlePlayerNameSubmit();
									setEditingName(false);
								}
							}}
							placeholder={player.name}
							maxLength={12}
							className='w-[180px] h-[30px] outline-none text-2xl md:text-3xl text-center  font-manga bg-white/10 rounded-md text-white placeholder:text-white/50'
						/>
					) : (
						<span className='w-[180px] h-[30px] flex justify-center text-2xl md:text-3xl items-center'>
							{player.name}
						</span>
					)}
				</div>
				{isCurrentUser && (
					<div className='select-none outline-none absolute bottom-4 -right-3 flex items-center justify-center'>
						{editingName ? (
							<FaCheck
								onClick={() => {
									handlePlayerNameSubmit();
									setEditingName(false);
								}}
								tabIndex={0}
								size={14}
								className='cursor-pointer sm:hover:opacity-50 sm:active:scale-95'
							/>
						) : (
							<FaPencil
								onClick={() => {
									setEditingName(true);
								}}
								size={14}
								className='cursor-pointer sm:hover:opacity-50 sm:active:scale-95'
							/>
						)}
					</div>
				)}
			</div>
		</li>
	);
}

/** A setting only the host sees. */
const LobbyToggle = ({ label, checked = false, disabled = false, onChange }) => (
	<label
		className={`flex items-center justify-center gap-2 text-white leading-none ${
			disabled ? 'opacity-40' : 'cursor-pointer'
		}`}>
		<span className='relative w-4 h-4'>
			<input
				type='checkbox'
				checked={checked}
				disabled={disabled}
				onChange={onChange}
				className='block w-4 h-4 appearance-none enabled:cursor-pointer rounded-sm bg-white/20 checked:bg-green-300'
			/>
			{checked && (
				<FaCheck
					size={10}
					className='absolute inset-0 m-auto text-dark pointer-events-none'
				/>
			)}
		</span>
		<span className='translate-y-0.5'>{label}</span>
	</label>
);

export default function LobbyPage() {
	const { id: lobbyId } = useParams();
	const [players, setPlayers] = useState([]);
	const [playerName, setPlayerName] = useState('');
	const { socket, userToken } = useSocket();
	const [editingName, setEditingName] = useState(false);
	const [showLinkCopied, setShowLinkCopied] = useState(false);
	const [spectators, setSpectators] = useState([]);
	const [settings, setSettings] = useState({});
	const [hostUserToken, setHostUserToken] = useState(null);
	const [selectedMode, setSelectedMode] = useState('Standard');
	const [avatars, setAvatars] = useState([]);
	const [takenAvatars, setTakenAvatars] = useState({});
	const [currentAvatar, setCurrentAvatar] = useState('');
	const [showEntryPrompt, setShowEntryPrompt] = useState(true);
	const [hasGameStarted, setHasGameStarted] = useState(false);
	const [error, setError] = useState('');
	const [lobbyError, setLobbyError] = useState('');
	const { currentUser, loading } = useAuth();
	const router = useRouter();

	useEffect(() => {
		// Clear pre-existing intervals
		const intervalIds = new Set();
		const originalSetInterval = window.setInterval;

		window.setInterval = function (...args) {
			const id = originalSetInterval.apply(window, args);
			intervalIds.add(id);
			return id;
		};

		// Clear intervals on page load
		window.onload = () => {
			for (const id of intervalIds) {
				clearInterval(id);
			}
		};
	}, []);

	useEffect(() => {
		// Takes back this player's seat first, if they had one
		const fetchLobby = () => {
			socket.emit('restore_session', { lobbyId, userToken });
			socket.emit('fetch_lobby_details', { lobbyId });
		};
		const openGame = () => router.replace(`/game/${lobbyId}`);
		if (lobbyId && socket && !loading) {
			if (socket.connected) fetchLobby();
			socket.on('connect', fetchLobby);
			socket.on('error_fetching_lobby_details', setLobbyError);
			socket.on('error_joining', setLobbyError);
			socket.on('lobby_details', (lobby) => {
				const isMe = (player) => player.userToken === userToken;
				// Opened from a shared link, or the seat was lost while offline
				if (![...lobby.members, ...lobby.spectators].some(isMe)) {
					socket.emit('join_lobby', { lobbyId, playerName: currentUser?.username || 'Anonymous', userToken });
				} else if (lobby.inGame) {
					openGame();
				}
				setPlayers(lobby.members);
				setSpectators(lobby.spectators);
				setSettings(lobby.settings);
				setHostUserToken(lobby.hostUserToken);
				setSelectedMode(lobby.gameMode); // Set the game mode
				setTakenAvatars(lobby.takenAvatars);
				setAvatars(lobby.avatars);

				const playerAvatar = lobby.members.find(isMe)?.avatar;
				if (playerAvatar) {
					setCurrentAvatar(playerAvatar);
					setShowEntryPrompt(false); // Back from a break or a game
				}
			});

			socket.on('update_lobby', ({ members, spectators, settings, hostUserToken, gameMode, takenAvatars }) => {
				setPlayers(members);
				setSpectators(spectators);
				setSettings(settings);
				setHostUserToken(hostUserToken);
				setSelectedMode(gameMode); // Update the game mode
				setTakenAvatars(takenAvatars);
			});

			socket.on('lobby_joined', ({ gameMode, inGame }) => {
				setSelectedMode(gameMode); // Set the game mode when a new player joins
				if (inGame) openGame();
			});
		}

		return () => {
			socket.off('connect', fetchLobby);
			socket.off('error_fetching_lobby_details');
			socket.off('error_joining', setLobbyError);
			socket.off('lobby_details');
			socket.off('update_lobby');
			socket.off('lobby_joined');
		};
	}, [lobbyId, userToken, setTakenAvatars, socket, loading]);

	useEffect(() => {
		if (lobbyId && socket) {
			// Navigate to /game/[id] when game start
			socket.on('navigate_to_game', ({ path }) => {
				if (path) {
					console.log(`Navigating to ${path}`);
					router.push(path);
					setHasGameStarted(true);
				}
			});

			return () => {
				socket.off('navigate_to_game');
			};
		}
	}, []);

	const handlePlayerNameSubmit = useCallback(() => {
		if (playerName.trim()) {
			const newName = playerName.trim();
			setPlayerName(newName); // Set state only once per submit to avoid triggering re-renders

			const updatedPlayers = players.map((player) => {
				if (player.userToken === userToken) {
					return { ...player, name: newName };
				}
				return player;
			});

			setPlayers(updatedPlayers);
			socket.emit('update_player_name', { lobbyId, userToken, playerName: newName });
		}
	}, [playerName, players, userToken, lobbyId]);

	const handleGameStart = () => {
		console.log('Preparing to start game for lobby ' + lobbyId);
		socket.emit('start_game', { lobbyId, userToken });
	};

	const handleLobbyIdCopy = () => {
		navigator.clipboard.writeText(lobbyId).then(
			() => {
				setShowLinkCopied(true);
				setTimeout(() => {
					setShowLinkCopied(false);
				}, 3000);
			},
			() => {
				console.error('Failed to copy lobby ID to clipboard.');
			}
		);
	};

	const handleGameModeSelect = (newGameMode) => {
		setSelectedMode(newGameMode); // Update local state immediately for responsiveness
		if (hostUserToken === userToken) {
			socket.emit('set_game_mode', { lobbyId, userToken, gameMode: newGameMode }, (response) => {
				// Handle acknowledgment or error
				if (!response.success) {
					console.error('Failed to set game mode:', response.message);
					setSelectedMode(gameModesData.gameModes[0].name); // Revert to original or default if error
				}
			});
		}
	};

	const changeSetting = (key, value) => {
		const newSettings = { ...settings, [key]: value };
		setSettings(newSettings); // Responds right away, the server then confirms
		socket.emit('update_settings', { lobbyId, userToken, settings: newSettings });
	};

	const handleAvatarSelect = (avatarSrc) => {
		if (takenAvatars[avatarSrc] && takenAvatars[avatarSrc] !== userToken) {
			alert('This avatar is already taken. Please choose another.');
			return;
		}

		// Create a copy of taken avatars and update it
		const updatedTakenAvatars = { ...takenAvatars };
		// Remove previous avatar selection of the current user
		for (const key in updatedTakenAvatars) {
			if (updatedTakenAvatars[key] === userToken) {
				delete updatedTakenAvatars[key];
			}
		}

		updatedTakenAvatars[avatarSrc] = userToken;
		setTakenAvatars(updatedTakenAvatars); // Update the state with the new avatars
		setCurrentAvatar(avatarSrc); // Update the current avatar state

		socket.emit('avatar_selected', {
			lobbyId,
			userToken,
			avatarSrc,
		});
	};

	return (
		<div className={`w-full h-full flex flex-col items-center`}>
			<DropdownNotification
				shown={showLinkCopied}
				text={'LOBBY ID COPIED TO CLIPBOARD!'}
				bgColorClass={`bg-green-300`}
			/>
			<TopBar
				backButtonGoHome={true}
				backButtonText={'EXIT LOBBY'}>
				<ShareButton lobbyId={lobbyId} />
			</TopBar>
			{lobbyError && (
				<ActionAlertModal
					header={lobbyError.toUpperCase()}
					subtext={'RETURN HOME'}
					Icon={BiSolidTrafficCone}
					bgColorClass={`bg-red-300`}
					onClick={() => router.push('/')}
				/>
			)}
			{hasGameStarted && (
				<ActionAlertModal
					header={'HOST STARTED GAME'}
					subtext={'MOVING TO PAGE...'}
					Icon={FaWalking}
					isDelayed
				/>
			)}
			<div
				id='lobby-header '
				className={`flex flex-col space-y-1 mt-2 mb-2 md:mb-4 leading-none justify-center text-center`}>
				<div className={`relative`}>
					<div className={`flex space-x-2 w-full items-center justify-center whitespace-nowrap`}>
						<h1
							data-text={`Lobby ID`}
							className='font-sunny text-[2rem] sm:text-[3.4rem] select-none'>
							Lobby ID
						</h1>
						<h1
							data-text={`${lobbyId}`}
							className='text-3xl sm:text-5xl flex font-manga select-text text-yellow-300'>
							{lobbyId}
						</h1>
						<button
							aria-label='Copy lobby ID'
							onClick={handleLobbyIdCopy}
							className='bg-dark p-2 rounded-full text-white sm:hover:opacity-50 sm:active:scale-95'>
							<FaCopy size={18} />
						</button>
					</div>

				</div>
				<div className={`flex w-full justify-center space-x-2 whitespace-nowrap`}>
					<h1
						data-text={`~`}
						className='hidden md:block font-manga text-xl sm:text-3xl select-none'>
						<span className={`text-green-300`}>~</span>
					</h1>
					<h1
						data-text={`${players.length}/9 PLAYERS`}
						className='font-manga text-xl sm:text-3xl select-none'>
						{players.length}/9 PLAYERS{' '}
					</h1>
					<h1
						data-text={`•`}
						className='font-manga text-xl sm:text-3xl select-none'>
						<span className={`text-green-300`}>•</span>
					</h1>
					<div className={`relative w-fit flex justify-center items-center`}>
						<h1
							data-text={selectedMode.toUpperCase()}
							className='font-manga text-xl sm:text-3xl select-none'>
							{selectedMode.toUpperCase()}
						</h1>
						{hostUserToken === userToken && (
							<>
								<div className='bg-dark p-1 ml-1 rounded-full'>
									<FaChevronDown size={14} />
								</div>
								{/* Invisible, since a visible select is as wide as its longest option */}
								<select
									aria-label='Game mode'
									className='absolute inset-0 w-full opacity-0 cursor-pointer'
									value={selectedMode}
									onChange={(e) => handleGameModeSelect(e.target.value)}>
									{gameModesData.gameModes.map((mode) => (
										<option
											key={mode.name}
											value={mode.name}
											className={`bg-dark text-white`}>
											{mode.name.toUpperCase()}
										</option>
									))}
								</select>
							</>
						)}
					</div>
					<h1
						data-text={`~`}
						className='hidden md:block font-manga text-xl sm:text-3xl select-none'>
						<span className={`text-green-300`}>~</span>
					</h1>
				</div>
				{userToken === hostUserToken && !showEntryPrompt && (
					<div className='flex justify-center items-center gap-x-3 sm:gap-x-6 w-fit mx-auto px-2 py-1 rounded-md bg-dark font-manga whitespace-nowrap text-base sm:text-lg md:text-xl'>
						<label className='flex items-center gap-2 text-white leading-none'>
							<span className='translate-y-0.5'>ROUNDS</span>
							<select
								value={settings.rounds}
								onChange={(e) => changeSetting('rounds', Number(e.target.value))}
								className='appearance-none cursor-pointer outline-none rounded-sm bg-green-300 text-dark text-center text-base w-[18px] h-[18px]'>
								{[1, 2, 3, 4, 5, 6, 7, 8].map((count) => (
									<option
										key={count}
										className='bg-dark text-white'>
										{count}
									</option>
								))}
							</select>
						</label>
						<LobbyToggle
							label='SPECTATORS'
							checked={settings.spectators}
							onChange={(e) => changeSetting('spectators', e.target.checked)}
						/>
						<LobbyToggle
							label='CAN VOTE'
							checked={settings.spectators && settings.spectatorVotes}
							disabled={!settings.spectators}
							onChange={(e) => changeSetting('spectatorVotes', e.target.checked)}
						/>
					</div>
				)}
			</div>

			{!showEntryPrompt || spectators.some((s) => s.userToken === userToken) ? (
				<>
					<div
						className={`flex flex-col w-full max-w-[600px] max-h-[800px] h-full p-2 bg-dark rounded-md outline outline-2 outline-darkAccent`}>
						<div className={`h-full w-full `}>
							<AutoSizer>
								{({ height, width }) => (
									<>
										<List
											width={width}
											height={height}
											itemCount={players.length}
											itemSize={84}
											itemData={{
												players,
												hostUserToken,
												editingName,
												setPlayerName,
												handlePlayerNameSubmit,
												setEditingName,
												userToken,
												playerName,
												takenAvatars,
												avatars,
											}}>
											{PlayerRow}
										</List>
									</>
								)}
							</AutoSizer>
						</div>
						<div className={`z-20`}>
							{userToken === hostUserToken ? (
								<div
									onClick={handleGameStart}
									className={`bg-dark flex w-full select-none justify-center text-center p-2 md:p-4 font-sunny text-3xl xl:text-4xl cursor-pointer outline-green-300 sm:hover:outline-white sm:active:scale-95 outline outline-2 rounded-md text-white `}>
									{players.length >= 2 ? 'START GAME' : 'START SOLO GAME'}
								</div>
							) : (
								players.length >= 2 && (
									<div
										className={`bg-dark  cursor-not-allowed select-none flex w-full justify-center text-center p-2 md:p-4 font-sunny text-3xl xl:text-4xl ${
											players.length >= 2 ? 'outline-yellow-300' : 'outline-red-300'
										} outline outline-2 rounded-md text-white`}>
										{players.length >= 2
											? 'WAITING FOR HOST TO START GAME'
											: '2+ PLAYERS TO START GAME'}
									</div>
								)
							)}
						</div>
					</div>
				</>
			) : (
				<div className={`flex flex-col w-full max-w-[600px] max-h-[800px] h-full`}>
					<LobbyInfoSelectModal
						avatars={avatars}
						takenAvatars={takenAvatars}
						userToken={userToken}
						players={players}
						playerName={playerName}
						setPlayerName={setPlayerName}
						handlePlayerNameSubmit={handlePlayerNameSubmit}
						handleAvatarSelect={handleAvatarSelect}
						setShowEntryPrompt={setShowEntryPrompt}
						currentAvatar={currentAvatar}
						currentUser={currentUser}
						hostUserToken={hostUserToken}
						error={error}
					/>
				</div>
			)}
		</div>
	);
}
