'use client';
import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FaArrowRight, FaTrophy } from 'react-icons/fa6';
import MusicControls from './components/game/modules/MusicControls';
import UserDisplay from './components/game/modules/UserDisplay';
import { useAuth } from '@/app/contexts/UserAuthContext';
import { useSocket } from '@/app/contexts/SocketContext';
import AutoSizer from 'react-virtualized-auto-sizer';

export default function Home() {
	const [lobbyId, setLobbyId] = useState('');
	const [error, setError] = useState('');
	const router = useRouter();
	const { socket, userToken } = useSocket();
	const { currentUser } = useAuth();

	useEffect(() => {
		if (!socket) return;

		socket.on('error_joining', setError);

		socket.on('lobby_created', ({ lobbyId, hostUserToken }) => {
			setError('');
			router.push(`/lobby/${lobbyId}`);
		});

		socket.on('lobby_joined', ({ lobbyId, inGame }) => {
			router.push(`/${inGame ? 'game' : 'lobby'}/${lobbyId}`);
		});

		// Cleanup listeners on component unmount
		return () => {
			socket.off('error_joining', setError);
			socket.off('lobby_created');
			socket.off('lobby_joined');
		};
	}, []);

	const handleCreateLobby = () => {
		// Create the lobby, store the hosts userToken
		socket.emit('create_lobby', {
			hostUserToken: userToken,
			playerName: currentUser?.username || 'Host',
		});
	};

	const handleJoinLobby = () => {
		// Send user information to server to join lobby if the player inputted a lobby that exists
		if (lobbyId) {
			socket.emit('join_lobby', {
				lobbyId,
				playerName: currentUser?.username || 'Anonymous',
				userToken: userToken,
			});
		}
	};
	return (
		<main className='w-full h-fit flex flex-col space-y-4 md:space-y-2'>
			<div className='flex flex-col justify-center items-center sm:flex-row  w-full sm:justify-between md:mb-4'>
				<div
					onClick={() => {
						router.push('/leaderboard');
					}}
					className={`flex space-x-2 items-center cursor-pointer sm:hover:opacity-50 sm:active:scale-95`}>
					<div className={`bg-dark p-1 rounded-full -translate-y-[0.15rem]`}>
						<FaTrophy className={`text-yellow-500 w-[16px] h-[16px] lg:h-[18px] lg:w-[18px]`} />
					</div>
					<h1
						data-text='LEADERBOARD'
						className={`font-manga  text-xl lg:text-2xl`}>
						LEADERBOARD
					</h1>
				</div>
				<div className='flex items-center gap-3'>
					<MusicControls />
					<UserDisplay
						onClickEnabled={true}
						showLoginOption={true}
					/>
				</div>
			</div>
			<div className='relative h-fit flex flex-col items-center justify-start  leading-none  pb-2'>
				<div className={`relative flex items-center justify-center text-center mt-[3vh] md:mt-0 mb-5 md:mb-0`}>
					<h1
						data-text='Caption Creators'
						className={`text-yellow-300 font-sunny leading-[0.75] md:leading-none text-[min(5rem,11.5vh)] md:text-[8rem] xxl:text-[12rem]`}>
						Caption Creators
					</h1>
					<div className='splash absolute right-2 md:-right-10 bottom-0 md:bottom-5'>
						<h1
							data-text='BEST WITH 3+ PLAYERS!'
							className='font-manga text-sm md:text-xl text-green-300 text-nowrap'>
							BEST WITH 3+ PLAYERS!
						</h1>
					</div>
				</div>
				<span
					className={`mx-2 md:mx-0 bg-dark outline outline-2  outline-darkAccent max-w-[360px] md:max-w-[520px] lg:max-w-[600px] px-2 sm:px-4 py-1 rounded-md font-manga text-[min(1.2rem,4.7vw)] md:text-[1.25rem] lg:text-[1.55rem] text-yellow-300 text-center whitespace-normal`}>
					HOW TO PLAY:{' '}
					<span className={`text-white`}>
						SUBMIT KEYWORDS TO GENERATE A VIDEO. CAPTION YOUR RANDOMLY ASSIGNED VIDEO. WATCH THEM
						ALL AND VOTE FOR THE FUNNIEST CAPTIONS!
					</span>
				</span>
			</div>

			<AutoSizer>
				{({ height, width }) => (
					<div
						style={{ height, width }}
						className={`flex justify-center items-center `}>
						<div className='h-fit w-fit flex flex-col space-y-2 text-center'>
							<button
								onClick={handleCreateLobby}
								className='bg-dark p-3 sm:p-4 w-full text-center font-sunny text-3xl sm:text-5xl lg:text-6xl rounded-md text-white outline outline-2 outline-darkAccent sm:hover:outline-white sm:active:scale-95'>
								HOST LOBBY
							</button>
							<div className='flex flex-col px-4 w-fit items-center bg-dark outline outline-2 outline-darkAccent rounded-md py-3 sm:py-4'>
								<label className='text-center text-3xl sm:text-5xl lg:text-6xl font-sunny pb-2 '>
									JOIN LOBBY
								</label>
								<div className={`flex space-x-1`}>
									<input
										type='text'
										value={lobbyId}
										maxLength={4} // Set to the length of sever lobby id (nanoid) length
										onChange={(e) => setLobbyId(e.target.value.replace(/\s/g, ''))} // NO SPACES ALLOWED
										onKeyDown={(e) => {
											if (e.key === 'Enter') {
												handleJoinLobby();
											}
										}}
										placeholder='Lobby ID'
										className='outline-none font-manga text-white xs:text-xl sm:text-3xl text-center bg-darkAccent w-full py-1 rounded-md placeholder:text-white/50'
									/>
									<button
										onClick={handleJoinLobby}
										className='bg-yellow-300 select-none outline-none px-2 rounded-md font-sunny text-xl text-black outline-2 outline-offset-2 sm:hover:outline-white sm:hover:outline sm:active:scale-95'>
										<FaArrowRight size={20} />
									</button>
								</div>
								{error && (
									<span className='pt-2 font-manga text-xl text-red-400'>Error - {error}</span>
								)}
							</div>
						</div>
					</div>
				)}
			</AutoSizer>
		</main>
	);
}
