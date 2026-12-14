import { Button, ButtonGroup, FieldError } from '@rocket.chat/fuselage';
import { useToggle } from '@rocket.chat/fuselage-hooks';
import { useId, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';

import CodeEditorFrame from './layout/CodeEditorFrame';
import CodeEditorSurface from './layout/CodeEditorSurface';

export type CodeMirrorBoxProps = { label: ReactNode; children: ReactNode; error?: string };

const CodeMirrorBox = ({ label, children, error }: CodeMirrorBoxProps) => {
	const { t } = useTranslation();
	const [fullScreen, toggleFullScreen] = useToggle(false);
	const errorId = useId();

	const frame = (
		<CodeEditorFrame
			fullScreen={fullScreen}
			label={label}
			actions={
				<ButtonGroup>
					<Button variant='primary' onClick={(): void => toggleFullScreen()}>
						{fullScreen ? t('Exit_Full_Screen') : t('Full_Screen')}
					</Button>
				</ButtonGroup>
			}
		>
			<CodeEditorSurface
				invalid={!!error}
				aria-label={typeof label === 'string' ? label : undefined}
				aria-describedby={error ? errorId : undefined}
			>
				{children}
			</CodeEditorSurface>
			{error && (
				<FieldError id={errorId} role='alert'>
					{error}
				</FieldError>
			)}
		</CodeEditorFrame>
	);

	return fullScreen ? createPortal(frame, document.getElementById('main-content') as HTMLElement) : frame;
};

export default CodeMirrorBox;
