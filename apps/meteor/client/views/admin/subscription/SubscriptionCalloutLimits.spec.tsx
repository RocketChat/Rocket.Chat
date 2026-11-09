import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { SubscriptionCalloutLimits } from './SubscriptionCalloutLimits';

jest.mock('../../../hooks/useLicenseLimitsByBehavior', () => ({
	useLicenseLimitsByBehavior: () => ({ start_fair_policy: ['activeUsers'] }),
}));

jest.mock('./hooks/useCheckoutUrl', () => ({
	useCheckoutUrl: () => () => 'https://example.com/checkout',
}));

it('should name the reached license limit when services disruptions may occur', () => {
	render(<SubscriptionCalloutLimits />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				'subscription.callout.activeUsers': 'seats',
				'subscription.callout.description.limitsReached':
					'Your workspace reached the <1>{{val}}</1> license limit. <3>Manage your subscription</3> to increase limits.',
			})
			.build(),
	});

	expect(screen.getByText(/reached the seats license limit/)).toBeInTheDocument();
});
