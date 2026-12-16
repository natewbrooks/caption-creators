'use client';
import { useParams, useRouter } from 'next/navigation';
import { useState, useEffect, useRef } from 'react';
import TopBar from '@/app/components/game/modules/TopBar';
import CaptionComponent from '../../components/game/content/CaptionComponent';
import PromptComponent from '@/app/components/game/content/PromptComponent';
import BackButton from '@/app/components/game/modules/BackButton';
import { FaClock, FaEye, FaHourglassStart } from 'react-icons/fa6';
import { BiSolidTrafficCone } from 'react-icons/bi';
import VotingComponent from '@/app/components/game/content/VoteComponent';
import PlayersScrollbar from '@/app/components/game/modules/PlayersScrollbar';
import { useSocket } from '@/app/contexts/SocketContext';
import TransitionComponent from '@/app/components/game/transition/TransitionComponent';
import IntroComponent from '@/app/components/game/transition/IntroComponent';
import OutroComponent from '@/app/components/game/transition/OutroComponent';
import GameResultsComponent from '@/app/components/game/transition/GameResultsComponent';
import PreviewComponent from '@/app/components/game/content/PreviewComponent';
import ActionAlertModal from '@/app/components/game/modules/ActionAlertModal';
import ShareButton from '@/app/components/game/modules/ShareButton';

/** Shows how many people are watching, or that you are one of them. */
const SpectatorLabel = ({ isSpectator, count }) =>
	count > 0 && (
		<div
			title={`${count} watching`}
			className='flex items-center space-x-1 px-2 rounded-full bg-dark font-manga text-lg text-green-300 text-nowrap'>
			<FaEye size={14} />
			<span>{isSpectator ? 'SPECTATING' : count}</span>
		</div>
	);

export default function GamePage() {
	const { id: lobbyId } = useParams(); // Current Lobby ID!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!!
	const [players, setPlayers] = useState([]); // Players in the game
	/* 
	players: [
				{
					id: socket.id,
					name: playerName,
					userToken: uuidv4(),	
					avatar: '/avatars/x.png',  				
				},
			],
	*/

	const [hostUserToken, setHostUserToken] = useState('');
	const [playerName, setPlayerName] = useState(''); // Clients game name
	const router = useRouter();
	const { socket, userToken } = useSocket(); // Clients websocket and userToken

	const [spectators, setSpectators] = useState([]); // People who joined during the game
	const [settings, setSettings] = useState({});
	const isSpectator = spectators.some((spectator) => spectator.userToken === userToken);
	const spectatorCount = spectators.filter((spectator) => !spectator.away).length;

	const [gameData, setGameData] = useState({}); // Keeps track of the entire game data
	const [roundData, setRoundData] = useState([]); // Keeps track of current round data
	const [phaseData, setPhaseData] = useState([]); // Keeps track of current phase data
	const [roundScoreData, setRoundScoreData] = useState({}); // Keeps track of current round's score data when outro key is detected

	const [roundIndex, setRoundIndex] = useState(0); // Keep track of current round INDEX (reconstructed on client)
	const [phaseIndex, setPhaseIndex] = useState(0); // Keep track of current phase INDEX (reconstructed on client)

	const [gameStarted, setGameStarted] = useState(false);
	const [gameEnded, setGameEnded] = useState(false);
	const [seatLost, setSeatLost] = useState(false); // The game is gone or this player is no longer in it

	const [gamePhaseTimer, setGamePhaseTimer] = useState(0); // Keeps track of the current phase's
	const [gameStartCountdown, setGameStartCountdown] = useState(null);
	const [roundMultiplier, setRoundMultiplier] = useState(1); // Keeps track of current round multiplier
	const [currentPhase, setCurrentPhase] = useState(''); // Keeps track of the current phase
	const [usersFinished, setUsersFinished] = useState([]); // Keeps track of the userTokens that are finished current phase
	const [usersLoadedGamePage, setUsersLoadedGamePage] = useState([]); // Keeps track of the players with the game page loaded (for starting game in sync)

	const [timeLeftAtSubmit, setTimeLeftAtSubmit] = useState(0);
	const [currentUserDisplayed, setCurrentUserDisplayed] = useState(null); // The userToken of the player the client is currently looking at in the voting component
	const [currentVideoDisplayed, setCurrentVideoDisplayed] = useState(null); // The videoURL of the current user's video
	const [seenVideos, setSeenVideos] = useState(new Set()); // Keeps track of the UNIQUE video URLS that have been seen by the client in preview phase
	const [vote, setVote] = useState(new Map()); // Keeps track of the client's vote hashmap

	useEffect(() => {
		// Takes back this player's seat first, which also brings the page up to date with the game
		const enterGame = () => {
			socket.emit('restore_session', { lobbyId, userToken });
			socket.emit('game_page_loaded', { lobbyId, userToken });
			socket.emit('fetch_lobby_details', { lobbyId });
		};
		const loseSeat = () => setSeatLost(true);
		const hasSeat = ({ members, spectators }) =>
			[...members, ...spectators].some((player) => player.userToken === userToken);
		const updatePlayers = (lobby) => {
			setPlayers(lobby.members);
			setSpectators(lobby.spectators);
			setSettings(lobby.settings);
			setHostUserToken(lobby.hostUserToken);
			setSeatLost(!hasSeat(lobby));
		};
		// The lobby page lets people without a seat join, for example from a shared game link
		const openLobby = (lobby) => {
			if (hasSeat(lobby)) updatePlayers(lobby);
			else router.replace(`/lobby/${lobbyId}`);
		};
		if (socket.connected) enterGame();
		socket.on('connect', enterGame);
		socket.on('lobby_details', openLobby);
		socket.on('update_lobby', updatePlayers);
		socket.on('error_fetching_lobby_details', loseSeat);

		return () => {
			socket.off('connect', enterGame);
			socket.off('lobby_details', openLobby);
			socket.off('update_lobby', updatePlayers);
			socket.off('error_fetching_lobby_details', loseSeat);
		};
	}, [lobbyId, userToken]);

	useEffect(() => {
		socket.on('navigate_to_lobby', ({ path }) => {
			if (path) {
				router.push(path);
			}
		});

		socket.on('users_loaded_game_page', (usersArray) => setUsersLoadedGamePage(usersArray));

		// gameManager's method of updating the clients with current gameData
		socket.on('notify_players', ({ event, data }) => {
			switch (event) {
				case 'game_start':
					setHostUserToken(data.hostUserToken);
					setGameData(data.gameData);
					setRoundData(data.roundData);
					setPhaseData(data.phaseData);
					setRoundIndex(0);
					setPhaseIndex(0);
					setUsersFinished([]);
					setGameEnded(false);
					setGameStarted(true);
					setVote(new Map());
					break;
				case 'round_start':
					setRoundIndex(data.roundIndex);
					setRoundMultiplier(data.multiplier);
					setVote(new Map());
					setSeenVideos(new Set());
					break;
				case 'phase_countdown':
					console.log(data.key + ', ' + data.time);
					setGamePhaseTimer(data.time);
					break;
				case 'phase_start':
					setCurrentPhase(data.key);
					setPhaseIndex(data.phaseIndex);
					setGamePhaseTimer(data.duration);
					break;
				case 'player_action_response':
					console.log('PLAYER ACTION: ' + JSON.stringify(data));
					setUsersFinished(data.usersFinished);
					console.log('USERS FINISHED: ' + data.usersFinished);
					break;
				case 'game_data_update':
					setGameData(data.gameData);
					setRoundData(data.roundData);
					setPhaseData(data.phaseData);
					setRoundIndex(data.roundIndex);
					setPhaseIndex(data.phaseIndex);
					break;
				case 'score_data_update':
					setRoundScoreData(data.roundScoreData);
					console.log('SCORE DATA GAMEPAGE: ' + JSON.stringify(data.roundScoreData));
					break;
				case 'users_finished':
					setUsersFinished(data.usersFinished);
					console.log('USERS FINISHED: ' + data.usersFinished);
					break;
				case 'game_end':
					setCurrentPhase('');
					setGameEnded(true);
					setGameStarted(false);
					setGamePhaseTimer(0);
					setUsersFinished([]);
					console.log('GAME ENDED');
					break;
			}
		});

		return () => {
			socket.off('navigate_to_lobby');
			socket.off('users_loaded_game_page');
			socket.off('notify_players');
		};
	}, [socket, lobbyId]);

	useEffect(() => {
		const rounds = gameData.rounds;
		if (rounds && rounds.length > roundIndex) {
			const currentRound = rounds[roundIndex];
			setRoundData(currentRound);
			if (currentRound.phases && currentRound.phases.length > phaseIndex) {
				const currentPhaseData = currentRound.phases[phaseIndex];
				if (currentPhaseData) {
					setPhaseData(currentPhaseData);
				} else {
					setPhaseData([]);
				}
			}
		}
	}, [roundIndex, phaseIndex, gameData]);

	useEffect(() => {
		// Triggered on phase update
		const assignments = roundData?.videoAssignments ?? [];
		const othersVideo = assignments.find((v) => v.userToken !== userToken && v.video);
		if (currentPhase === 'preview') {
			// Players already know their own video
			const ownVideo = assignments.find((v) => v.userToken === userToken)?.video;
			setSeenVideos(new Set(ownVideo ? [ownVideo] : []));
			setCurrentUserDisplayed(othersVideo?.userToken ?? userToken);
		} else if (currentPhase === 'vote') {
			setCurrentUserDisplayed(assignments[0]?.userToken ?? userToken);
		} else {
			// Otherwise, set to the client's own userToken. Spectators follow the first player.
			setCurrentUserDisplayed(isSpectator ? assignments[0]?.userToken : userToken);
		}
	}, [currentPhase, userToken, isSpectator]);

	useEffect(() => {
		if (roundData) {
			const videoAssignment = roundData.videoAssignments?.find(
				(assignment) => assignment.userToken === currentUserDisplayed
			);
			if (videoAssignment) {
				setCurrentVideoDisplayed(videoAssignment?.video || '');
			}
		}
	}, [roundIndex, roundData, currentUserDisplayed]);

	return (
		<div className={`w-full h-full flex flex-col items-center`}>
			<div className={`w-full hidden md:block`}>
				<TopBar
					backButtonGoHome={true}
					backButtonText={'EXIT GAME'}
				/>
			</div>

			{seatLost ? (
				<ActionAlertModal
					header={`GAME NOT FOUND`}
					subtext={`RETURN HOME`}
					Icon={BiSolidTrafficCone}
					bgColorClass={`bg-red-300`}
					onClick={() => {
						router.push('/');
					}}
				/>
			) : (
				!gameStarted &&
				!gameEnded &&
				players.length > 0 && (
					<ActionAlertModal
						header={`WAITING FOR ${players.length - usersLoadedGamePage.length}`}
						subtext={`MORE TO LOAD PAGE`}
						Icon={FaHourglassStart}
						bgColorClass={`bg-yellow-300`}
					/>
				)
			)}

			<div
				className={`flex flex-col w-full items-center h-full space-y-2 leading-none text-center`}>
				<div
					className={`flex md:hidden flex-col xs:flex-row justify-center items-center pt-2 xs:pt-0 xs:justify-between space-x-2 w-full`}>
					<div className={`flex w-fit text-nowrap items-center justify-center space-x-2`}>
						<BackButton
							goHome={true}
							text=''
						/>
						<h1
							data-text={`${lobbyId}`}
							className='translate-y-[0.05rem] text-yellow-300 text-xl font-manga select-none'>
							{lobbyId}
						</h1>
						<h1
							data-text={`ROUND ${roundIndex + 1}`}
							className='font-sunny text-2xl select-none'>
							ROUND {roundIndex + 1}
						</h1>
						<SpectatorLabel
							isSpectator={isSpectator}
							count={spectatorCount}
						/>
						{settings.spectators && <ShareButton lobbyId={lobbyId} />}
					</div>
					<div className='flex w-full justify-center xs:justify-end whitespace-nowrap text-nowrap items-center'>
						<div className={`w-fit p-1 mr-1 rounded-full bg-dark -translate-y-[0.15rem]`}>
							<FaClock
								size={14}
								className='text-white'
							/>
						</div>
						<h1
							data-text={gamePhaseTimer + 's'}
							className={`min-w-[3ch] text-right ${
								gamePhaseTimer < 30
									? gamePhaseTimer < 10
										? 'text-red-300'
										: 'text-yellow-300'
									: 'text-white'
							} text-[1.35rem] font-manga`}>
							{gamePhaseTimer}s
						</h1>
					</div>
				</div>
				<div
					className={`relative hidden md:flex flex-col w-fit xs:mb-4 lg:mb-8 justify-center items-center`}>
					<div className='absolute left-full ml-4 flex items-center space-x-2'>
						<SpectatorLabel
							isSpectator={isSpectator}
							count={spectatorCount}
						/>
						{settings.spectators && <ShareButton lobbyId={lobbyId} />}
					</div>
					<div className='flex w-full justify-center items-center space-x-2'>
						<h1
							data-text={'~'}
							className='text-green-300 font-sunny text-3xl md:text-4xl'>
							~
						</h1>
						<div className='flex w-full justify-end items-center'>
							<div className={`w-fit p-1 mr-1 rounded-full bg-dark -translate-y-[0.15rem]`}>
								<FaClock
									size={14}
									className='text-white'
								/>
							</div>
							<h1
								data-text={`${gamePhaseTimer < 10 ? '0' : ''}${gamePhaseTimer}s`}
								className={`min-w-[3ch] text-right ${
									gamePhaseTimer < 10 ? 'text-red-300' : 'text-yellow-300'
								} text-2xl md:text-3xl font-manga`}>
								{gamePhaseTimer < 10 ? `0${gamePhaseTimer}` : gamePhaseTimer}s
							</h1>
						</div>
						<h1
							data-text='•'
							className='text-green-300 font-sunny text-2xl md:text-3xl'>
							•
						</h1>
						<div className={`px-2`}>
							<h1
								data-text={`ROUND ${roundIndex + 1}`}
								className='font-sunny text-nowrap text-4xl md:text-5xl xxl:text-6xl'>
								ROUND {roundIndex + 1}
							</h1>
						</div>
						<h1
							data-text='•'
							className='text-green-300 font-sunny text-2xl md:text-3xl'>
							•
						</h1>

						<div className={`left-1 relative flex items-center w-fit`}>
							<h1
								data-text={lobbyId}
								className='font-manga  text-2xl md:text-3xl  min-w-[3ch] text-right text-yellow-300'>
								{lobbyId}
							</h1>
							<h1
								data-text={'~'}
								className='relative left-3 text-green-300 font-sunny text-2xl md:text-3xl'>
								~
							</h1>
						</div>
					</div>
				</div>
				<div className={`max-w-[600px] w-full h-full flex flex-col justify-between items-center`}>
					{players && roundData && (
						<>
							{isSpectator && ['prompt', 'caption'].includes(currentPhase) && (
								<div className='flex w-full h-full items-center justify-center bg-dark rounded-md border-2 border-darkAccent font-sunny text-3xl md:text-4xl text-green-300'>
									PLAYERS ARE PICKING {currentPhase === 'prompt' ? 'KEYWORDS' : 'CAPTIONS'}...
								</div>
							)}

							{currentPhase === 'prompt' && !isSpectator && (
								<PromptComponent
									lobbyId={lobbyId}
									players={players}
									gameData={gameData}
									roundData={roundData}
									phaseData={phaseData}
									setGameData={setGameData}
									gamePhaseTimer={gamePhaseTimer}
									usersFinished={usersFinished}
									setTimeLeftAtSubmit={setTimeLeftAtSubmit}
								/>
							)}

							{currentPhase === 'caption' && !isSpectator && (
								<CaptionComponent
									players={players}
									roundIndex={roundIndex}
									phaseIndex={phaseIndex}
									gameData={gameData}
									roundData={roundData}
									phaseData={phaseData}
									setGameData={setGameData}
									lobbyId={lobbyId}
									gamePhaseTimer={gamePhaseTimer}
									setTimeLeftAtSubmit={setTimeLeftAtSubmit}
									currentVideoDisplayed={currentVideoDisplayed}
									currentUserDisplayed={currentUserDisplayed}
									setCurrentVideoDisplayed={setCurrentVideoDisplayed}
								/>
							)}

							{currentPhase === 'preview' && (
								<PreviewComponent
									lobbyId={lobbyId}
									players={players}
									roundData={roundData}
									currentUserDisplayed={currentUserDisplayed}
									currentVideoDisplayed={currentVideoDisplayed}
									setCurrentUserDisplayed={setCurrentUserDisplayed}
									seenVideos={seenVideos}
									setSeenVideos={setSeenVideos}
									usersFinished={usersFinished}
									isSpectator={isSpectator}
								/>
							)}

							{currentPhase === 'vote' && (
								<VotingComponent
									players={players}
									roundIndex={roundIndex}
									phaseIndex={phaseIndex}
									gameData={gameData}
									roundData={roundData}
									phaseData={phaseData}
									setGameData={setGameData}
									lobbyId={lobbyId}
									currentUserDisplayed={currentUserDisplayed}
									currentVideoDisplayed={currentVideoDisplayed}
									setCurrentVideoDisplayed={setCurrentVideoDisplayed}
									gamePhaseTimer={gamePhaseTimer}
									setTimeLeftAtSubmit={setTimeLeftAtSubmit}
									vote={vote}
									setVote={setVote}
									usersFinished={usersFinished}
									isSpectator={isSpectator}
									canVote={!isSpectator || settings.spectatorVotes}
								/>
							)}

							{currentPhase === 'intro' && (
								<IntroComponent
									roundIndex={roundIndex}
									phaseIndex={phaseIndex}
									roundData={roundData}
									phaseData={phaseData}
									gameData={gameData}
									setGameData={setGameData}
									lobbyId={lobbyId}
									usersFinished={usersFinished}
									roundMultiplier={roundMultiplier}
								/>
							)}

							{currentPhase === 'transition' && (
								<TransitionComponent
									isSpectator={isSpectator}
									players={players}
									roundData={roundData}
									phaseData={phaseData}
									gameData={gameData}
									currentPhase={currentPhase}
									setGameData={setGameData}
									lobbyId={lobbyId}
									usersFinished={usersFinished}
									phaseIndex={phaseIndex}
									gamePhaseTimer={gamePhaseTimer}
									timeLeftAtSubmit={timeLeftAtSubmit}
								/>
							)}

							{currentPhase === 'outro' && (
								<OutroComponent
									players={players}
									roundData={roundData}
									phaseData={phaseData}
									gameData={gameData}
									roundScoreData={roundScoreData}
									setGameData={setGameData}
									lobbyId={lobbyId}
									usersFinished={usersFinished}
									phaseIndex={phaseIndex}
									roundIndex={roundIndex}
									roundMultiplier={roundMultiplier}
								/>
							)}
						</>
					)}

					{gameEnded && (
						<GameResultsComponent
							hostUserToken={hostUserToken}
							players={players}
							roundData={roundData}
							phaseData={phaseData}
							gameData={gameData}
							phaseIndex={phaseIndex}
							roundIndex={roundIndex}
							lobbyId={lobbyId}
						/>
					)}

					<PlayersScrollbar
						players={players}
						hostUserToken={hostUserToken}
						gameEnded={gameEnded}
						currentPhase={currentPhase}
						gameData={gameData}
						roundData={roundData}
						currentUserDisplayed={currentUserDisplayed}
						setCurrentUserDisplayed={setCurrentUserDisplayed}
						usersFinished={usersFinished || []}
						phaseData={phaseData}
						vote={vote}
						seenVideos={seenVideos}
					/>
				</div>
			</div>
		</div>
	);
}
