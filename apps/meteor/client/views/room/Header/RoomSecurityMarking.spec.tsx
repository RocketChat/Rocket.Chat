import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import RoomSecurityMarking from './RoomSecurityMarking';

const secret = { policyId: '1.2.3', classification: 4, categories: [] };
const room = { _id: 'r1', abacAttributes: [{ key: 'classification', values: ['SECRET'] }] };

const root = ({
	labelsOn = true,
	display = 'short',
	label = secret,
}: { labelsOn?: boolean; display?: string; label?: typeof secret } = {}) => {
	const marking = jest.fn(() => (label ? { label } : {}));
	const wrapper = mockAppRoot()
		.withTranslations('en', 'core', {
			ABAC_Classification: 'Classification',
			ABAC_Security_Label_Details: 'Security label details',
			ABAC_Security_Label_Details_Policy_Version: 'Policy: {{policy}}, version {{version}}',
			ABAC_Room_Security_Marking_Show_Details: 'Room classification {{marking}}, show details',
		})
		.withSetting('ABAC_Security_Labels_Enabled', labelsOn)
		.withSetting('ABAC_Security_Labels_Display', display)
		.withEndpoint('GET', '/v1/abac/rooms/:rid/security-labels/marking', marking)
		.withEndpoint('POST', '/v1/abac/security-labels/describe', () => ({
			valid: true,
			marking: { text: 'NS SECRET', fgcolor: 'white', bgcolor: '#C62828' },
			portionMarking: { text: 'NS-S', fgcolor: 'white', bgcolor: '#C62828' },
			details: {
				policyName: 'NORTH SHIELD',
				policyVersion: '3',
				classification: { name: 'SECRET', marking: 'NS SECRET', color: '#C62828' },
				tags: [],
			},
		}))
		.build();
	return { wrapper, marking };
};

describe('RoomSecurityMarking', () => {
	it('shows the room classification marking, short or full as the workspace chooses (security-labels R21)', async () => {
		const { unmount } = render(<RoomSecurityMarking room={room} />, { wrapper: root().wrapper });
		expect(await screen.findByText('NS-S')).toBeInTheDocument();
		unmount();

		render(<RoomSecurityMarking room={room} />, { wrapper: root({ display: 'full' }).wrapper });
		expect(await screen.findByText('NS SECRET')).toBeInTheDocument();
	});

	it('opens the label details (security-labels R21)', async () => {
		render(<RoomSecurityMarking room={room} />, { wrapper: root().wrapper });

		await userEvent.click(await screen.findByRole('button', { name: 'Room classification NS SECRET, show details' }));

		expect(await screen.findByText('Security label details')).toBeInTheDocument();
	});

	it('shows nothing, and asks nothing, for a room without a classification or while labels are off (security-labels R21)', () => {
		const unlimited = root();
		const { container, unmount } = render(<RoomSecurityMarking room={{ _id: 'r2' }} />, { wrapper: unlimited.wrapper });
		expect(container).toBeEmptyDOMElement();
		expect(unlimited.marking).not.toHaveBeenCalled();
		unmount();

		const off = root({ labelsOn: false });
		const view = render(<RoomSecurityMarking room={room} />, { wrapper: off.wrapper });
		expect(view.container).toBeEmptyDOMElement();
		expect(off.marking).not.toHaveBeenCalled();
	});
});
