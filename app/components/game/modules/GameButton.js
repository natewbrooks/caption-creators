const OUTLINES = {
	green: 'outline-green-300',
	red: 'outline-red-300',
	yellow: 'outline-yellow-300',
};

/** A large button under the video. */
const GameButton = ({ color = 'green', label, onClick, children }) => (
	<button
		aria-label={label}
		onClick={onClick}
		className={`w-full h-full py-2 px-1 rounded-md bg-dark outline outline-2 ${OUTLINES[color]} font-sunny text-2xl md:text-3xl leading-none text-white text-nowrap sm:hover:outline-white active:scale-95`}>
		{children}
	</button>
);

export default GameButton;
