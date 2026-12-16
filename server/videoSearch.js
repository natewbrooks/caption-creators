const MAX_SECONDS = 60;
const STOP_WORDS = new Set(['a', 'an', 'and', 'at', 'for', 'in', 'is', 'my', 'of', 'on', 'or', 'the', 'to', 'vs', 'with']);

/** Splits text into words without common endings, so `dancing` matches `dances`. */
function toWords(text = '') {
	const words = text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? [];
	return words.filter((word) => !STOP_WORDS.has(word)).map((word) => word.replace(/(?<=.{3})(ing|ed|es|s|e)$/, ''));
}

/** Converts an ISO 8601 duration to seconds. Live streams report `P0D`, which becomes 0. */
function toSeconds(duration = '') {
	const [, hours = 0, minutes = 0, seconds = 0] = /^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/.exec(duration) ?? [];
	return hours * 3600 + minutes * 60 + Number(seconds);
}

/**
 * Ranks playable videos of up to a minute by how well they fit the prompt.
 * @param {string} prompt
 * @param {object[]} videos - `videos.list` items in the order YouTube ranked them
 * @returns {string[]} ids of the few best matches
 */
function pickBestVideos(prompt, videos) {
	const promptWords = [...new Set(toWords(prompt))];
	const scored = videos
		.map((video, index) => {
			const { title, tags = [], description } = video.snippet;
			const fields = [
				[3, new Set(toWords(title))],
				[2, new Set(toWords(tags.join(' ')))],
				[1, new Set(toWords(description))],
			];
			const match = promptWords.reduce(
				(sum, word) => sum + (fields.find(([, words]) => words.has(word))?.[0] ?? 0),
				0
			);
			const score =
				match / (promptWords.length || 1) +
				(1 - index / videos.length) +
				Math.log10(1 + Number(video.statistics?.viewCount ?? 0)) / 10;
			return { id: video.id, seconds: toSeconds(video.contentDetails.duration), embeddable: video.status?.embeddable, score };
		})
		.filter(({ seconds, embeddable }) => seconds > 0 && seconds <= MAX_SECONDS && embeddable !== false)
		.sort((a, b) => b.score - a.score);
	return scored.filter(({ score }) => score >= scored[0].score - 0.75).slice(0, 5).map(({ id }) => id);
}

module.exports = { pickBestVideos, toSeconds };
