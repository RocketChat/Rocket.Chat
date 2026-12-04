import type { IAbacAttributeDefinition } from '@rocket.chat/core-typings';
import { mockAppRoot } from '@rocket.chat/mock-providers';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { FormProvider, useForm } from 'react-hook-form';

import type { AbacAttributesFormData } from './AbacAttributesStep';
import AbacAttributesStep from './AbacAttributesStep';

const assignable = [
	{ key: 'clearance', values: ['secret'] },
	{ key: 'program', values: ['air-force'] },
	{ key: 'project', values: ['apollo'] },
];

const roomAttributes: IAbacAttributeDefinition[] = [
	{ key: 'clearance', values: ['secret'] },
	{ key: 'program', values: ['air-force'] },
];

const Step = ({ requiredKeys }: { requiredKeys: string[] }) => {
	const methods = useForm<AbacAttributesFormData>({ defaultValues: { attributes: roomAttributes } });

	return (
		<FormProvider {...methods}>
			<button onClick={() => methods.setValue('attributes.2.key', 'clearance', { shouldValidate: true })}>pick clearance in row 3</button>
			<AbacAttributesStep requiredKeys={requiredKeys} assignable={assignable} isPending={false} error={null} />
		</FormProvider>
	);
};

const renderStep = (requiredKeys: string[]) => {
	const view = render(<Step requiredKeys={requiredKeys} />, {
		wrapper: mockAppRoot().withTranslations('en', 'core', { Attribute: 'Attribute', Remove: 'Remove' }).build(),
	});

	return { rerenderWith: (keys: string[]) => view.rerender(<Step requiredKeys={keys} />) };
};

/** One label per row: required rows are labelled with their attribute, the others with "Attribute" */
const rowLabels = () =>
	screen
		.getAllByText(/^(Attribute|clearance|program|project)$/, { selector: 'label' })
		.map(({ textContent }) => textContent?.replace(/\*$/, ''));

describe('AbacAttributesStep', () => {
	it('should add a row for a key that becomes required while the form is open', () => {
		const { rerenderWith } = renderStep(['clearance']);
		expect(rowLabels()).toEqual(['clearance', 'Attribute']);

		rerenderWith(['clearance', 'project']);

		expect(rowLabels()).toEqual(['project', 'clearance', 'Attribute']);
	});

	it('should let a row added after the required set grew be removed', async () => {
		const { rerenderWith } = renderStep(['clearance']);
		rerenderWith(['clearance', 'project']);
		const removableBefore = screen.queryAllByRole('button', { name: 'Remove' }).length;

		await userEvent.click(screen.getByRole('button', { name: 'ABAC_Add_Attribute' }));

		expect(rowLabels()).toHaveLength(4);
		expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(removableBefore + 1);
	});

	it('should keep an added row removable when it repeats a required key', async () => {
		renderStep(['clearance']);
		await userEvent.click(screen.getByRole('button', { name: 'ABAC_Add_Attribute' }));
		const removable = screen.getAllByRole('button', { name: 'Remove' }).length;

		await userEvent.click(screen.getByRole('button', { name: 'pick clearance in row 3' }));

		expect(screen.getAllByRole('button', { name: 'Remove' })).toHaveLength(removable);
	});

	it('should not add a row for a required key the form already has', () => {
		const { rerenderWith } = renderStep(['clearance']);

		rerenderWith(['clearance', 'program']);

		expect(rowLabels()).toEqual(['clearance', 'program']);
		expect(screen.queryByRole('button', { name: 'Remove' })).not.toBeInTheDocument();
	});

	describe('with rules from a security policy', () => {
		const ruled = [
			{ key: 'classification', values: ['UNCLASSIFIED', 'SECRET', 'TOP SECRET'], rule: 'ordered' as const },
			{ key: 'releasable-to', values: ['NSO', 'FRA'], rule: 'anyOf' as const },
		];

		const RuledStep = ({ onValues }: { onValues: (values: AbacAttributesFormData) => void }) => {
			const methods = useForm<AbacAttributesFormData>({ defaultValues: { attributes: [] } });

			return (
				<FormProvider {...methods}>
					<button onClick={() => onValues(methods.getValues())}>read values</button>
					<AbacAttributesStep requiredKeys={['classification', 'releasable-to']} assignable={ruled} isPending={false} error={null} />
				</FormProvider>
			);
		};

		const renderRuled = () => {
			const onValues = jest.fn();
			render(<RuledStep onValues={onValues} />, {
				wrapper: mockAppRoot()
					.withTranslations('en', 'core', {
						ABAC_Attribute_Value_Or_Above: '{{value}} or above',
						ABAC_Attribute_Rule_Ordered_Hint: 'Ordered: members need this value or a higher one.',
						ABAC_Attribute_Rule_Any_Of_Hint: 'Any of: members need at least one of these values.',
					})
					.build(),
			});
			return { onValues };
		};

		it('describes each required attribute by its rule', () => {
			renderRuled();

			expect(screen.getByText('Ordered: members need this value or a higher one.')).toBeInTheDocument();
			expect(screen.getByText('Any of: members need at least one of these values.')).toBeInTheDocument();
		});

		it('takes one value of an ordered attribute, offered as that value or above', async () => {
			const { onValues } = renderRuled();

			await userEvent.click(screen.getByRole('textbox', { name: /^classification/ }));
			await userEvent.click(await screen.findByRole('option', { name: 'SECRET or above' }));
			await userEvent.click(screen.getByRole('button', { name: 'read values' }));

			expect(onValues).toHaveBeenLastCalledWith({
				attributes: expect.arrayContaining([{ key: 'classification', values: ['SECRET'] }]),
			});
		});
	});
});
