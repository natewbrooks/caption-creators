import BackButton from './BackButton';
import UserDisplay from './UserDisplay';

export default function TopBar({ userOnClickEnabled, backButtonGoHome, backButtonText }) {
	return (
		<div className={`flex w-full justify-between mb-2`}>
			<BackButton
				goHome={backButtonGoHome}
				text={backButtonText}
			/>
			<UserDisplay onClickEnabled={userOnClickEnabled} />
		</div>
	);
}
