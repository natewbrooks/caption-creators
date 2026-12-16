import BackButton from './BackButton';

export default function TopBar({ backButtonGoHome, backButtonText }) {
	return (
		<div className={`flex w-full justify-between mb-2`}>
			<BackButton
				goHome={backButtonGoHome}
				text={backButtonText}
			/>
		</div>
	);
}
