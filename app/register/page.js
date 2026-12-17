'use client';
import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useAuth } from '@/app/contexts/UserAuthContext.js';
import BackButton from '../components/game/modules/BackButton.js';
import MusicControls from '../components/game/modules/MusicControls';
import { FaEye, FaEyeSlash } from 'react-icons/fa6';
import { getPasswordStrength, MIN_PASSWORD } from './passwordStrength.js';

const STRENGTHS = [
	{ label: `AT LEAST ${MIN_PASSWORD} CHARACTERS`, text: 'text-red-300', bar: '' },
	{ label: 'WEAK', text: 'text-red-300', bar: 'bg-red-300' },
	{ label: 'OKAY', text: 'text-yellow-300', bar: 'bg-yellow-300' },
	{ label: 'GOOD', text: 'text-green-300', bar: 'bg-green-300' },
	{ label: 'STRONG', text: 'text-green-300', bar: 'bg-green-300' },
];

export default function RegisterPage() {
	const { register } = useAuth();
	const [password, setPassword] = useState('');
	const [confirm, setConfirm] = useState('');
	const [username, setUsername] = useState('');
	const [error, setError] = useState('');
	const router = useRouter();
	const [registered, setRegistered] = useState(false);
	const [passwordShown, setPasswordShown] = useState(false);
	const [submitting, setSubmitting] = useState(false);
	const EyeIcon = passwordShown ? FaEye : FaEyeSlash;
	const strength = getPasswordStrength(password);
	const canSubmit = username && strength > 0 && confirm === password && !submitting;

	const handleRegister = async (event) => {
		event.preventDefault();
		setError('');
		setSubmitting(true);

		try {
			await register(username, password);
			setRegistered(true);
			setTimeout(() => {
				router.push('/');
			}, 2000);
		} catch (error) {
			setError(error.message);
			setSubmitting(false);
		}
	};

	return (
		<div className={`w-full h-full flex flex-col`}>
			<div className='flex w-full justify-between items-center'>
				<BackButton
					goHome={false}
					text={'RETURN'}
				/>
				<MusicControls />
			</div>

			<div className='w-full h-full min-h-0 overflow-y-auto p-1 flex'>
				<div
					className={`m-auto w-fit md:min-w-[400px] max-w-[800px] h-fit bg-dark p-4 rounded-md outline outline-2 outline-darkAccent`}>
					{registered ? (
						<>
							<h1 className={`text-4xl md:text-6xl text-center font-sunny px-4`}>ACCOUNT REGISTERED</h1>
							<h2 className={`pt-2 text-2xl text-center text-white font-manga`}>
								Redirecting to home page...
							</h2>
						</>
					) : (
						<>
							<h1 className={`text-4xl md:text-6xl text-center font-sunny px-4`}>REGISTER ACCOUNT</h1>
							<form
								onSubmit={(e) => {
									e.preventDefault();
									if (canSubmit) handleRegister(e);
								}}
								className={`flex flex-col space-y-4 justify-center items-center py-4`}>
								<div className={`mb-2 flex flex-col space-y-2 justify-center items-center`}>
									<div className={`flex flex-col text-3xl`}>
										<label className={`text-md text-yellow-300 font-manga text-2xl`}>
											USERNAME:
										</label>
										<input
											type='text'
											name='username'
											autoComplete='username'
											maxLength={12}
											value={username}
											onChange={(e) => setUsername(e.target.value)}
											placeholder=''
											className={`font-manga w-[280px] text-center px-2 rounded-md bg-darkAccent text-white placeholder:text-white/30 outline-none`}
											required
										/>
									</div>
									<div className={`flex flex-col text-3xl`}>
										<label className={`text-md text-yellow-300 font-manga text-2xl`}>
											PASSWORD:
										</label>
										<div className='relative w-[280px]'>
											<input
												type={passwordShown ? 'text' : 'password'}
												name='password'
												autoComplete='new-password'
												maxLength={128}
												value={password}
												onChange={(e) => setPassword(e.target.value)}
												className='font-manga text-center px-8 rounded-md bg-darkAccent text-white placeholder:text-white/30 outline-none w-full'
											/>
											<div className='absolute inset-y-0 right-0 pr-2 flex items-center'>
												<EyeIcon
													onClick={() => setPasswordShown(!passwordShown)}
													size={24}
													className='text-white cursor-pointer sm:active:scale-95'
												/>
											</div>
										</div>
										<div className='flex space-x-1 mt-2'>
											{[1, 2, 3, 4].map((level) => (
												<div
													key={level}
													className={`h-1.5 w-full rounded-full ${
														strength >= level ? STRENGTHS[strength].bar : 'bg-darkAccent'
													}`}
												/>
											))}
										</div>
										<span className={`h-6 font-manga text-lg ${STRENGTHS[strength].text}`}>
											{password && STRENGTHS[strength].label}
										</span>
									</div>
									<div className={`flex flex-col text-3xl`}>
										<label className={`text-md text-yellow-300 font-manga text-2xl`}>
											CONFIRM PASSWORD:
										</label>
										<input
											type={passwordShown ? 'text' : 'password'}
											name='confirm'
											autoComplete='new-password'
											maxLength={128}
											value={confirm}
											onChange={(e) => setConfirm(e.target.value)}
											className='font-manga w-[280px] text-center px-8 rounded-md bg-darkAccent text-white outline-none'
										/>
										<span
											className={`h-6 mt-1 font-manga text-lg ${
												confirm === password ? 'text-green-300' : 'text-red-300'
											}`}>
											{confirm && (confirm === password ? 'PASSWORDS MATCH' : 'PASSWORDS DO NOT MATCH')}
										</span>
									</div>
								</div>
								<button
									type='submit'
									className={`z-10 p-1 text-nowrap w-full items-center flex justify-center rounded-md bg-dark outline ${
										canSubmit
											? 'outline-green-300 cursor-pointer sm:hover:outline-white sm:active:scale-95 '
											: 'outline-red-300'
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
									ALREADY HAVE AN ACCOUNT?{' '}
									<span
										onClick={() => router.push('/login')}
										className={`text-[1.75rem] text-yellow-300 font-sunny cursor-pointer sm:hover:opacity-50 sm:active:scale-95`}>
										LOGIN.
									</span>
								</span>
							</div>
						</>
					)}
				</div>
			</div>
		</div>
	);
}
