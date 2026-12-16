import React, { createContext, useContext, useEffect, useState } from 'react';
import io from 'socket.io-client';
import { v4 as uuidv4 } from 'uuid';
import DropdownNotification from '../components/game/modules/DropdownNotification';

export const SocketContext = createContext(null);

export const SocketProvider = ({ children }) => {
	const [socket, setSocket] = useState(null);
	const [userToken, setUserToken] = useState('');
	const [offline, setOffline] = useState(false);

	useEffect(() => {
		if (typeof window !== 'undefined') {
			let token = sessionStorage.getItem('userToken'); // Use sessionStorage to keep data through page refreshes, but if the tab closes we lose the session.
			if (!token) {
				token = uuidv4(); // Generate UUID for userToken
				sessionStorage.setItem('userToken', token);
			}
			setUserToken(token);

			// Other players see `userToken`, so this private value proves who may resume its session
			let secret = sessionStorage.getItem('secret');
			if (!secret) {
				secret = uuidv4();
				sessionStorage.setItem('secret', secret);
			}

			// No URL means same origin
			const newSocket = io({ forceNew: true, auth: { secret } });
			newSocket.on('connect', () => {
				setOffline(false);
				newSocket.emit('restore_session', token);
			});
			newSocket.on('connect_error', () => setOffline(true));
			// A logout or login reconnects on purpose
			newSocket.on('disconnect', (reason) => setOffline(reason !== 'io client disconnect'));
			setSocket(newSocket);

			return () => newSocket.close();
		}
	}, []);

	// Pages register socket listeners on mount, so wait for the socket to exist
	return (
		<SocketContext.Provider value={{ socket, userToken }}>
			<DropdownNotification
				shown={offline}
				text='CONNECTION LOST. RECONNECTING...'
				bgColorClass='bg-red-300'
			/>
			{socket && children}
		</SocketContext.Provider>
	);
};

export const useSocket = () => useContext(SocketContext);
