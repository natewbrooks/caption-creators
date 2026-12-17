'use client';
import React, { useState } from 'react';
import { useAuth } from '@/app/contexts/UserAuthContext.js';
import { useRouter } from 'next/navigation'; // Correct the import statement
import BackButton from '../components/game/modules/BackButton.js';
import MusicControls from '../components/game/modules/MusicControls';
import { FaEye, FaEyeSlash } from 'react-icons/fa6';

export default function LoginPage() {
	const { login } = useAuth();
	const [username, setUsername] = useState('');
	const [password, setPassword] = useState('');
	const [error, setError] = useState('');
	const router = useRouter();
	const [passwordShown, setPasswordShown] = useState(false);

	const handleLogin = async (event) => {
		event.preventDefault();
		setError('');

		try {
			await login(username, password);
			router.push('/');
		} catch (error) {
			setError(error.message);
		}
	};

	return (
		<div className='w-full h-full flex flex-col'>
			<div className='flex w-full justify-between items-center'>
				<BackButton
					goHome={false}
					text={'RETURN'}
				/>
				<MusicControls />
			</div>

			<div className='w-full h-full min-h-0 overflow-y-auto p-1 flex'>
				<div
					className={`m-auto w-fit md:min-w-[400px] max-w-[800px] h-fit bg-dark p-4 rounded-md outline outline-4 outline-darkAccent`}>
					<h1 className={`text-6xl text-center font-sunny `}>LOGIN</h1>
					<form
						onSubmit={(e) => {
							e.preventDefault();
							if (username && password) handleLogin(e);
						}}
						className={`flex flex-col space-y-6 justify-center items-center py-4`}>
						<div className={`flex flex-col space-y-4 justify-center items-center`}>
							<div className={`flex flex-col text-3xl space-y-2`}>
								<label className={`font-manga text-yellow-300 leading-none text-2xl`}>
									USERNAME:
								</label>
								<input
									type='text'
									name='username'
									autoComplete='username'
									maxLength={12}
									value={username}
									onChange={(e) => setUsername(e.target.value)}
									className={`font-manga w-[280px] text-center px-2 rounded-md bg-darkAccent text-white placeholder:text-white/30 outline-none`}
								/>
							</div>
							<div className={`flex flex-col text-3xl`}>
								<label className={`font-manga text-yellow-300 leading-none text-2xl`}>
									PASSWORD:
								</label>
								<div className='relative w-full'>
									<input
										type={passwordShown ? 'text' : 'password'}
										name='password'
										autoComplete='current-password'
										maxLength={128}
										value={password}
										onChange={(e) => setPassword(e.target.value)}
										className='font-manga w-[280px] text-center px-2 pr-8 rounded-md bg-darkAccent text-white placeholder:text-white/30 outline-none'
									/>
									<div className='absolute inset-y-0 right-0 pr-2 flex items-center'>
										{passwordShown ? (
											<FaEye
												onClick={() => setPasswordShown(false)}
												size={24}
												className='text-white cursor-pointer sm:active:scale-95'
											/>
										) : (
											<FaEyeSlash
												onClick={() => setPasswordShown(true)}
												size={24}
												className='text-white cursor-pointer sm:active:scale-95'
											/>
										)}
									</div>
								</div>
							</div>
						</div>
						<button
							type='submit'
							className={`z-10 p-1 text-nowrap w-full items-center flex justify-center rounded-md bg-dark outline ${
								!password || !username
									? 'outline-red-300'
									: 'outline-green-300 cursor-pointer sm:hover:outline-white sm:active:scale-95 '
							} outline-2`}>
							<div
								className={`p-2 text-2xl leading-none w-full h-fit justify-center items-center flex flex-col`}>
								<h1
									data-text={`SUBMIT`}
									className={`font-manga text-white `}>
									SUBMIT
								</h1>
							</div>
						</button>

						{error && <p className={`text-red-300 font-manga text-xl`}>{error}</p>}
					</form>
					<div className={`w-full flex flex-col items-center justify-center`}>
						<span className={`font-manga text-center text-2xl select-none`}>
							{`DON'T HAVE AN ACCOUNT?`}
							{` `}
							<span
								onClick={() => router.push('/register')}
								className={`text-[1.75rem] text-yellow-300 font-sunny cursor-pointer sm:hover:opacity-50 sm:active:scale-95`}>
								REGISTER.
							</span>
						</span>
					</div>
				</div>
			</div>
		</div>
	);
}
