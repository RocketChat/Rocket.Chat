import { useState } from 'react';

import { Gallery } from './src/Gallery';
import { Sweep } from './src/Sweep';

// EXPO_PUBLIC_SWEEP=1 opens the sweep directly, which is how `yarn sweep` drives the app
const initial = process.env.EXPO_PUBLIC_SWEEP === '1' ? 'sweep' : 'gallery';

export default function App() {
	const [screen, setScreen] = useState<'sweep' | 'gallery'>(initial);

	if (screen === 'sweep') return <Sweep onBack={() => setScreen('gallery')} />;

	return <Gallery />;
}
