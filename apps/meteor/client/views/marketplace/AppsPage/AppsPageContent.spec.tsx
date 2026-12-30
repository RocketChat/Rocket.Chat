import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';

import { createFakeApp } from '../../../../tests/mocks/data';
import { useApps } from '../hooks/useApps';
import type { App } from '../types';
import AppsPageContent from './AppsPageContent';

jest.mock('../../../lib/apps/orchestrator', () => ({
	AppClientOrchestratorInstance: { getCategories: async () => [{ id: 'bots', title: 'Bots', hidden: false }] },
}));
jest.mock('../hooks/useApps');
jest.mock('../components/MarketplaceHeader', () => ({ __esModule: true, default: () => null }));
jest.mock('./FeaturedAppsSections', () => ({ __esModule: true, default: () => null }));
jest.mock('../AppsList', () => ({
	__esModule: true,
	default: ({ apps }: { apps: App[] }) => apps.map(({ id, name }) => <div key={id}>{name}</div>),
}));

const createApps = (length: number) =>
	Array.from({ length }, (_, index) =>
		createFakeApp({
			id: `app-${index}`,
			name: `App ${String(index + 1).padStart(2, '0')}`,
			purchaseType: 'buy',
			price: 0,
			isEnterpriseOnly: index % 2 === 0,
			categories: index < 40 ? ['Bots'] : [],
			modifiedAt: new Date(2026, 0, 1, 0, length - index).toISOString(),
		}),
	);

const mockApps = (marketplaceApps: App[]) =>
	jest.mocked(useApps).mockImplementation(
		({ select }: any = {}) =>
			({
				isPending: false,
				isError: false,
				error: null,
				data: select({ marketplaceApps, installedApps: [], privateApps: [] }),
			}) as any,
	);

const wrapper = mockAppRoot()
	.withRouteParameter('context', 'explore')
	.withTranslations('en', 'core', {
		All_Prices: 'All prices',
		All_categories: 'All categories',
		Free_Apps: 'Free apps',
		Most_recent_updated: 'Most recent updated',
		Search_Apps: 'Search apps',
		Showing_results_of: 'Showing results {{from}} - {{to}} of {{total}}',
	})
	.build();

const goToPage2 = async () => {
	await userEvent.click(screen.getByRole('button', { name: /^(Page )?2$/ }));
	expect(screen.getByText('Showing results 26 - 50 of 60')).toBeInTheDocument();
};

beforeAll(() => {
	// jsdom does not implement it, and the list scrolls to the top when the page changes
	Element.prototype.scrollTo = jest.fn();
});

beforeEach(() => mockApps(createApps(60)));

it('should return to the first page when a filter changes', async () => {
	render(<AppsPageContent />, { wrapper });
	await goToPage2();

	await userEvent.click(screen.getByText('All prices'));
	await userEvent.click(screen.getByText('Free apps'));

	expect(screen.getByText('Showing results 1 - 25 of 30')).toBeInTheDocument();
	expect(screen.getByText('App 02')).toBeInTheDocument();
});

it('should return to the first page when a category is selected', async () => {
	render(<AppsPageContent />, { wrapper });
	await goToPage2();

	await userEvent.click(screen.getByText('All categories'));
	await userEvent.click(await screen.findByText('Bots'));

	expect(screen.getByText('Showing results 1 - 25 of 40')).toBeInTheDocument();
});

it('should return to the first page when the sorting changes', async () => {
	render(<AppsPageContent />, { wrapper });
	await goToPage2();

	await userEvent.click(screen.getByText('Most recent updated'));
	await userEvent.click(screen.getByText('Z-A'));

	expect(screen.getByText('Showing results 1 - 25 of 60')).toBeInTheDocument();
	expect(screen.getByText('App 60')).toBeInTheDocument();
});

it('should return to the first page when searching', async () => {
	render(<AppsPageContent />, { wrapper });
	await goToPage2();

	await userEvent.type(screen.getByPlaceholderText('Search apps'), 'App 0');

	expect(await screen.findByText('Showing results 1 - 9 of 9')).toBeInTheDocument();
});

it('should stay on the current page when the apps are refreshed', async () => {
	const { rerender } = render(<AppsPageContent />, { wrapper });
	await goToPage2();

	mockApps(createApps(61));
	rerender(<AppsPageContent />);

	expect(screen.getByText('Showing results 26 - 50 of 61')).toBeInTheDocument();
});
