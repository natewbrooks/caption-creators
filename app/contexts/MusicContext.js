import { createContext, useContext, useEffect, useRef, useState } from 'react';

const MusicContext = createContext(null);
export const useMusic = () => useContext(MusicContext);

const STORAGE_KEY = 'music';
const GESTURES = ['pointerdown', 'pointerup', 'keydown'];

/** Loops the song on every page. It fades out while a video plays, and back in after. */
export const MusicProvider = ({ children }) => {
	const [settings, setSettings] = useState({ muted: false, volume: 0.6 });
	const [isVideoOn, setIsVideoOn] = useState(false);
	const audioRef = useRef(null);
	const level = settings.muted ? 0 : settings.volume;

	useEffect(() => {
		try {
			const saved = JSON.parse(localStorage.getItem(STORAGE_KEY));
			if (saved) setSettings(saved);
		} catch {
			// Nothing saved that can be read
		}

		// iPhones ignore the volume of an audio element, so gain nodes set it
		const context = new AudioContext();
		const fade = context.createGain();
		const volume = context.createGain();
		fade.gain.value = 0;
		volume.gain.value = 0;
		fade.connect(volume).connect(context.destination);
		audioRef.current = { context, fade, volume };

		fetch('/music/between-rounds.mp3')
			.then((response) => response.arrayBuffer())
			.then((data) => context.decodeAudioData(data))
			.then((buffer) => {
				const song = context.createBufferSource();
				song.buffer = buffer;
				song.loop = true;
				song.connect(fade);
				song.start();
			})
			.catch((error) => console.error('Could not load the music:', error));

		// Most browsers wait for a click or key before they play sound
		const followPage = () => (document.hidden ? context.suspend() : context.resume());
		followPage();
		document.addEventListener('visibilitychange', followPage);
		GESTURES.forEach((event) => window.addEventListener(event, followPage));
		return () => {
			document.removeEventListener('visibilitychange', followPage);
			GESTURES.forEach((event) => window.removeEventListener(event, followPage));
			context.close();
		};
	}, []);

	useEffect(() => {
		const { context, volume } = audioRef.current;
		volume.gain.setTargetAtTime(level, context.currentTime, 0.03);
	}, [level]);

	useEffect(() => {
		const { context, fade } = audioRef.current;
		fade.gain.setTargetAtTime(isVideoOn ? 0 : 1, context.currentTime, 0.3); // About a second
	}, [isVideoOn]);

	const changeMusic = (change) => {
		const next = { ...settings, ...change };
		setSettings(next);
		localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
	};

	return (
		<MusicContext.Provider value={{ ...settings, changeMusic, setIsVideoOn }}>
			{children}
		</MusicContext.Provider>
	);
};
