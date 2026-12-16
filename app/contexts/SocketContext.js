import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { v4 as uuidv4 } from 'uuid';
import { usePathname } from 'next/navigation';
import { FaWindowRestore } from 'react-icons/fa6';
import ActionAlertModal from '../components/game/modules/ActionAlertModal';
import DropdownNotification from '../components/game/modules/DropdownNotification';

export const SocketContext = createContext(null);

/** Returns a value that stays the same in every tab of this browser. */
function getStoredId(key) {
	let id = localStorage.getItem(key);
	if (!id) {
		id = uuidv4();
		localStorage.setItem(key, id);
	}
	return id;
}

export const SocketProvider = ({ children }) => {
	const [socket, setSocket] = useState(null);
	const [userToken, setUserToken] = useState('');
	const [offline, setOffline] = useState(false);
	const [seatMoved, setSeatMoved] = useState(false); // Another tab took over this player
	const pathname = usePathname();
	const inLobby = /^\/(lobby|game)\//.test(pathname);

	useEffect(() => {
		if (typeof window !== 'undefined') {
			setUserToken(getStoredId('userToken'));
			// Other players see `userToken`, so this private value proves who may resume its session
			const secret = getStoredId('secret');

			// No URL means same origin
			const newSocket = io({ forceNew: true, auth: { secret } });
			newSocket.on('connect', () => setOffline(false));
			newSocket.on('seat_moved', () => setSeatMoved(true));
			newSocket.on('connect_error', () => setOffline(true));
			// A logout or login reconnects on purpose
			newSocket.on('disconnect', (reason) => setOffline(reason !== 'io client disconnect'));
			setSocket(newSocket);

			// Phones cut the connection of a page in the background without telling it
			const checkConnection = () => {
				if (document.visibilityState !== 'visible') return;
				if (!newSocket.connected) return newSocket.connect();
				newSocket.timeout(2000).emit('still_connected', (error) => {
					if (error) newSocket.disconnect().connect();
				});
			};
			document.addEventListener('visibilitychange', checkConnection);
			window.addEventListener('pageshow', checkConnection);

			return () => {
				document.removeEventListener('visibilitychange', checkConnection);
				window.removeEventListener('pageshow', checkConnection);
				newSocket.close();
			};
		}
	}, []);

	// The connection survives going back to the home page, so tell the others
	useEffect(() => {
		if (socket && !inLobby) socket.emit('step_away');
	}, [socket, inLobby]);

	// Pages register socket listeners on mount, so wait for the socket to exist
	return (
		<SocketContext.Provider value={{ socket, userToken }}>
			<DropdownNotification
				shown={offline}
				text='CONNECTION LOST. RECONNECTING...'
				bgColorClass='bg-red-300'
			/>
			{seatMoved && inLobby && (
				<ActionAlertModal
					header='OPEN IN ANOTHER TAB'
					subtext='PLAY HERE'
					Icon={FaWindowRestore}
					bgColorClass='bg-yellow-300'
					onClick={() => window.location.reload()}
				/>
			)}
			{socket && children}
		</SocketContext.Provider>
	);
};

export const useSocket = () => useContext(SocketContext);
