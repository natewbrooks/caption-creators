'use client';
import { createContext, useContext, useState, useEffect } from 'react';
import { useSocket } from './SocketContext';

export const UserAuthContext = createContext();

export const useAuth = () => useContext(UserAuthContext);

async function request(url, method, body) {
	const response = await fetch(url, {
		method,
		headers: { 'Content-Type': 'application/json' },
		body: body && JSON.stringify(body),
	}).catch(() => {
		throw new Error('Could not reach the server. Check your connection.');
	});
	const data = await response.json().catch(() => ({}));
	if (!response.ok) throw new Error(data.error || 'Something went wrong.');
	return data.user;
}

export const UserAuthProvider = ({ children }) => {
	const { socket } = useSocket();
	const [currentUser, setCurrentUser] = useState(null);
	const [loading, setLoading] = useState(true);

	const refreshUser = () =>
		request('/api/session', 'GET')
			.then(setCurrentUser)
			.catch(() => {}) // Play continues as a guest
			.finally(() => setLoading(false));

	useEffect(() => {
		refreshUser();
	}, []);

	// The server reads the session cookie when the socket connects
	const switchUser = (user) => {
		setCurrentUser(user);
		socket.disconnect().connect();
	};

	const register = async (username, password) =>
		switchUser(await request('/api/users', 'POST', { username, password }));

	const login = async (username, password) =>
		switchUser(await request('/api/session', 'POST', { username, password }));

	const logout = async () => switchUser(await request('/api/session', 'DELETE'));

	const reauthenticate = (currentPassword) => request('/api/users', 'PUT', { currentPassword });

	const updateAccount = async (changes) => setCurrentUser(await request('/api/users', 'PUT', changes));

	const value = {
		currentUser,
		loading,
		refreshUser,
		register,
		login,
		logout,
		reauthenticate,
		updateAccount,
	};

	return <UserAuthContext.Provider value={value}>{children}</UserAuthContext.Provider>;
};
