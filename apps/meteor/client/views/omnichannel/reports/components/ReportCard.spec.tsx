import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';

import { ReportCard } from './ReportCard';

it('shows the title of the download button in the language of the user', () => {
	render(
		<ReportCard
			id='report'
			title='Report'
			periodSelectorProps={{ periods: ['today'], value: 'today', onChange: jest.fn() }}
			downloadProps={{ attachmentName: 'report', headers: [], dataAvailable: true, dataExtractor: () => [] }}
		>
			content
		</ReportCard>,
		{ wrapper: mockAppRoot().withTranslations('en', 'core', { Download_CSV: 'Baixar CSV' }).build() },
	);

	expect(screen.getByTitle('Baixar CSV')).toBeInTheDocument();
});
