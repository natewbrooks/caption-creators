import { useState } from 'react';
import { FaCheck, FaShareNodes } from 'react-icons/fa6';
import DropdownNotification from './DropdownNotification';

/** Opens the phone's share menu, or copies the link where there is none. */
const ShareButton = ({ lobbyId }) => {
	const [copied, setCopied] = useState(false);

	const share = async () => {
		const url = `${window.location.origin}/lobby/${lobbyId}`;
		try {
			if (navigator.share) return await navigator.share({ title: 'Caption Creators', url });
			await navigator.clipboard.writeText(url);
			setCopied(true);
			setTimeout(() => setCopied(false), 2000);
		} catch (error) {
			if (error.name !== 'AbortError') console.error('Could not share the link:', error);
		}
	};

	return (
		<>
			<DropdownNotification
				shown={copied}
				text='LINK COPIED TO CLIPBOARD!'
			/>
			<button
				title='Share link'
				aria-label='Share link'
				onClick={share}
				className='relative after:absolute after:-inset-2 bg-dark p-1 rounded-full text-white sm:hover:opacity-50 sm:active:scale-95'>
				{copied ? <FaCheck size={16} /> : <FaShareNodes size={16} />}
			</button>
		</>
	);
};

export default ShareButton;
