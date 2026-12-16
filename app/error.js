'use client';
import { useEffect } from 'react';
import { BiSolidTrafficCone } from 'react-icons/bi';
import ActionAlertModal from './components/game/modules/ActionAlertModal';

/** Shown when a page crashes. A full reload also clears any broken state. */
export default function ErrorPage({ error }) {
	useEffect(() => console.error(error), [error]);
	return (
		<ActionAlertModal
			header='SOMETHING BROKE'
			subtext='RETURN HOME'
			Icon={BiSolidTrafficCone}
			bgColorClass='bg-red-300'
			onClick={() => window.location.assign('/')}
		/>
	);
}
