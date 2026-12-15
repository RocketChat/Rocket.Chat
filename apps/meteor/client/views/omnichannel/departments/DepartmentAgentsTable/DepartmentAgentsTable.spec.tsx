import { mockAppRoot } from '@rocket.chat/mock-providers';
import { ModalContext } from '@rocket.chat/ui-contexts';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { useState } from 'react';
import { useForm } from 'react-hook-form';

import DepartmentAgentsTable from './DepartmentAgentsTable';
import type { EditDepartmentFormData, IDepartmentAgent } from '../definitions';

const createAgents = (total: number): IDepartmentAgent[] =>
	Array.from({ length: total }, (_, i) => {
		const num = String(i + 1).padStart(2, '0');
		return {
			agentId: `agent-${num}`,
			username: `dept-agent-${num}`,
			name: `Dept Agent ${num}`,
			count: i + 1,
			order: i + 1,
		};
	});

const TestWrapper = ({
	initialAgents,
	onSubmit = jest.fn(),
}: {
	initialAgents: IDepartmentAgent[];
	onSubmit?: (data: EditDepartmentFormData) => void;
}) => {
	const [currentModal, setCurrentModal] = useState<ReactNode>(null);
	const { control, register, handleSubmit } = useForm<EditDepartmentFormData>({
		defaultValues: {
			name: 'Support',
			email: 'support@example.com',
			description: '',
			enabled: true,
			maxNumberSimultaneousChat: 0,
			showOnRegistration: true,
			showOnOfflineForm: true,
			abandonedRoomsCloseCustomMessage: '',
			requestTagBeforeClosingChat: false,
			offlineMessageChannelName: '',
			visitorInactivityTimeoutInSeconds: 0,
			waitingQueueMessage: '',
			departmentsAllowedToForward: [],
			fallbackForwardDepartment: '',
			agentList: initialAgents,
			chatClosingTags: [],
			allowReceiveForwardOffline: false,
		},
	});

	return (
		<ModalContext.Provider value={{ modal: { setModal: setCurrentModal }, currentModal: { component: currentModal } }}>
			<form onSubmit={handleSubmit(onSubmit)}>
				<DepartmentAgentsTable control={control} register={register} />
				<button type='submit'>Submit</button>
			</form>
			{currentModal}
		</ModalContext.Provider>
	);
};

const renderTable = (totalAgents: number, onSubmit = jest.fn()) => {
	const wrapper = mockAppRoot()
		.withEndpoint('GET', '/v1/livechat/users/agent', () => ({ users: [], count: 0, offset: 0, total: 0 }))
		.withTranslations('en', 'core', {
			Agents: 'Agents',
			Name: 'Name',
			Count: 'Count',
			Order: 'Order',
			Remove: 'Remove',
			Delete: 'Delete',
			Showing_results_counter: 'Showing results {{from}} - {{to}} of {{total}}',
		})
		.build();

	return render(<TestWrapper initialAgents={createAgents(totalAgents)} onSubmit={onSubmit} />, { wrapper });
};

const getAgentRow = (name: string) => screen.getByRole('row', { name: new RegExp(name) });

describe('DepartmentAgentsTable', () => {
	it('displays and edits the correct agent Count and Order on page 2 without mutating page 1', async () => {
		const onSubmit = jest.fn();
		renderTable(27, onSubmit);

		const page1Row = getAgentRow('Dept Agent 01');
		expect(within(page1Row).getByTitle('Count')).toHaveValue(1);
		expect(within(page1Row).getByTitle('Order')).toHaveValue(1);

		await userEvent.click(screen.getByRole('button', { name: 'Page 2' }));

		const row26 = getAgentRow('Dept Agent 26');
		const row27 = getAgentRow('Dept Agent 27');

		expect(within(row26).getByTitle('Count')).toHaveValue(26);
		expect(within(row26).getByTitle('Order')).toHaveValue(26);
		expect(within(row27).getByTitle('Count')).toHaveValue(27);
		expect(within(row27).getByTitle('Order')).toHaveValue(27);

		const count26Input = within(row26).getByTitle('Count');
		await userEvent.clear(count26Input);
		await userEvent.type(count26Input, '99');

		const order26Input = within(row26).getByTitle('Order');
		await userEvent.clear(order26Input);
		await userEvent.type(order26Input, '88');

		await userEvent.click(screen.getByRole('button', { name: 'Page 1' }));

		const page1RowAfterEdit = getAgentRow('Dept Agent 01');
		expect(within(page1RowAfterEdit).getByTitle('Count')).toHaveValue(1);
		expect(within(page1RowAfterEdit).getByTitle('Order')).toHaveValue(1);

		onSubmit.mockClear();
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));

		expect(onSubmit).toHaveBeenCalledTimes(1);
		const submittedAgents = onSubmit.mock.calls[0][0].agentList as IDepartmentAgent[];
		expect(submittedAgents[0].count).toBe(1);
		expect(submittedAgents[0].order).toBe(1);
		expect(submittedAgents[25].count).toBe(99);
		expect(submittedAgents[25].order).toBe(88);
	});

	it('removes the targeted agent on page 2 instead of page 1', async () => {
		const onSubmit = jest.fn();
		renderTable(27, onSubmit);

		await userEvent.click(screen.getByRole('button', { name: 'Page 2' }));

		const row26 = getAgentRow('Dept Agent 26');
		await userEvent.click(within(row26).getByRole('button', { name: 'Remove' }));
		await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

		expect(screen.queryByText('Dept Agent 26')).not.toBeInTheDocument();
		const row27 = getAgentRow('Dept Agent 27');
		expect(within(row27).getByTitle('Count')).toHaveValue(27);
		expect(within(row27).getByTitle('Order')).toHaveValue(27);

		await userEvent.click(screen.getByRole('button', { name: 'Page 1' }));
		expect(screen.getByText('Dept Agent 01')).toBeInTheDocument();

		onSubmit.mockClear();
		await userEvent.click(screen.getByRole('button', { name: 'Submit' }));
		const submittedAgents = onSubmit.mock.calls[0][0].agentList as IDepartmentAgent[];
		expect(submittedAgents).toHaveLength(26);
		expect(submittedAgents.map((a) => a.username)).not.toContain('dept-agent-26');
		expect(submittedAgents[0].username).toBe('dept-agent-01');
	});

	it('returns to the previous page when removing the only remaining agent on the last page', async () => {
		renderTable(26);

		await userEvent.click(screen.getByRole('button', { name: 'Page 2' }));
		const row26 = getAgentRow('Dept Agent 26');

		await userEvent.click(within(row26).getByRole('button', { name: 'Remove' }));
		await userEvent.click(await screen.findByRole('button', { name: 'Delete' }));

		expect(screen.getByText('Dept Agent 01')).toBeInTheDocument();
		expect(screen.getByText('Dept Agent 25')).toBeInTheDocument();
	});
});
