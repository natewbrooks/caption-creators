import { readJson } from '../helpers';

const API_URL = 'https://www.googleapis.com/youtube/v3';

async function youtubeGet(resource, params) {
	const query = new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY });
	const response = await fetch(`${API_URL}/${resource}?${query}`, { cache: 'no-store' });
	if (!response.ok) throw new Error(`YouTube API responded with ${response.status}`);
	return response.json();
}

// Helper function
// Attempts to find a YouTube Short (<= 60s)
async function searchForShortVideo(prompt) {
	// Search for videos using the prompt
	const search = await youtubeGet('search', {
		q: prompt,
		part: 'snippet',
		maxResults: 10,
		type: 'video',
		videoDuration: 'short',
		videoEmbeddable: 'true',
		videoSyndicated: 'true',
	});

	if (!search.items || search.items.length === 0) {
		throw new Error('No videos found for the prompt');
	}

	// List of video the video id's returned based off the search
	const videoIds = search.items.map((item) => item.id.videoId).join(',');
	const details = await youtubeGet('videos', {
		id: videoIds,
		part: 'contentDetails,snippet',
	});

	// Get rid of the items that are > 60s
	const filteredItems = details.items.filter((item) => {
		const duration = item.contentDetails.duration;
		const match = duration.match(/PT(?:(\d+)M)?(\d+)S/);
		const minutes = match && match[1] ? parseInt(match[1], 10) : 0;
		const seconds = match && match[2] ? parseInt(match[2], 10) : 0;
		return minutes * 60 + seconds <= 60;
	});

	if (filteredItems.length === 0) {
		throw new Error('No videos under 60 seconds found');
	}

	// Send a random index of the videos under 60s
	const randomIndex = Math.floor(Math.random() * filteredItems.length);
	const selectedVideo = filteredItems[randomIndex];
	return {
		videoURL: `https://www.youtube.com/watch?v=${selectedVideo.id}`,
		title: selectedVideo.snippet.title,
	};
}

// Request to fetch a YouTube video based off the provided prompt
export async function POST(req) {
	// Without a key or a result, the game server assigns a curated fallback video
	if (!process.env.YOUTUBE_API_KEY) return Response.json({ videoURL: null });

	try {
		const { prompt } = await readJson(req);
		const result = await searchForShortVideo(String(prompt).slice(0, 24));

		return Response.json(result);
	} catch (error) {
		console.error('Error with YouTube API:', error.message);
		return Response.json({ videoURL: null });
	}
}
