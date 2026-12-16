import { FaChevronLeft, FaChevronRight } from 'react-icons/fa6';
import GameButton from '../modules/GameButton';
import KeywordLabel from '../modules/KeywordLabel';
import VideoEmbed from '../modules/VideoEmbed';
import { useSocket } from '@/app/contexts/SocketContext';

const PreviewComponent = ({
	lobbyId,
	players,
	roundData,
	currentUserDisplayed,
	currentVideoDisplayed,
	setCurrentUserDisplayed,
	seenVideos,
	setSeenVideos,
	usersFinished,
	isSpectator,
}) => {
	const { socket, userToken } = useSocket();
	const assignments = roundData.videoAssignments;
	const index = assignments.findIndex((v) => v.userToken === currentUserDisplayed);
	const done = usersFinished.includes(userToken);
	const name =
		players.find((player) => player.userToken === currentUserDisplayed)?.name.toUpperCase() ??
		'NONE SELECTED';

	const setDone = (isFinished) =>
		socket.emit('game_action', { lobbyId, key: 'preview', userToken, isFinished, data: {} });

	const markSeen = () => {
		const seen = new Set([...seenVideos, currentVideoDisplayed]);
		setSeenVideos(seen);
		return seen;
	};

	/** Moves through the videos in a circle. */
	const step = (offset) => {
		markSeen();
		const next = (index + offset + assignments.length) % assignments.length;
		setCurrentUserDisplayed(assignments[next].userToken);
	};

	const handleVideoEnd = () => {
		const seen = markSeen();
		const unseen = assignments.find((v) => !seen.has(v.video));
		if (unseen) setCurrentUserDisplayed(unseen.userToken);
		else if (!done && !isSpectator) setDone(true);
	};

	return (
		<div className='relative flex flex-col w-full h-full justify-between items-center'>
			<h1
				data-text={`PREVIEWING ${name}'s VIDEO`}
				className='text-xl sm:text-2xl lg:text-3xl font-manga text-yellow-300 text-nowrap'>
				{`PREVIEWING ${name}'s VIDEO`}
			</h1>
			<KeywordLabel
				roundData={roundData}
				userToken={currentUserDisplayed}
			/>
			<div className='w-full h-full'>
				<VideoEmbed
					url={currentVideoDisplayed}
					handleVideoEnd={handleVideoEnd}
				/>
			</div>
			<div className='flex space-x-2 w-full p-2 bg-dark rounded-b-md border-2 border-darkAccent'>
				{assignments.length > 1 && (
					<div className='w-1/4'>
						<GameButton
							color='yellow'
							label='Previous video'
							onClick={() => step(-1)}>
							<FaChevronLeft className='mx-auto' />
						</GameButton>
					</div>
				)}
				{!isSpectator && (
					<GameButton
						color={done ? 'yellow' : 'green'}
						onClick={() => setDone(!done)}>
						{done ? `NOT DONE (${usersFinished.length}/${players.length})` : 'DONE'}
					</GameButton>
				)}
				{assignments.length > 1 && (
					<div className={isSpectator ? 'w-3/4' : 'w-1/4'}>
						<GameButton
							color='yellow'
							label='Next video'
							onClick={() => step(1)}>
							<FaChevronRight className='mx-auto' />
						</GameButton>
					</div>
				)}
			</div>
		</div>
	);
};

export default PreviewComponent;
