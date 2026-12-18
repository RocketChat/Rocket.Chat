import { fireEvent, render, screen } from '@testing-library/react';

import OrganizationInfoForm from './OrganizationInfoForm.js';

it('renders without crashing', () => {
	const { container } = render(
		<OrganizationInfoForm
			currentStep={1}
			stepCount={1}
			organizationIndustryOptions={[]}
			organizationSizeOptions={[]}
			countryOptions={[]}
			onSubmit={() => undefined}
			onBackButtonClick={() => undefined}
		/>,
	);

	expect(container).not.toBeEmptyDOMElement();
});

it('filters country options when searching in the country select', () => {
	render(
		<OrganizationInfoForm
			currentStep={1}
			stepCount={1}
			organizationIndustryOptions={[]}
			organizationSizeOptions={[]}
			countryOptions={[
				['IN', 'India'],
				['US', 'United States'],
				['BR', 'Brazil'],
			]}
			onSubmit={() => undefined}
			onBackButtonClick={() => undefined}
		/>,
	);

	const countryInput = screen.getByRole('textbox', { name: /country/i });
	fireEvent.change(countryInput, { target: { value: 'Ind' } });

	expect(screen.getByText('India')).toBeInTheDocument();
	expect(screen.queryByText('Brazil')).not.toBeInTheDocument();
});
