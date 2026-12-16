const SUBJECTS = [
	'cat', 'dog', 'goat', 'goose', 'raccoon', 'parrot', 'penguin', 'hamster', 'monkey', 'seagull',
	'duck', 'horse', 'cow', 'turtle', 'squirrel', 'llama', 'panda', 'pigeon', 'ferret', 'owl',
	'baby', 'toddler', 'grandma', 'grandpa', 'dad', 'robot', 'mascot', 'teacher', 'chef', 'clown',
];
const SITUATIONS = [
	'dancing', 'singing', 'stealing food', 'vs mirror', 'vs vacuum', 'at the gym', 'in a costume',
	'driving', 'on a skateboard', 'on a trampoline', 'jump scare', 'falling over', 'playing piano',
	'playing soccer', 'in the snow', 'at the beach', 'in a pool', 'being dramatic', 'gets revenge',
	'eating spicy food', 'breaks in', 'on a treadmill', 'interrupts news', 'caught on camera',
	'refuses to move', 'plays video games', 'goes shopping', 'at a wedding', 'in an elevator', 'escapes',
];
const ACTIVITIES = [
	'karaoke', 'cooking', 'wedding', 'haircut', 'magic trick', 'gym', 'bowling', 'golf', 'yoga',
	'ice skating', 'parking', 'camping', 'fishing', 'moving day', 'birthday cake', 'school play',
	'first date', 'live news', 'office party', 'talent show', 'theme park', 'zoom call', 'drone',
	'snowball', 'water slide', 'makeup', 'DIY', 'limbo', 'pinata', 'marching band',
];
const OUTCOMES = ['fail', 'gone wrong', 'disaster', 'prank', 'plot twist', 'close call', 'world record', 'bloopers'];

const combine = (starts, ends) => starts.flatMap((start) => ends.map((end) => `${start} ${end}`));

const PROMPTS = [...combine(SUBJECTS, SITUATIONS), ...combine(ACTIVITIES, OUTCOMES)].filter(
	(prompt) => prompt.length <= 24
);
const seen = new Set();

/** Returns a random prompt that this player has not rolled yet. */
export function getRandomPrompt() {
	if (seen.size === PROMPTS.length) seen.clear();
	let prompt;
	do prompt = PROMPTS[Math.floor(Math.random() * PROMPTS.length)];
	while (seen.has(prompt));
	seen.add(prompt);
	return prompt;
}
