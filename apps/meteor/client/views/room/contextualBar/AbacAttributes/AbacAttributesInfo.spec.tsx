import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import AbacAttributesInfo from './AbacAttributesInfo';

const appRoot = mockAppRoot().withTranslations('en', 'core', {
	ABAC_Not_set: 'Not set',
	ABAC_Room_attributes_missing: 'Room attributes missing',
	ABAC_Room_attributes_missing_channel: 'unlock this channel',
	ABAC_Room_attributes_missing_team: 'unlock this team',
	ABAC_Manage_attributes: 'Manage attributes',
	ABAC_Attribute_Value_Or_Above: '{{value}} or above',
	ABAC_Attribute_Rule_Any_Of_Hint: 'Any of: members need at least one of these values.',
	ABAC_Attribute_Rule_Ordered_Hint: 'Ordered: members need this value or a higher one.',
	ABAC_Workspace_Policy: 'Workspace policy: {{name}}',
	ABAC_Security_Labels: 'Security labels',
	ABAC_Manage_labels: 'Manage labels',
	Enabled: 'Enabled',
	Disabled: 'Disabled',
});

const renderInfo = (props: Partial<Parameters<typeof AbacAttributesInfo>[0]> = {}) => {
	const onManage = jest.fn();
	render(<AbacAttributesInfo attributes={[]} requiredKeys={[]} isTeam={false} onManage={onManage} onClose={jest.fn()} {...props} />, {
		wrapper: appRoot.build(),
	});

	return { onManage };
};

describe('AbacAttributesInfo', () => {
	it('should show the missing attributes state for a channel with no attributes and no required keys', () => {
		renderInfo();

		expect(screen.getByText('Room attributes missing')).toBeInTheDocument();
		expect(screen.getByText('unlock this channel')).toBeInTheDocument();
	});

	it('should name the team in the missing attributes state of a team', () => {
		renderInfo({ isTeam: true });

		expect(screen.getByText('unlock this team')).toBeInTheDocument();
	});

	it('should mark every required key the room lacks as not set', () => {
		renderInfo({ requiredKeys: ['clearance', 'program'] });

		expect(within(screen.getByRole('region', { name: 'clearance' })).getByText('Not set')).toBeInTheDocument();
		expect(within(screen.getByRole('region', { name: 'program' })).getByText('Not set')).toBeInTheDocument();
		expect(screen.queryByText('Room attributes missing')).not.toBeInTheDocument();
	});

	it('should list the values set and mark a required key added later as not set', () => {
		renderInfo({
			attributes: [
				{ key: 'clearance', values: ['secret'] },
				{ key: 'program', values: ['air-force', 'navy'] },
			],
			requiredKeys: ['clearance', 'project'],
		});

		const program = screen.getByRole('region', { name: 'program' });
		expect(within(program).getByText('air-force')).toBeInTheDocument();
		expect(within(program).getByText('navy')).toBeInTheDocument();
		expect(within(screen.getByRole('region', { name: 'clearance' })).queryByText('Not set')).not.toBeInTheDocument();
		expect(within(screen.getByRole('region', { name: 'project' })).getByText('Not set')).toBeInTheDocument();
	});

	it('should show an ordered attribute as its highest value or above, and each rule beside its attribute', () => {
		renderInfo({
			attributes: [
				{ key: 'classification', values: ['CONFIDENTIAL', 'SECRET'] },
				{ key: 'releasable-to', values: ['NSO', 'FRA'] },
			],
			assignable: [
				{ key: 'classification', values: ['UNCLASSIFIED', 'CONFIDENTIAL', 'SECRET'], rule: 'ordered' },
				{ key: 'releasable-to', values: ['NSO', 'FRA', 'BRA'], rule: 'anyOf' },
			],
		});

		const classification = screen.getByRole('region', { name: 'classification' });
		expect(within(classification).getByText('SECRET or above')).toBeInTheDocument();
		expect(within(classification).queryByText('CONFIDENTIAL')).not.toBeInTheDocument();
		expect(within(classification).getByLabelText('Ordered: members need this value or a higher one.')).toBeInTheDocument();
		const releasableTo = screen.getByRole('region', { name: 'releasable-to' });
		expect(within(releasableTo).getByText('NSO')).toBeInTheDocument();
		expect(within(releasableTo).getByLabelText('Any of: members need at least one of these values.')).toBeInTheDocument();
	});

	it('should name the workspace policy the attributes come from', () => {
		renderInfo({ requiredKeys: ['classification'], policy: { name: 'NORTH SHIELD', version: '3' } });

		expect(screen.getByText('Workspace policy: NORTH SHIELD')).toBeInTheDocument();
	});

	it('should open the form from Manage attributes', async () => {
		const { onManage } = renderInfo({ requiredKeys: ['clearance'] });

		await userEvent.click(screen.getByRole('button', { name: 'Manage attributes' }));

		expect(onManage).toHaveBeenCalledTimes(1);
	});

	describe('security labels', () => {
		const attributes = [{ key: 'clearance', values: ['secret'] }];

		it.each([
			[false, 'Disabled'],
			[true, 'Enabled'],
		])('shows whether labels are on (%s) and opens their settings', async (securityLabelsEnabled, state) => {
			const onManageLabels = jest.fn();
			const { onManage } = renderInfo({ attributes, securityLabelsEnabled, onManageLabels });

			const section = screen.getByRole('region', { name: 'Security labels' });
			expect(within(section).getByText(state)).toBeInTheDocument();

			await userEvent.click(within(section).getByRole('button', { name: 'Manage labels' }));
			expect(onManageLabels).toHaveBeenCalled();

			await userEvent.click(screen.getByRole('button', { name: 'Manage attributes' }));
			expect(onManage).toHaveBeenCalled();
		});

		it('leaves labels out when the workspace offers none', () => {
			renderInfo({ attributes });

			expect(screen.queryByRole('region', { name: 'Security labels' })).not.toBeInTheDocument();
			expect(screen.getByRole('button', { name: 'Manage attributes' })).toBeInTheDocument();
		});
	});
});
