import { PaletteStyleTag } from '@rocket.chat/fuselage';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '@rocket.chat/icons/dist/rocketchat.css';
import '@rocket.chat/fuselage/dist/fuselage.css';

import App from './App';
import PersistStore from './Components/PersistStore/PersistStore';
import PlaygroundServer from './Components/PlaygroundServer/PlaygroundServer';
import { Provider } from './Context';
import './index.css';

const rootDiv = document.getElementById('root');

if (!rootDiv) {
	throw new Error('Root div not found');
}

const root = createRoot(rootDiv);

root.render(
	<StrictMode>
		<PaletteStyleTag theme='light' tagId='playground-palette' />
		<Provider>
			<PersistStore>
				<PlaygroundServer>
					<App />
				</PlaygroundServer>
			</PersistStore>
		</Provider>
	</StrictMode>,
);
