import React from 'react';
import GameButton from './GameButton';

/**
 * A popup shaped like a film clapperboard that claps shut once.
 * @param isDelayed only shows it after a moment, so a short wait does not make it flash
 */
const ActionAlertModal = ({ header, subtext, Icon, bgColorClass = 'bg-green-300', onClick, isDelayed }) => {
	return (
		<div
			className={`absolute top-0 left-0 bg-dark/80 z-50 w-full h-full flex justify-center items-center p-4 ${
				isDelayed ? 'popup-delayed' : ''
			}`}>
			<div
				role={onClick ? 'alertdialog' : 'status'}
				className='w-full max-w-[300px]'>
				<div className={`clapper clapper-top ${bgColorClass}`} />
				<div className={`clapper ${bgColorClass}`} />
				<div className='flex flex-col space-y-3 items-center text-center bg-dark border-2 border-t-0 border-darkAccent rounded-b-md p-3 pt-4'>
					<h1
						data-text={header}
						className='font-sunny text-2xl md:text-3xl leading-none text-white'>
						{header}
					</h1>
					<div className={`p-3 rounded-full text-dark ${bgColorClass}`}>
						<Icon size={36} />
					</div>
					{onClick ? (
						<GameButton onClick={onClick}>{subtext}</GameButton>
					) : (
						<div className='w-full py-1 px-2 rounded-md bg-darkAccent font-manga text-lg md:text-xl text-yellow-300 break-words'>
							{subtext}
						</div>
					)}
				</div>
			</div>
		</div>
	);
};

export default ActionAlertModal;
