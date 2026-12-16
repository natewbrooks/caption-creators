'use client';
import { useRouter } from 'next/navigation';
import { BiSolidTrafficCone } from 'react-icons/bi';
import ActionAlertModal from './components/game/modules/ActionAlertModal';

export default function NotFound() {
	const router = useRouter();
	return (
		<ActionAlertModal
			header='PAGE NOT FOUND'
			subtext='RETURN HOME'
			Icon={BiSolidTrafficCone}
			bgColorClass='bg-red-300'
			onClick={() => router.push('/')}
		/>
	);
}
