import { Field, FieldHint, FieldLabel, FieldRow, ToggleSwitch } from '@rocket.chat/fuselage-forms';
import type { TranslationKey } from '@rocket.chat/ui-contexts';
import type { ComponentProps } from 'react';
import { Controller, useFormContext } from 'react-hook-form';
import { useTranslation } from 'react-i18next';

import type { AbacRoomCreation } from './useAbacRoomCreation';

type AbacManagedFieldProps = {
	abac: AbacRoomCreation;
	canCreatePrivate: boolean;
	/** The room is federated in a way that cannot take attributes */
	federated?: boolean;
	/** The room is an XMPP room that can take attributes, outside enforcement */
	xmpp?: boolean;
} & Omit<ComponentProps<typeof Field>, 'children'>;

const getHintKey = (
	{ enforced, canCreateManaged }: AbacRoomCreation,
	canCreatePrivate: boolean,
	federated: boolean,
	xmpp: boolean,
): TranslationKey => {
	if (federated) {
		return 'ABAC_Managed_Federated_Hint';
	}

	if (!canCreateManaged) {
		return 'ABAC_Managed_Not_Allowed_Hint';
	}

	if (!canCreatePrivate) {
		return 'ABAC_Managed_Private_Only_Hint';
	}

	if (xmpp) {
		return 'ABAC_Managed_XMPP_Hint';
	}

	if (enforced) {
		return 'ABAC_Managed_Enforced_Hint';
	}

	return 'ABAC_Managed_Hint';
};

const AbacManagedField = ({ abac, canCreatePrivate, federated = false, xmpp = false, ...props }: AbacManagedFieldProps) => {
	const { t } = useTranslation();
	const { control } = useFormContext<{ isAbacManaged: boolean }>();

	return (
		<Field {...props}>
			<FieldRow>
				<FieldLabel>{t('ABAC_Managed')}</FieldLabel>
				<Controller
					control={control}
					name='isAbacManaged'
					render={({ field: { value, ...field } }) => (
						<ToggleSwitch
							{...field}
							checked={value}
							disabled={federated || (abac.enforced && !xmpp) || !abac.canCreateManaged || !canCreatePrivate}
						/>
					)}
				/>
			</FieldRow>
			<FieldHint>{t(getHintKey(abac, canCreatePrivate, federated, xmpp))}</FieldHint>
		</Field>
	);
};

export default AbacManagedField;
