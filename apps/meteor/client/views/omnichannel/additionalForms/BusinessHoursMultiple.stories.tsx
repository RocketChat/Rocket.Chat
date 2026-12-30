import { Box, FieldGroup } from '@rocket.chat/fuselage';
import type { StoryObj, Meta } from '@storybook/react';

import { createFakeDepartment } from '../../../../tests/mocks/data';
import { appRoot } from '../../../stories/appRoot';
import { formDecorator } from '../../../stories/decorators';
import type { BusinessHoursFormData } from '../businessHours/BusinessHoursForm';
import BusinessHoursMultiple from './BusinessHoursMultiple';

const departments = [createFakeDepartment({ name: 'Support' }), createFakeDepartment({ name: 'Marketing' })];

export default {
	component: BusinessHoursMultiple,
	parameters: {
		layout: 'fullscreen',
		...appRoot((root) =>
			root
				.withJohnDoe()
				.withLicense(['livechat-enterprise'])
				.withEndpoint('GET', '/v1/livechat/department', () => ({
					departments,
					count: departments.length,
					offset: 0,
					total: departments.length,
				})),
		),
	},
	decorators: [
		(Story) => (
			<Box maxWidth='x600' alignSelf='center' width='full' margin={24}>
				<FieldGroup>
					<Story />
				</FieldGroup>
			</Box>
		),
		formDecorator<BusinessHoursFormData>({
			active: true,
			name: 'Weekdays',
			departments: departments.map(({ _id, name }) => ({ value: _id, label: name })),
		}),
	],
} satisfies Meta<typeof BusinessHoursMultiple>;

export const Default: StoryObj<typeof BusinessHoursMultiple> = {
	name: 'BusinessHoursMultiple',
};
