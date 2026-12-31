import {
	Button,
	Modal,
	ModalClose,
	ModalContent,
	ModalFooter,
	ModalFooterAnnotation,
	ModalFooterControllers,
	ModalHeader,
	ModalHeaderText,
	ModalIcon,
	ModalTagline,
	ModalTitle,
} from '@rocket.chat/fuselage';
import { useStableCallback } from '@rocket.chat/fuselage-hooks';
import type { Keys as IconName } from '@rocket.chat/icons';
import type { ReactElement, ReactNode, ComponentPropsWithoutRef } from 'react';
import { useId, useEffect, useRef } from 'react';
import { useTranslation } from 'react-i18next';

import { modalStore } from '../../../providers/ModalProvider/ModalStore';
import type { RequiredModalProps } from './withDoNotAskAgain';
import { withDoNotAskAgain } from './withDoNotAskAgain';

type VariantType = 'danger' | 'secondary-danger' | 'warning' | 'info' | 'success' | 'upsell';

export type GenericModalProps = RequiredModalProps & {
	variant?: VariantType;
	children?: ReactNode;
	cancelText?: ReactNode;
	confirmText?: ReactNode;
	title?: string | ReactElement<any>;
	icon?: IconName | ReactElement<any> | null;
	confirmDisabled?: boolean;
	confirmLoading?: boolean;
	/** Symmetric with `confirmDisabled`: for a modal whose action, once started, cannot be called back. */
	cancelDisabled?: boolean;
	tagline?: ReactNode;
	onCancel?: () => Promise<void> | void;
	onClose?: () => Promise<void> | void;
	onDismiss?: () => Promise<void> | void;
	annotation?: ReactNode;
} & Omit<ComponentPropsWithoutRef<typeof Modal>, 'title'>;

const iconMap: Record<string, IconName> = {
	danger: 'modal-warning',
	warning: 'modal-warning',
	info: 'info',
	success: 'check',
};

const getButtonProps = (variant: VariantType): ComponentPropsWithoutRef<typeof Button> => {
	switch (variant) {
		case 'danger':
			return { variant: 'danger' };
		case 'secondary-danger':
			return { variant: 'secondary-danger' };
		case 'warning':
		case 'upsell':
			return { variant: 'primary' };
		default:
			return {};
	}
};

const renderIcon = (icon: GenericModalProps['icon'], variant: VariantType): ReactNode => {
	if (icon === null || iconMap[variant] === undefined) {
		return null;
	}

	if (icon === undefined) {
		return (
			<ModalIcon
				variant={variant === 'danger' || variant === 'info' || variant === 'warning' || variant === 'success' ? variant : undefined}
				name={iconMap[variant]}
			/>
		);
	}

	if (typeof icon === 'string') {
		return <ModalIcon name={icon} />;
	}

	return icon;
};

const GenericModal = ({
	variant = 'info',
	children,
	cancelText,
	confirmText,
	title,
	icon,
	onCancel,
	onClose = onCancel,
	onDismiss = onClose,
	onConfirm,
	dontAskAgain,
	confirmDisabled,
	confirmLoading,
	cancelDisabled,
	tagline,
	onSubmit,
	annotation,
	...props
}: GenericModalProps) => {
	const { t } = useTranslation();
	const genericModalId = useId();

	const dismissedRef = useRef(true);

	const handleConfirm = useStableCallback(() => {
		dismissedRef.current = false;
		void onConfirm?.();
	});

	const handleCancel = useStableCallback(() => {
		dismissedRef.current = false;
		void onCancel?.();
	});

	const latestSubmitRef = useRef(0);

	const handleSubmit = useStableCallback(() => {
		const thisModal = modalStore.current;
		const submit = ++latestSubmitRef.current;
		dismissedRef.current = false;
		// A submit that keeps this modal open, such as one that fails validation, still lets a later dismissal reach onDismiss.
		void Promise.resolve(onSubmit?.()).finally(() => {
			if (submit === latestSubmitRef.current && modalStore.current === thisModal) {
				dismissedRef.current = true;
			}
		});
	});

	const handleCloseButtonClick = useStableCallback(() => {
		dismissedRef.current = true;
		void onClose?.();
	});

	const handleDismiss = useStableCallback(() => {
		dismissedRef.current = true;
		void onDismiss?.();
	});

	useEffect(() => {
		const thisModal = modalStore.current;

		return () => {
			if (thisModal === modalStore.current) return;
			if (!dismissedRef.current && !modalStore.wasDismissedByUser(thisModal)) return;
			handleDismiss();
		};
	}, [handleDismiss]);

	return (
		<Modal aria-labelledby={`${genericModalId}-title`} onSubmit={onSubmit && handleSubmit} {...props}>
			<ModalHeader>
				{renderIcon(icon, variant)}
				<ModalHeaderText>
					{tagline && <ModalTagline subtle={variant === 'upsell'}>{tagline}</ModalTagline>}
					<ModalTitle id={`${genericModalId}-title`}>{title ?? t('Are_you_sure')}</ModalTitle>
				</ModalHeaderText>
				{onClose && <ModalClose tabIndex={-1} aria-label={t('Close')} onClick={handleCloseButtonClick} />}
			</ModalHeader>
			<ModalContent>{children}</ModalContent>
			<ModalFooter justify={dontAskAgain || annotation ? 'space-between' : 'end'}>
				{dontAskAgain}
				{annotation && !dontAskAgain && <ModalFooterAnnotation>{annotation}</ModalFooterAnnotation>}
				<ModalFooterControllers>
					{onCancel && (
						<Button variant='secondary' disabled={cancelDisabled} onClick={handleCancel}>
							{cancelText ?? t('Cancel')}
						</Button>
					)}
					{onSubmit && (
						<Button {...getButtonProps(variant)} type='submit' disabled={confirmDisabled} loading={confirmLoading}>
							{confirmText ?? t('Ok')}
						</Button>
					)}
					{!onSubmit && onConfirm && (
						<Button {...getButtonProps(variant)} onClick={handleConfirm} disabled={confirmDisabled} loading={confirmLoading}>
							{confirmText ?? t('Ok')}
						</Button>
					)}
				</ModalFooterControllers>
			</ModalFooter>
		</Modal>
	);
};

export const GenericModalDoNotAskAgain = withDoNotAskAgain<GenericModalProps>(GenericModal);

export default GenericModal;
