const test = require('node:test');
const assert = require('node:assert');
const { rankVideos, toSeconds } = require('../server/videoSearch');

const rank = (prompt, ...results) => rankVideos(prompt, results).map(({ id }) => id);
const video = (id, title, { tags, duration = 'PT30S', views = '1000', embeddable = true, language } = {}) => ({
	id,
	snippet: { title, tags, description: '', defaultAudioLanguage: language },
	contentDetails: { duration },
	statistics: { viewCount: views },
	status: { embeddable },
});

test('reads video lengths', () => {
	assert.deepStrictEqual(['PT45S', 'PT1M', 'PT1M5S', 'PT1H2S', 'P0D'].map(toSeconds), [45, 60, 65, 3602, 0]);
});

test('prefers titles and tags that match the prompt over popular videos', () => {
	const ids = rank('penguin dancing', [
		video('popular', 'Best moments of the week', { views: '900000000' }),
		video('title', 'This penguin dances better than you'),
		video('tags', 'He has the moves', { tags: ['penguin', 'dance'] }),
	]);
	assert.strictEqual(ids[0], 'title');
	assert.strictEqual(ids.at(-1), 'popular');
});

test('drops videos that are too long, live, or not embeddable', () => {
	const ids = rank('cat', [
		video('long', 'cat', { duration: 'PT2M' }),
		video('live', 'cat', { duration: 'P0D' }),
		video('blocked', 'cat', { embeddable: false }),
		video('minute', 'cat', { duration: 'PT1M' }),
	]);
	assert.deepStrictEqual(ids, ['minute']);
	assert.deepStrictEqual(rank('cat', []), []);
});

test('prefers real title words over hashtags, and English over other languages', () => {
	const ids = rank(
		'goat wedding',
		[video('foreign', 'goat wedding', { language: 'hi', views: '90000000' }), video('hashtag', 'He was not invited #goatwedding')],
		[video('english', 'Goat at a wedding')]
	);
	assert.deepStrictEqual(ids, ['english', 'foreign', 'hashtag']);
});
