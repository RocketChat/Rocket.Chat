import nameToCharacterMapping from '@rocket.chat/icons';
import { screen } from '@testing-library/react';

import { render } from '../../testing';
import { styled } from '../styled';
import { Icon } from './Icon.native';

const Mark = styled(Icon, { padding: 'x4' });

describe('Icon on React Native', () => {
	it('shows the glyph of its name, hidden from assistive technology', () => {
		render(<Icon name='bell' testID='icon' />);

		expect(screen.getByTestId('icon')).toHaveTextContent(nameToCharacterMapping.bell);
		expect(screen.getByTestId('icon')).toHaveAttribute('aria-hidden', 'true');
	});

	it('has a size of its own, because text has none to inherit there', () => {
		render(
			<>
				<Icon name='bell' testID='icon' />
				<Mark name='bell' size='x24' testID='mark' />
			</>,
		);

		expect(screen.getByTestId('icon')).toHaveStyle({ fontSize: '16px' });
		expect(screen.getByTestId('mark')).toHaveStyle({ fontSize: '24px' });
	});
});
