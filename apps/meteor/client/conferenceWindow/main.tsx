import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import ConferenceWindowRoot from './ConferenceWindowRoot';

const container = document.getElementById('react-root');

if (!container) {
	throw new Error('could not find the element #react-root on DOM tree');
}

createRoot(container).render(
	<StrictMode>
		<ConferenceWindowRoot />
	</StrictMode>,
);
