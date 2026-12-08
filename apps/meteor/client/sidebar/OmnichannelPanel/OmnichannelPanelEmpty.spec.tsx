import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import OmnichannelPanelEmpty from './OmnichannelPanelEmpty';

it('should turn on answer chats from the empty state while the agent is not taking chats', async () => {
	const changeAgentStatus = jest.fn().mockResolvedValue({ success: true });

	render(<OmnichannelPanelEmpty />, {
		wrapper: mockAppRoot()
			.withEndpoint('POST', '/v1/livechat/agent.status', changeAgentStatus)
			.withTranslations('en', 'core', { Not_taking_chats: "You're not taking chats", Turn_on_answer_chats: 'Turn on answer chats' })
			.build(),
	});

	expect(screen.getByText("You're not taking chats")).toBeInTheDocument();

	await userEvent.click(screen.getByRole('button', { name: 'Turn on answer chats' }));

	expect(changeAgentStatus).toHaveBeenCalledWith({ status: 'available' });
});
