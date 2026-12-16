import React from 'react';
import GameButton from './GameButton';

/** A popup shaped like a film clapperboard. It keeps clapping while there is something to wait for. */
const ActionAlertModal = ({ header, subtext, Icon, bgColorClass = 'bg-green-300', onClick }) => {
	return (
		<div className='absolute top-0 left-0 bg-dark/80 z-50 w-full h-full flex justify-center items-center p-4'>
			<div
				role={onClick ? 'alertdialog' : 'status'}
				className='w-full max-w-[420px]'>
				<div className={`clapper clapper-top ${onClick ? '' : 'clapper-loop'} ${bgColorClass}`} />
				<div className={`clapper ${bgColorClass}`} />
				<div className='flex flex-col space-y-4 items-center text-center bg-dark border-2 border-t-0 border-darkAccent rounded-b-md p-4 pt-6'>
					<h1
						data-text={header}
						className='font-sunny text-3xl md:text-4xl leading-none text-white'>
						{header}
					</h1>
					<div className={`p-5 rounded-full text-dark ${bgColorClass}`}>
						<Icon size={56} />
					</div>
					{onClick ? (
						<GameButton onClick={onClick}>{subtext}</GameButton>
					) : (
						<div className='w-full py-2 px-2 rounded-md bg-darkAccent font-manga text-xl md:text-2xl text-yellow-300 break-words'>
							{subtext}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export default ActionAlertModal;
