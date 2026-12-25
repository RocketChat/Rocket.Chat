import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import AgentInfo from './AgentInfo';

it('should show User not found when the user is no longer an agent', async () => {
	render(<AgentInfo uid='former-agent' />, {
		wrapper: mockAppRoot()
			.withEndpoint('GET', '/v1/livechat/users/agent/:_id', () => ({ user: null }) as never)
			.build(),
	});

	expect(await screen.findByText('User_not_found')).toBeInTheDocument();
});
