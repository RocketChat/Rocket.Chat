import { render, screen, waitFor } from '@testing-library/react';

import { useElementDisabled } from './useElementDisabled';

const Probe = ({ label }: { label: string }) => {
	const [disabled, ref] = useElementDisabled(false);

	return (
		<div ref={ref} data-testid={label} data-disabled={disabled}>
			{label}
		</div>
	);
};

it('should follow a fieldset around the element that is disabled and enabled without a render', async () => {
	render(
		<fieldset data-testid='fieldset'>
			<Probe label='probe' />
		</fieldset>,
	);
	const fieldset = screen.getByTestId('fieldset') as HTMLFieldSetElement;
	const probe = screen.getByTestId('probe');
	expect(probe).toHaveAttribute('data-disabled', 'false');

	fieldset.disabled = true;
	await waitFor(() => expect(probe).toHaveAttribute('data-disabled', 'true'));

	fieldset.disabled = false;
	await waitFor(() => expect(probe).toHaveAttribute('data-disabled', 'false'));
});

it('should leave the first legend of a disabled fieldset enabled', () => {
	render(
		<fieldset disabled>
			<legend>
				<Probe label='in the legend' />
			</legend>
			<Probe label='in the fieldset' />
		</fieldset>,
	);

	expect(screen.getByTestId('in the legend')).toHaveAttribute('data-disabled', 'false');
	expect(screen.getByTestId('in the fieldset')).toHaveAttribute('data-disabled', 'true');
});
