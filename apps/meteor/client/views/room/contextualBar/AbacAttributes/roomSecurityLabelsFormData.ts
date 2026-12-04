import type { IRoomSecurityLabels, SecurityLabelOptions } from '@rocket.chat/core-typings';

import { toSecurityLabelFieldsValue } from '../../../../components/ABAC/SecurityLabels';
import type { SecurityLabelFieldsValue } from '../../../../components/ABAC/SecurityLabels';

export type SecurityLabelsFormData = {
	enabled: boolean;
	/** The room's default label, as its fields hold it */
	defaultLabel: SecurityLabelFieldsValue;
};

/**
 * The form's starting values: the room's settings, with the default label spread over the tags it can be picked from.
 */
export const toSecurityLabelsFormData = (
	settings: IRoomSecurityLabels | undefined,
	options: SecurityLabelOptions | undefined,
): SecurityLabelsFormData => ({
	enabled: Boolean(settings?.enabled),
	defaultLabel: toSecurityLabelFieldsValue(settings?.defaultLabel, options),
});
