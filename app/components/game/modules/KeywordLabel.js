/** Shows the keyword a player's video was found with. Fallback videos have none. */
const KeywordLabel = ({ roundData, userToken }) => {
	const prompt = roundData.videoAssignments?.find(
		(assignment) => assignment.userToken === userToken
	)?.prompt;
	if (!prompt) return null;

	const text = `KEYWORD: ${prompt.toUpperCase()}`;
	return (
		<h1
			data-text={text}
			className='w-full pb-1 text-center font-manga text-lg md:text-xl text-green-300'>
			{text}
		</h1>
	);
};

export default KeywordLabel;
