'use client';
import './globals.css';

/** Last resort when the layout itself crashes, so it uses nothing else from the app. */
export default function GlobalError() {
	return (
		<html lang='en'>
			<body className='w-full h-screen flex flex-col space-y-4 justify-center items-center font-sunny text-4xl'>
				<h1>SOMETHING BROKE</h1>
				<button
					onClick={() => window.location.assign('/')}
					className='p-4 rounded-md outline outline-2 outline-green-300'>
					RETURN HOME
				</button>
			</body>
		</html>
	);
}
