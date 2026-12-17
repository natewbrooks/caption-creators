import BackButton from './BackButton';
import MusicControls from './MusicControls';
import UserDisplay from './UserDisplay';

export default function TopBar({ userOnClickEnabled, backButtonGoHome, backButtonText, children }) {
	return (
		<div className={`flex w-full justify-between mb-2`}>
			<BackButton
				goHome={backButtonGoHome}
				text={backButtonText}
			/>
			<div className='flex items-center gap-2'>
				<MusicControls />
				{children}
				<UserDisplay onClickEnabled={userOnClickEnabled} />
			</div>
		</div>
	);
}
