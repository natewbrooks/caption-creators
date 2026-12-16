const test = require('node:test');
const assert = require('node:assert');
const { pickBestVideos, toSeconds } = require('../server/videoSearch');

const video = (id, title, { tags, duration = 'PT30S', views = '1000', embeddable = true } = {}) => ({
	id,
	snippet: { title, tags, description: '' },
	contentDetails: { duration },
	statistics: { viewCount: views },
	status: { embeddable },
});

test('reads video lengths', () => {
	assert.deepStrictEqual(['PT45S', 'PT1M', 'PT1M5S', 'PT1H2S', 'P0D'].map(toSeconds), [45, 60, 65, 3602, 0]);
});

test('prefers titles and tags that match the prompt over popular videos', () => {
	const ids = pickBestVideos('penguin dancing', [
		video('popular', 'Best moments of the week', { views: '900000000' }),
		video('title', 'This penguin dances better than you'),
		video('tags', 'He has the moves', { tags: ['penguin', 'dance'] }),
	]);
	assert.strictEqual(ids[0], 'title');
	assert.ok(!ids.includes('popular'));
});

test('drops videos that are too long, live, or not embeddable', () => {
	const ids = pickBestVideos('cat', [
		video('long', 'cat', { duration: 'PT2M' }),
		video('live', 'cat', { duration: 'P0D' }),
		video('blocked', 'cat', { embeddable: false }),
		video('minute', 'cat', { duration: 'PT1M' }),
	]);
	assert.deepStrictEqual(ids, ['minute']);
	assert.deepStrictEqual(pickBestVideos('cat', []), []);
});
