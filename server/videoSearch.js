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

const squash = (text = '') => text.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');

/** Returns how much of the prompt a video covers, from 0 to 1. The title counts most. */
function getMatch(prompt, { title: fullTitle, tags = [], description }) {
	// Hashtags often have nothing to do with the video, so they only count as tags
	const title = fullTitle.replace(/#\S+/g, ' ');
	const hashtags = fullTitle.match(/#\S+/g) ?? [];
	const promptWords = [...new Set(toWords(prompt))];
	if (promptWords.length === 0 || squash(title).includes(squash(prompt))) return 1;
	const fields = [
		[1, title],
		[0.7, [...tags, ...hashtags].join(' ')],
		[0.3, description],
	].map(([weight, text]) => [weight, new Set(toWords(text)), squash(text)]);
	const total = promptWords.reduce((sum, word) => {
		// Longer words also match inside joined hashtags like `#goatwedding`
		const field = fields.find(([, words, text]) => words.has(word) || (word.length > 3 && text.includes(word)));
		return sum + (field?.[0] ?? 0);
	}, 0);
	return total / promptWords.length;
}

/** Most players type in English, so a title or voice in another language is a worse fit. */
const isForeign = ({ title, defaultAudioLanguage = 'en' }) =>
	!/^(en|zxx|und)/.test(defaultAudioLanguage) || (title.match(/[^\p{Script=Latin}\P{L}]/gu) ?? []).length > 3;

/**
 * Ranks playable videos of up to a minute by how well they fit the prompt.
 * @param {string} prompt
 * @param {object[][]} results - `videos.list` items of each search, in the order YouTube ranked them
 * @returns {{id: string, match: number}[]} best fit first
 */
function rankVideos(prompt, results) {
	const ranked = new Map();
	for (const videos of results) {
		videos.forEach((video, index) => {
			const seconds = toSeconds(video.contentDetails.duration);
			if (seconds < 4 || seconds > MAX_SECONDS || video.status?.embeddable === false) return;
			const match = getMatch(prompt, video.snippet);
			const views = Number(video.statistics?.viewCount ?? 0);
			const score =
				match * 2 +
				(1 - index / videos.length) * 0.7 +
				Math.min(Math.log10(1 + views) / 7, 1) * 0.3 -
				(isForeign(video.snippet) ? 0.6 : 0);
			if (!(ranked.get(video.id)?.score >= score)) ranked.set(video.id, { id: video.id, match, score });
		});
	}
	return [...ranked.values()].sort((a, b) => b.score - a.score);
}

module.exports = { rankVideos, toSeconds };
