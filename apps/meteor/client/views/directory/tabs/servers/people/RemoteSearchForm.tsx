import { Button, ButtonGroup, Field, FieldLabel, FieldRow, Text, TextInput } from '@rocket.chat/fuselage';
import type { KeyboardEvent } from 'react';
import { useId } from 'react';
import { useTranslation } from 'react-i18next';

import { FilterFields } from '../../../../../components/FilterBar';
import type { RemoteUserSearchForm } from '../types';

/** XEP-0055 fields outside a data form carry no label; these are their names */
const LEGACY_FIELD_LABELS: Record<string, string> = { first: 'First_name', last: 'Last_name', nick: 'Nickname', email: 'Email' };

export type RemoteSearchFormProps = {
	form: RemoteUserSearchForm;
	values: Record<string, string>;
	onChange: (values: Record<string, string>) => void;
	onSubmit: () => void;
	searching: boolean;
};

/** The fields another server's user directory offers, each a text input, and the button that searches (fmn-spiral-6 remote-rooms R6) */
const RemoteSearchForm = ({ form, values, onChange, onSubmit, searching }: RemoteSearchFormProps) => {
	const { t } = useTranslation();
	const id = useId();
	const filled = Object.values(values).some((value) => value.trim());
	const submit = () => {
		if (filled && !searching) {
			onSubmit();
		}
	};
	const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
		if (event.key === 'Enter') {
			event.preventDefault();
			submit();
		}
	};
	const labelOf = (field: RemoteUserSearchForm['fields'][number]) =>
		field.label || (LEGACY_FIELD_LABELS[field.var] ? t(LEGACY_FIELD_LABELS[field.var]) : field.var);

	return (
		<>
			<FilterFields>
				{form.fields.map((field) => (
					<Field key={field.var}>
						<FieldLabel htmlFor={`${id}-${field.var}`} required={field.required}>
							{labelOf(field)}
						</FieldLabel>
						<FieldRow>
							<TextInput
								id={`${id}-${field.var}`}
								value={values[field.var] ?? ''}
								onChange={(event) => onChange({ ...values, [field.var]: (event.target as HTMLInputElement).value })}
								onKeyDown={onKeyDown}
								autoComplete='off'
							/>
						</FieldRow>
					</Field>
				))}
			</FilterFields>
			{form.instructions && (
				<Text is='p' fontScale='p2' color='hint'>
					{form.instructions}
				</Text>
			)}
			<ButtonGroup align='end'>
				<Button variant='primary' disabled={!filled} loading={searching} onClick={submit}>
					{t('Search')}
				</Button>
			</ButtonGroup>
		</>
	);
};

export default RemoteSearchForm;
