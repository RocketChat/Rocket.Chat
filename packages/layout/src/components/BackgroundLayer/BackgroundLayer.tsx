import colors from '@rocket.chat/fuselage-tokens/dist/colors.json' with { type: 'json' };
import type { ReactNode } from 'react';

import BackgroundImage from './BackgroundImage.js';
import { Wrapper } from './BackgroundLayer.styles.js';
import { useDarkMode } from '../../DarkModeProvider.js';
import { useLayoutContext } from '../../contexts/LayoutContext.js';

export type BackgroundLayerProps = {
	children?: ReactNode;
};

const BackgroundLayer = ({ children }: BackgroundLayerProps) => {
	const { background, backgroundDark = background } = useLayoutContext();
	const darkMode = useDarkMode();
	const backgroundColor = darkMode ? colors.n800 : colors.n200;
	const color = darkMode ? colors.white : colors.n800;
	const backgroundImage = darkMode ? backgroundDark : background;

	return (
		<Wrapper color={color} backgroundImage={backgroundImage}>
			{!backgroundImage && <BackgroundImage backgroundColor={backgroundColor} />}
			{children}
		</Wrapper>
	);
};

export default BackgroundLayer;
