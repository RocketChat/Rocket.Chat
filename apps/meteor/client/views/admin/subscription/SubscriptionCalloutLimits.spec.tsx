import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { SubscriptionCalloutLimits } from './SubscriptionCalloutLimits';

const mockUseLicenseLimitsByBehavior = jest.fn();

jest.mock('../../../hooks/useLicenseLimitsByBehavior', () => ({
	useLicenseLimitsByBehavior: () => mockUseLicenseLimitsByBehavior(),
}));

jest.mock('./hooks/useCheckoutUrl', () => ({
	useCheckoutUrl: () => () => 'https://example.com/checkout',
}));

it('should name the reached license limit when services disruptions may occur', () => {
	mockUseLicenseLimitsByBehavior.mockReturnValue({ start_fair_policy: ['activeUsers'] });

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

it('should show the limit exceeded callout when all premium capabilities are disabled', () => {
	mockUseLicenseLimitsByBehavior.mockReturnValue({ invalidate_license: ['activeUsers'] });

	render(<SubscriptionCalloutLimits />, {
		wrapper: mockAppRoot()
			.withTranslations('en', 'core', {
				'subscription.callout.activeUsers': 'seats',
				'subscription.callout.allPremiumCapabilitiesDisabled': 'All Premium capabilities disabled',
				'subscription.callout.description.limitsExceeded_one':
					'Your workspace exceeded the <1>{{val}}</1> license limit. <3>Manage your subscription</3> to increase limits.',
				'subscription.callout.description.limitsExceeded_other':
					'Your workspace exceeded the <1>{{val, list}}</1> license limits. <3>Manage your subscription</3> to increase limits.',
			})
			.build(),
	});

	expect(screen.getByText('All Premium capabilities disabled')).toBeInTheDocument();
	expect(screen.getByText(/exceeded the seats license limit\./)).toBeInTheDocument();
});
