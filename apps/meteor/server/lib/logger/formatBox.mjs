export const formatBox = (title, message, columns = Infinity) => {
	const available = columns - 6;
	const width = available >= Math.max(1, title.length) ? available : Infinity;
	const lines = [];
	for (let line of message.split('\n')) {
		while (line.length > width) {
			lines.push(line.slice(0, width));
			line = line.slice(width);
		}
		lines.push(line);
	}

	const len = Math.max(title.length, ...lines.map((line) => line.length));
	const border = `+--${'-'.repeat(len)}--+`;
	const row = (line) => `|  ${line.padEnd(len)}  |`;
	const heading = title.padStart(Math.ceil((len + title.length) / 2));
	return [border, ...(title ? [row(heading), border] : []), row(''), ...lines.map(row), row(''), border];
};
