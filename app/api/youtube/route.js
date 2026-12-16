import { pickBestVideos } from '../../../server/videoSearch';
import { isRateLimited, readJson, tooMany } from '../helpers';

const API_URL = 'https://www.googleapis.com/youtube/v3';
const CACHE_HOURS = 24;
const cache = new Map(); // Best video ids per prompt. YouTube allows only 100 searches a day.

async function youtubeGet(resource, params) {
	const query = new URLSearchParams({ ...params, key: process.env.YOUTUBE_API_KEY });
	const response = await fetch(`${API_URL}/${resource}?${query}`, {
		cache: 'no-store',
		signal: AbortSignal.timeout(5000),
	});
	if (!response.ok) throw new Error(`YouTube API responded with ${response.status}`);
	return response.json();
}

/** Returns the ids of the Shorts that fit the prompt best. */
async function searchForShortVideos(prompt) {
	const key = prompt.trim().toLowerCase();
	const cached = cache.get(key);
	if (cached?.expiresAt > Date.now()) return cached.ids;

	const search = await youtubeGet('search', {
		q: key,
		part: 'id',
		maxResults: 50,
		type: 'video',
		videoDuration: 'short',
		videoEmbeddable: 'true',
		videoSyndicated: 'true',
		relevanceLanguage: 'en',
		regionCode: 'US',
		safeSearch: 'strict',
	});
	const videoIds = search.items.map((item) => item.id.videoId);
	// Search results leave out the tags, length, and views. `videos.list` keeps the order.
	const details =
		videoIds.length > 0
			? await youtubeGet('videos', {
					id: videoIds.join(','),
					part: 'contentDetails,snippet,statistics,status',
			  })
			: { items: [] };

	const ids = pickBestVideos(key, details.items);
	if (cache.size >= 500) cache.delete(cache.keys().next().value);
	cache.set(key, { ids, expiresAt: Date.now() + CACHE_HOURS * 3600000 });
	return ids;
}

// Request to fetch a YouTube video based off the provided prompt
export async function POST(req) {
	// Without a key or a result, the game server assigns a curated fallback video
	if (!process.env.YOUTUBE_API_KEY) return Response.json({ videoURL: null });
	if (isRateLimited(req, 'youtube', 40, 10)) return tooMany();

	try {
		const { prompt } = await readJson(req);
		const ids = await searchForShortVideos(String(prompt ?? '').slice(0, 24));
		const id = ids[Math.floor(Math.random() * ids.length)];
		return Response.json({ videoURL: id ? `https://www.youtube.com/watch?v=${id}` : null });
	} catch (error) {
		console.error('Error with YouTube API:', error.message);
		return Response.json({ videoURL: null });
	}
}
