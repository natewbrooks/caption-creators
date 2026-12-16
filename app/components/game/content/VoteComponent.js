import { useState, useEffect, useRef } from 'react';
import { FaArrowRight } from 'react-icons/fa6';
import GameButton from '../modules/GameButton';
import VideoEmbed from '../modules/VideoEmbed';
import { useSocket } from '@/app/contexts/SocketContext';

const VotingComponent = ({
	players,
	gameData,
	phaseData,
	roundData,
	setGameData,
	lobbyId,
	currentVideoDisplayed,
	setCurrentVideoDisplayed,
	currentUserDisplayed,
	roundIndex,
	phaseIndex,
	gamePhaseTimer,
	setTimeLeftAtSubmit,
	vote,
	setVote,
	usersFinished,
	isSpectator,
	canVote,
}) => {
	const [totalVotes, setTotalVotes] = useState(5); // Total votes allowed for clients
	const votesUsed = [...vote.values()].reduce((sum, count) => sum + count, 0);
	const [LinkedCaptionPhaseData, setLinkedCaptionPhaseData] = useState(null);
	const [caption, setCaption] = useState('');
	const voteRef = useRef(vote); // Create a ref to track the latest vote state

	const { socket, userToken } = useSocket();
	const [done, setDone] = useState(usersFinished.includes(userToken));

	useEffect(() => {
		// A reload brings back the votes sent before
		const { userData, spectatorVotes } = gameData.rounds[roundIndex].phases[phaseIndex];
		const sentVotes =
			userData.find((data) => data.userToken === userToken)?.results.vote ??
			spectatorVotes?.[userToken];
		const initialVotes = new Map();
		players.forEach((player) => {
			initialVotes.set(player.userToken, sentVotes?.[player.userToken] ?? 0);
		});
		setVote(initialVotes);
		voteRef.current = initialVotes;
	}, []);

	useEffect(() => {
		if (vote.size > 0) handleSubmit();
	}, [vote, done]);

	const addVote = () => {
		if (votesUsed < totalVotes && currentUserDisplayed) {
			const updatedVote = new Map(vote);
			updatedVote.set(currentUserDisplayed, (updatedVote.get(currentUserDisplayed) || 0) + 1);
			console.log('ADDED VOTE, NEW TOTAL:' + updatedVote.get(currentUserDisplayed));
			setVote(updatedVote);
			if (votesUsed + 1 === totalVotes) setDone(true);
		}
	};

	const subtractVote = () => {
		if (votesUsed > 0 && currentUserDisplayed && vote.get(currentUserDisplayed) > 0) {
			const updatedVote = new Map(vote);
			updatedVote.set(currentUserDisplayed, (updatedVote.get(currentUserDisplayed) || 0) - 1);
			console.log('SUBTRACTED VOTE, NEW TOTAL:' + updatedVote.get(currentUserDisplayed));
			setVote(updatedVote);
			setDone(false);
		}
	};

	const handleSubmit = () => {
		const voteObject = {};
		for (let [key, value] of vote.entries()) {
			voteObject[key] = value;
		}

		socket.emit('game_action', {
			lobbyId: lobbyId,
			userToken: userToken,
			isFinished: done,
			key: 'vote',
			data: { vote: voteObject },
		});
		setTimeLeftAtSubmit(gamePhaseTimer);
	};

	useEffect(() => {
		if (roundData) {
			const videoAssignment = roundData.videoAssignments.find(
				(assignment) => assignment.userToken === currentUserDisplayed
			);
			setCurrentVideoDisplayed(videoAssignment?.video || '');

			const captionPhaseData = roundData.phases.find((phase) => phase.key === 'caption');
			const playerData = captionPhaseData.userData.find(
				(data) => data.userToken === currentUserDisplayed
			);
			if (playerData) {
				setCaption(playerData.results.caption);
			}
		}
	}, [roundIndex, roundData, currentUserDisplayed]);

	return (
		<>
			<div className={`relative flex flex-col w-full h-full justify-between items-center `}>
				<div className={`flex flex-col sm:flex-row items-center w-full space-x-2 justify-center`}>
					{canVote && (
						<>
							<h1
								data-text={`x${totalVotes - votesUsed} VOTES REMAIN`}
								className={`font-manga text-nowrap text-xl md:text-2xl lg:text-3xl`}>
								x{totalVotes - votesUsed} VOTES REMAIN
							</h1>
							<h1
								data-text={`•`}
								className={`hidden sm:flex text-xl md:text-2xl lg:text-3xl font-manga text-green-300 text-nowrap `}>
								•
							</h1>
						</>
					)}
					<h1
						data-text={`${
							players
								.find((player) => player.userToken === currentUserDisplayed)
								?.name.toUpperCase() || 'NONE SELECTED'
						}'s CAPTION `}
						className={`text-xl md:text-2xl lg:text-3xl font-manga text-yellow-300 text-nowrap `}>
						{players
							.find((player) => player.userToken === currentUserDisplayed)
							?.name.toUpperCase() || 'NONE SELECTED'}
						{`'s CAPTION`}
					</h1>
				</div>

				<VideoEmbed url={currentVideoDisplayed} />
				<div
					className={`flex z-20 bg-dark border-2 border-darkAccent rounded-b-md p-1 h-fit w-full`}>
					<div className='border-2 border-dark focus:outline-none rounded-md font-manga text-white text-2xl text-center bg-darkAccent w-full p-2 md:p-3 placeholder:text-white/50'>
						{caption ?? 'NO CAPTION SUBMITTED'}
					</div>
				</div>

				<div className={`w-full h-fit justify-center ${canVote ? 'flex' : 'hidden'}`}>
					<div
						className={`flex p-1 space-x-1 bg-dark border-darkAccent border-2 h-full w-full items-center justify-evenly`}>
						<div
							onClick={() => subtractVote()}
							className={`text-3xl xl:text-4xl rounded-md bg-dark py-2 border-red-300 border-2 leading-none font-sunny text-white flex h-full w-full items-center justify-center md:hover:border-white active:scale-95 cursor-pointer`}>
							-1 VOTE
						</div>
						<div
							onClick={() => addVote()}
							className={`text-3xl xl:text-4xl py-2 rounded-md bg-dark border-green-300 border-2 leading-none font-sunny  text-white flex h-full w-full items-center justify-center md:hover:border-white active:scale-95 cursor-pointer`}>
							+1 VOTE
						</div>
					</div>
				</div>
				<div
					className={`w-full p-2 bg-dark rounded-b-md border-2 border-t-0 border-darkAccent ${
						isSpectator ? 'hidden' : ''
					}`}>
					<GameButton
						color={done ? 'yellow' : 'green'}
						onClick={() => setDone(!done)}>
						{done
							? `NOT DONE (${usersFinished.length}/${players.length})`
							: 'DONE VOTING'}
					</GameButton>
				</div>
			</div>
		</>
	);
};

export default VotingComponent;
