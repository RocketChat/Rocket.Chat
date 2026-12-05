import type { IMessage } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import MessageSecurityLabel from './MessageSecurityLabel';

const sender = { _id: 'elena', username: 'elena.fischer', name: 'Elena Fischer' };
const secretIntel = {
	policyId: '1.2.3',
	classification: 4,
	categories: [{ tagSetId: '1.2.3.1', tagType: 'restrictive' as const, lacv: '2' }],
};

const message: Pick<IMessage, 'securityLabel' | 'securityLabelMeta' | 'u'> = {
	u: sender,
	securityLabel: secretIntel,
	securityLabelMeta: { source: 'sender', appliedBy: sender, appliedAt: new Date('2026-12-04T09:52:00Z') },
};

const root = (display = 'short') =>
	mockAppRoot()
		.withTranslations('en', 'core', {
			ABAC_No_Label: 'No label',
			ABAC_Classification: 'Classification',
			ABAC_Security_Label_Details: 'Security label details',
			ABAC_Security_Label_Details_Policy_Version: 'Policy: {{policy}}, version {{version}}',
			ABAC_Security_Label_Details_Applied: 'Applied by {{name}} at {{time}}',
			ABAC_Security_Label_Show_Details: 'Security label {{marking}}, show details',
		})
		.withSetting('ABAC_Security_Labels_Display', display)
		.withSetting('UI_Use_Real_Name', true)
		.withEndpoint('POST', '/v1/abac/security-labels/describe', () => ({
			valid: true,
			marking: { text: 'NS SECRET • INTEL', fgcolor: 'white', bgcolor: '#C62828' },
			portionMarking: { text: 'NS-S • INTEL', fgcolor: 'white', bgcolor: '#C62828' },
			details: {
				policyName: 'NORTH SHIELD',
				policyVersion: '3',
				classification: { name: 'SECRET', marking: 'NS SECRET', color: '#C62828' },
				tags: [{ name: 'Special category', tagType: 'restrictive' as const, categories: ['INTEL'] }],
			},
		}))
		.build();

describe('MessageSecurityLabel', () => {
	it('shows "No label" on a message without a label', () => {
		render(<MessageSecurityLabel message={{ u: sender }} />, { wrapper: root() });

		expect(screen.getByText('No label')).toBeInTheDocument();
		expect(screen.queryByRole('button')).not.toBeInTheDocument();
	});

	it('shows the short marking by default and the full marking when the workspace chooses it', async () => {
		const { unmount } = render(<MessageSecurityLabel message={message} />, { wrapper: root() });
		expect(await screen.findByText('NS-S • INTEL')).toBeInTheDocument();
		unmount();

		render(<MessageSecurityLabel message={message} />, { wrapper: root('full') });
		expect(await screen.findByText('NS SECRET • INTEL')).toBeInTheDocument();
	});

	it('shows the label of a stored message, which also carries its creation date', async () => {
		const describe = jest.fn((params: { label: object }) => ({
			valid: true,
			marking: { text: 'NS SECRET • INTEL', fgcolor: 'white', bgcolor: '#C62828' },
			portionMarking: { text: Object.keys(params.label).sort().join(','), fgcolor: 'white', bgcolor: '#C62828' },
			details: { policyName: 'NORTH SHIELD', policyVersion: '3', tags: [] },
		}));
		const wrapper = mockAppRoot()
			.withSetting('ABAC_Security_Labels_Display', 'short')
			.withEndpoint('POST', '/v1/abac/security-labels/describe', describe)
			.build();
		const stored = { ...message, securityLabel: { ...secretIntel, creationDateTime: new Date('2026-12-04T09:52:00Z') } };

		render(<MessageSecurityLabel message={stored} />, { wrapper });

		expect(await screen.findByText('categories,classification,policyId')).toBeInTheDocument();
	});

	it('opens the label details, naming the policy, who applied it and each category', async () => {
		render(<MessageSecurityLabel message={message} />, { wrapper: root() });

		await userEvent.click(await screen.findByRole('button', { name: 'Security label NS SECRET • INTEL, show details' }));

		const dialog = await screen.findByRole('dialog', { name: 'Security label details' });
		expect(dialog).toHaveTextContent('Policy: NORTH SHIELD, version 3');
		expect(dialog).toHaveTextContent(/Applied by Elena Fischer at/);
		expect(dialog).toHaveTextContent('NS SECRET');
		expect(dialog).toHaveTextContent('Special category');
		expect(dialog).toHaveTextContent('INTEL');
	});
});
