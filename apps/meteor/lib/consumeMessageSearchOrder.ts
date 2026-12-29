export const messageRegexLiteral = /^\/.+\/[imxs]*$/;
const messageRegexToken = /^\/(?:\\.|[^\\/])+\/[imxs]*(?=\s|$)/;

/** Removes standalone sorting filters while preserving quoted phrases and regex literals. */
export function consumeMessageSearchOrder(text: string, onDirection?: (direction: 1 | -1) => void): string {
	if (messageRegexLiteral.test(text.trim())) {
		return text;
	}

	const protectedSpans: [number, number][] = [];
	for (let index = 0; index < text.length; index++) {
		if (text[index] === '\\') {
			index++;
			continue;
		}
		if (text[index] === '/' && (index === 0 || /\s/.test(text[index - 1]))) {
			const regexToken = text.slice(index).match(messageRegexToken)?.[0];
			if (regexToken) {
				protectedSpans.push([index, index + regexToken.length]);
				index += regexToken.length - 1;
				continue;
			}
		}

		if (text[index] !== '"') {
			continue;
		}
		let escaped = false;
		for (let end = index + 1; end < text.length; end++) {
			if (escaped) {
				escaped = false;
			} else if (text[end] === '\\') {
				escaped = true;
			} else if (text[end] === '"') {
				protectedSpans.push([index, end + 1]);
				index = end;
				break;
			}
		}
	}

	return text.replace(
		/(?<!\S)(?:order|sort):(ascending|ascend|asc|descending|descend|desc)(?!\S)/gi,
		(match: string, direction: string, offset: number) => {
			if (protectedSpans.some(([start, end]) => start <= offset && offset < end)) {
				return match;
			}

			onDirection?.(direction.toLowerCase().startsWith('asc') ? 1 : -1);
			return '';
		},
	);
}
