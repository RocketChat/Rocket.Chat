import { decodeSecurityLabel, encodeSecurityLabel } from './codec/securityLabelElement';
import { LabelCodecError, SpifError } from './errors';
import { ATOMAL, REL_GBR, SECRET, exercisePolicy, exerciseSpif, label } from './fixtures/exercisePolicy';
import { parseSpif } from './policy/parseSpif';

/** A small seeded generator, so a failing input can be found again from the seed alone */
const generator = (seed: number) => {
	let state = seed >>> 0;
	return () => {
		state = (state + 0x6d2b79f5) >>> 0;
		let t = state;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

const JUNK = ['<', '>', '&', '&amp;', '&lol;', '&#x0;', '&#xD800;', ']]>', '<![CDATA[', '<!--', '-->', '"', "'", '\u0000', '￾', '<a>', '</a>', '<?x?>', 'xmlns:p="u"', ' p:a="1"'];

/** One mutation of `input`: a character changed, a range dropped or repeated, or a hostile token inserted */
const mutate = (input: string, random: () => number): string => {
	const at = Math.floor(random() * input.length);
	const length = 1 + Math.floor(random() * 64);
	switch (Math.floor(random() * 4)) {
		case 0:
			return input.slice(0, at) + String.fromCharCode(Math.floor(random() * 0x2000)) + input.slice(at + 1);
		case 1:
			return input.slice(0, at) + input.slice(at + length);
		case 2:
			return input.slice(0, at) + input.slice(at, at + length).repeat(2) + input.slice(at);
		default:
			return input.slice(0, at) + JUNK[Math.floor(random() * JUNK.length)] + input.slice(at);
	}
};

/** Runs `parse` on many mutations of `input`; any outcome but a result or the parser's own error is a finding */
const fuzz = (input: string, parse: (xml: string) => unknown, ownError: new (...args: never[]) => Error, seed: number, runs: number) => {
	const random = generator(seed);
	const findings: { run: number; error: unknown }[] = [];
	let slowest = 0;
	for (let run = 0; run < runs; run++) {
		let candidate = input;
		const mutations = 1 + Math.floor(random() * 4);
		for (let step = 0; step < mutations; step++) {
			candidate = mutate(candidate, random);
		}
		const started = performance.now();
		try {
			parse(candidate);
		} catch (error) {
			if (!(error instanceof ownError)) {
				findings.push({ run, error });
			}
		}
		slowest = Math.max(slowest, performance.now() - started);
	}
	return { findings, slowest };
};

const encoded = encodeSecurityLabel(exercisePolicy, label(SECRET, ATOMAL, REL_GBR));

// Threat model T5: hostile XML in a SPIF or a label (docs/security-labels/threat-model.md)
describe('parsers under hostile input', () => {
	it('reads a mutated SPIF as a policy or refuses it with a SpifError, never anything else, and quickly', () => {
		const { findings, slowest } = fuzz(exerciseSpif, (xml) => parseSpif(xml), SpifError, 4774, 300);
		expect(findings).toEqual([]);
		expect(slowest).toBeLessThan(2000);
	});

	it('reads a mutated label as a label of the policy or refuses it with a LabelCodecError, and quickly', () => {
		const { findings, slowest } = fuzz(encoded, (xml) => decodeSecurityLabel(exercisePolicy, xml), LabelCodecError, 4778, 2000);
		expect(findings).toEqual([]);
		expect(slowest).toBeLessThan(500);
	});

	it('refuses a DOCTYPE, so neither an external entity nor entity expansion is ever read', () => {
		const xxe = `<!DOCTYPE l [<!ENTITY x SYSTEM "file:///etc/passwd">]>${encoded.replace('>', '>&x;')}`;
		const laughs = `<!DOCTYPE l [<!ENTITY a "aaaaaaaaaa"><!ENTITY b "&a;&a;&a;&a;&a;&a;&a;&a;&a;&a;"><!ENTITY c "&b;&b;&b;&b;&b;&b;&b;&b;&b;&b;">]>${encoded}`;

		for (const xml of [xxe, laughs]) {
			expect(() => decodeSecurityLabel(exercisePolicy, xml)).toThrow(LabelCodecError);
			expect(() => parseSpif(xml.replace(encoded, exerciseSpif.replace(/^<\?xml[^>]*\?>/, '')))).toThrow(SpifError);
		}
	});

	it('refuses deep nesting and oversize input with its own error, without exhausting the stack', () => {
		const deep = `${'<a>'.repeat(20000)}${'</a>'.repeat(20000)}`;
		expect(() => decodeSecurityLabel(exercisePolicy, deep)).toThrow(LabelCodecError);
		expect(() => parseSpif(deep)).toThrow(SpifError);

		expect(() => decodeSecurityLabel(exercisePolicy, encoded + ' '.repeat(70 * 1024))).toThrow(
			expect.objectContaining({ code: 'oversize' }),
		);
	});
});
