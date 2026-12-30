import { styleText } from 'node:util';

import wrapAnsi from 'wrap-ansi';

import { formatBox } from '../server/lib/logger/formatBox.mjs';

const colors = { UI: 'cyan', Server: 'green', Packages: 'magenta', MongoDB: 'yellow' };
const labelWidth = 8;
const continuation = `${' '.repeat(labelWidth)} │ `;

const logWidth = (stream) => Math.max(0, (stream.columns ?? 0) - continuation.length);

export const formatLogLine = (source, line, stream) => {
	if (!line) return '\n';

	const label = styleText(colors[source], source.padStart(labelWidth), { stream });
	const width = logWidth(stream);
	if (width > 0) {
		line = line.replaceAll('\t', '    ');
		const content = line.trimStart();
		const indent = ' '.repeat(Math.min(line.length - content.length, width - 1));
		const wrapped = wrapAnsi(content, width - indent.length, { hard: true });
		line = indent + wrapped.replaceAll('\n', `\n${continuation}${indent}`);
	}
	return `${label} │ ${line}\n`;
};

export const createDevLogger = (stdout) => {
	const recent = [];
	let visibleRows = 0;
	const interactive = stdout.isTTY && process.env.TERM !== 'dumb';

	if (interactive) {
		stdout.on('resize', () => {
			const height = stdout.rows - 1;
			if (!visibleRows || height < 1) return;
			const rows = recent.flatMap((render) => render().split('\n').slice(0, -1)).slice(-height);
			// Only replace rows occupied by this run, keeping the terminal's scrollback intact.
			stdout.write(`\r\x1b[${Math.min(visibleRows, height)}A\x1b[0J${rows.join('\n')}\n`);
			visibleRows = rows.length;
		});
	}

	return (source, line, output = stdout) => {
		const render = () => {
			if (typeof line === 'string') return formatLogLine(source, line, output);
			return formatBox(line.title, line.message, logWidth(stdout))
				.map((row) => formatLogLine(source, styleText(line.color, row, { stream: output }), output))
				.join('');
		};
		const rendered = render();
		output.write(rendered);
		if (!interactive || !output.isTTY || stdout.rows < 2) return;

		// Never replay terminal commands or retain a large dump for a resize.
		if (
			rendered.length > 65536 ||
			rendered
				.split('\x1b')
				.slice(1)
				.some((escape) => !/^\[[\d;]*m/.test(escape))
		) {
			recent.length = 0;
			visibleRows = 0;
			return;
		}
		recent.push(render);
		if (recent.length > stdout.rows) recent.splice(0, recent.length - stdout.rows);
		visibleRows = Math.min(stdout.rows - 1, visibleRows + rendered.split('\n').length - 1);
	};
};
