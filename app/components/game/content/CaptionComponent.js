import { FaCheck } from 'react-icons/fa';
import { FaUserCircle } from 'react-icons/fa';
import { useState, useEffect } from 'react';
import Image from 'next/image';
import { FaArrowRight } from 'react-icons/fa6';
import AutoSizer from 'react-virtualized-auto-sizer';
import KeywordLabel from '../modules/KeywordLabel';
import VideoEmbed from '../modules/VideoEmbed';
import { useSocket } from '@/app/contexts/SocketContext';

const CaptionComponent = ({
	players,
	roundIndex,
	phaseIndex,
	captionedThisRound,
	setCaptionedThisRound,
	gameData,
	roundData,
	phaseData,
	gamePhaseTimer,
	setTimeLeftAtSubmit,
	lobbyId,
	currentVideoDisplayed,
	setCurrentVideoDisplayed,
	currentUserDisplayed,
}) => {
	const { socket, userToken } = useSocket();

	// A reload brings back what was sent before
	const sentCaption = gameData.rounds[roundIndex].phases[phaseIndex].userData.find(
		(data) => data.userToken === userToken
	)?.results.caption;
	const [currentCaption, setCurrentCaption] = useState(sentCaption ?? '');
	const [confirmedCaption, setConfirmedCaption] = useState(Boolean(sentCaption));

	useEffect(() => {
		if (roundData) {
			const videoAssignment = roundData.videoAssignments.find(
				(assignment) => assignment.userToken === userToken
			);
			if (videoAssignment) {
				setCurrentVideoDisplayed(videoAssignment.video);
			}
		}
	}, [roundIndex, roundData, currentUserDisplayed, setCurrentVideoDisplayed, userToken]);

	// Keep what was typed when time runs out
	useEffect(() => {
		if (gamePhaseTimer === 1 && currentCaption.trim() && !confirmedCaption) handleCaptionSubmit();
	}, [gamePhaseTimer]);

	/** Sends the caption. With `isFinished` off, the others wait until it is edited. */
	const handleCaptionSubmit = (isFinished = true) => {
		if (!currentCaption.trim()) return;
		socket.emit('game_action', {
			lobbyId: lobbyId,
			userToken: userToken,
			isFinished,
			key: 'caption',
			data: { caption: currentCaption },
		});
		setConfirmedCaption(isFinished);
		setTimeLeftAtSubmit(gamePhaseTimer);
	};

	return (
		<>
			<div className={`relative flex flex-col w-full h-full justify-between `}>
				<KeywordLabel
					roundData={roundData}
					userToken={userToken}
				/>
				<VideoEmbed url={currentVideoDisplayed} />

				{confirmedCaption ? (
					<div className='flex items-center justify-between space-x-4 w-full p-2 bg-dark rounded-b-md border-2 border-darkAccent font-manga text-2xl'>
						<span className='w-full text-white break-words min-w-0'>{currentCaption}</span>
						<button
							onClick={() => handleCaptionSubmit(false)}
							className='text-yellow-300 text-nowrap sm:hover:text-white active:scale-95'>
							EDIT
						</button>
					</div>
				) : (
					<div
						className={`flex z-20 bg-dark outline outline-2 outline-darkAccent rounded-b-md p-1 h-fit w-full`}>
						<input
							type='text'
							value={currentCaption}
							maxLength={64}
							onChange={(e) => setCurrentCaption(e.target.value)}
							onKeyDown={(e) => {
								if (e.key === 'Enter') handleCaptionSubmit();
							}}
							placeholder='Enter caption for this video...'
							className='border-l-2 border-y-2 border-dark focus:outline-none rounded-l-md font-manga text-white text-2xl text-center bg-darkAccent w-full p-2 md:p-3 placeholder:text-white/50'
						/>
						<div
							onClick={() => handleCaptionSubmit()}
							className={`bg-dark-300 rounded-l-md ${
								currentCaption !== ''
									? 'border-green-300 sm:hover:border-white sm:active:scale-95'
									: 'border-red-300 text-white-300'
							} p-2 w-fit h-full flex items-center font-sunny text-3xl border-y-2 border-x-2 cursor-pointer `}>
							<FaArrowRight
								size={24}
								className={``}
							/>
						</div>
					</div>
				)}
			</div>
		</>
	);
};

export default CaptionComponent;
