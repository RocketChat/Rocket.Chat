import { createColors } from 'colorette';

import { formatBox } from './formatBox.mjs';

// force enable colors on dev env
const colors = createColors({
	useColor: process.env.NODE_ENV !== 'production',
});

type LogColors = 'white' | 'blue' | 'green' | 'magenta' | 'red';

function showBox(title: string, message: string, color?: LogColors): void {
	if (process.env.RC_DEV_LOG_BOX === '1' && process.connected && process.send) {
		process.send({ type: 'logBox', title, message, color });
		return;
	}
	formatBox(title, message).forEach((line) => console.log(color ? colors[color](line) : line));
}

export function showErrorBox(title: string, message: string): void {
	showBox(title, message, 'red');
}

export function showSuccessBox(title: string, message: string): void {
	showBox(title, message, 'green');
}

export function showWarningBox(title: string, message: string): void {
	showBox(title, message, 'magenta');
}
