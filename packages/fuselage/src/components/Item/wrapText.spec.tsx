import { render } from '@testing-library/react';
import { isValidElement } from 'react';

import { wrapText } from './wrapText.js';

describe('wrapText', () => {
	it('puts the text inside a fragment in a span', () => {
		const { container } = render(<div>{wrapText(<>avatar text</>)}</div>);

		expect(container.firstElementChild?.firstChild?.nodeName).toBe('SPAN');
		expect(container.textContent).toBe('avatar text');
	});

	it('keeps the key of a keyed child', () => {
		const [first, second] = wrapText([<i key='a' />, <b key='b' />]);

		expect(isValidElement(first) && first.key).toBe('.$a');
		expect(isValidElement(second) && second.key).toBe('.$b');
	});
});
