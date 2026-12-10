import { useMemo } from 'react';
import { Trans, useTranslation } from 'react-i18next';

/**
 * A setting's alert, translated when it is a translation key, with the few HTML tags alerts use.
 */
export const useSettingAlert = (alert: string | undefined) => {
	const { i18n } = useTranslation();

	return useMemo(
		() =>
			alert && (
				<Trans
					i18nKey={i18n.exists(alert) ? alert : undefined}
					defaults={alert}
					components={{
						b: <b />,
						strong: <strong />,
						br: <br />,
						ul: <ul />,
						li: <li />,
					}}
				/>
			),
		[alert, i18n],
	);
};
