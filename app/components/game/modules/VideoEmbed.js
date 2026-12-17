import { useEffect } from 'react';
import YouTube from 'react-youtube';
import getYouTubeId from 'get-youtube-id';
import { useMusic } from '@/app/contexts/MusicContext';

const VideoEmbed = ({ url }) => {
	const videoId = url && getYouTubeId(url);
	const { setIsVideoOn } = useMusic();

	useEffect(() => {
		setIsVideoOn(true);
		return () => setIsVideoOn(false);
	}, []);

	return (
		<div
			style={{ flexGrow: 1, minHeight: 0 }}
			className='h-full w-full select-none'>
			{!videoId && (
				<div className={`w-full h-full flex flex-col justify-center items-center`}>
					<h1
						data-text='NO VIDEO FOUND'
						className={`text-3xl font-manga text-red-300`}>
						NO VIDEO FOUND
					</h1>
				</div>
			)}
			{videoId && (
				<div className='relative h-full w-full bg-dark rounded-t-md outline outline-2 outline-darkAccent'>
					<YouTube
						videoId={videoId}
						className='absolute inset-0'
						iframeClassName='h-full w-full'
						opts={{
							host: 'https://www.youtube-nocookie.com',
							playerVars: {
								autoplay: 1,
								controls: 0, // Hides the title after a moment, so it does not suggest a caption
								iv_load_policy: 3,
								rel: 0,
							},
						}}
					/>
				</div>
			)}
		</div>
	);
};

export default VideoEmbed;
