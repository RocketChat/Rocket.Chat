import { useState } from 'react';

import { Gallery } from './src/Gallery';
import { Sweep } from './src/Sweep';

// Opens the component sweep first when EXPO_PUBLIC_SWEEP=1
const initial = process.env.EXPO_PUBLIC_SWEEP === '1' ? 'sweep' : 'gallery';

export default function App() {
	const [screen, setScreen] = useState<'sweep' | 'gallery'>(initial);

	if (screen === 'sweep') return <Sweep onBack={() => setScreen('gallery')} />;

	return <Gallery />;
}
