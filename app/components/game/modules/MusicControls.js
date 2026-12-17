import { useEffect, useRef, useState } from 'react';
import { FaMusic, FaVolumeHigh, FaVolumeXmark } from 'react-icons/fa6';
import { useMusic } from '@/app/contexts/MusicContext';

const BUTTON = 'relative after:absolute after:-inset-2 bg-dark p-1 rounded-full sm:hover:opacity-50 sm:active:scale-95';

/** A mute button and volume slider. Phones open them from a small button. */
const MusicControls = () => {
	const { muted, volume, changeMusic } = useMusic();
	const [isOpen, setIsOpen] = useState(false);
	const ref = useRef(null);
	const isSilent = muted || volume === 0;

	useEffect(() => {
		if (!isOpen) return;
		const closeOutside = (e) => !ref.current.contains(e.target) && setIsOpen(false);
		document.addEventListener('pointerdown', closeOutside);
		return () => document.removeEventListener('pointerdown', closeOutside);
	}, [isOpen]);

	return (
		<div
			ref={ref}
			className='relative flex items-center'>
			<button
				aria-label='Music'
				aria-expanded={isOpen}
				onClick={() => setIsOpen(!isOpen)}
				className={`md:hidden ${BUTTON} ${isSilent ? 'text-white/40' : 'text-white'}`}>
				<FaMusic size={16} />
			</button>
			<div
				className={`${
					isOpen ? 'flex' : 'hidden'
				} absolute right-0 top-full mt-2 z-40 items-center gap-2 p-2 bg-dark border-2 border-darkAccent rounded-md md:static md:flex md:mt-0 md:p-0 md:bg-transparent md:border-0`}>
				<button
					aria-label='Mute music'
					aria-pressed={muted}
					title={muted ? 'Unmute music' : 'Mute music'}
					onClick={() => changeMusic(isSilent ? { muted: false, volume: volume || 0.6 } : { muted: true })}
					className={`${BUTTON} ${isSilent ? 'text-red-300' : 'text-white'}`}>
					{isSilent ? <FaVolumeXmark size={16} /> : <FaVolumeHigh size={16} />}
				</button>
				<input
					type='range'
					aria-label='Music volume'
					min={0}
					max={1}
					step={0.05}
					value={muted ? 0 : volume}
					onChange={(e) => changeMusic({ muted: false, volume: Number(e.target.value) })}
					style={{ '--level': `${(muted ? 0 : volume) * 100}%` }}
					className='volume w-24'
				/>
			</div>
		</div>
	);
};

export default MusicControls;
