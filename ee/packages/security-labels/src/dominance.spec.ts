import { canAccess } from './accessControl';
import { combineLabels, dominates } from './dominance';
import {
	ATOMAL,
	CONFIDENTIAL,
	CRYPTO,
	EXERCISE,
	KFOR,
	ORCON,
	REL_FRA,
	REL_GBR,
	REL_USA,
	RESTRICTED,
	SECRET,
	TOP_SECRET,
	UNCLASSIFIED,
	clearance,
	exercisePolicy,
	label,
} from './fixtures/exercisePolicy';

const subsets = <T>(items: T[]): T[][] =>
	Array.from({ length: 2 ** items.length }, (_, mask) => items.filter((_item, bit) => mask & (1 << bit)));

const ladder = [UNCLASSIFIED, RESTRICTED, CONFIDENTIAL, SECRET, TOP_SECRET];

describe('dominates', () => {
	it('accepts a higher classification and refuses a lower one', () => {
		expect(dominates(exercisePolicy, label(SECRET), label(CONFIDENTIAL))).toBe(true);
		expect(dominates(exercisePolicy, label(CONFIDENTIAL), label(CONFIDENTIAL))).toBe(true);
		expect(dominates(exercisePolicy, label(CONFIDENTIAL), label(SECRET))).toBe(false);
	});

	it('requires every restrictive category of the lower label', () => {
		expect(dominates(exercisePolicy, label(SECRET, ATOMAL, CRYPTO), label(SECRET, ATOMAL))).toBe(true);
		expect(dominates(exercisePolicy, label(SECRET, ATOMAL), label(SECRET, ATOMAL, CRYPTO))).toBe(false);
	});

	it('only narrows releasability', () => {
		expect(dominates(exercisePolicy, label(SECRET, REL_GBR), label(SECRET, REL_GBR, REL_USA))).toBe(true);
		expect(dominates(exercisePolicy, label(SECRET, REL_GBR, REL_USA), label(SECRET, REL_GBR))).toBe(false);
		expect(dominates(exercisePolicy, label(SECRET), label(SECRET, REL_GBR))).toBe(false);
		expect(dominates(exercisePolicy, label(SECRET, REL_GBR), label(SECRET))).toBe(true);
	});

	it('ignores informative categories and refuses other policies', () => {
		expect(dominates(exercisePolicy, label(SECRET), label(SECRET, ORCON))).toBe(true);
		expect(dominates(exercisePolicy, { ...label(SECRET), policyId: '2.999.2' }, label(UNCLASSIFIED))).toBe(false);
	});

	it('never lets a reader see quoted content they could not read on its own', () => {
		const labels = subsets([ATOMAL, CRYPTO, REL_GBR, REL_USA, EXERCISE, KFOR]).flatMap((cats) =>
			[UNCLASSIFIED, CONFIDENTIAL, SECRET].map((classification) => label(classification, ...cats)),
		);
		// Clearances that cover every classification up to some level, as clearances are usually issued
		const clearances = subsets([ATOMAL, CRYPTO, REL_GBR, REL_USA, REL_FRA, EXERCISE, KFOR]).flatMap((cats) =>
			[1, 3, 4, 5].map((levels) => clearance(ladder.slice(0, levels), ...cats)),
		);

		let dominated = 0;
		const leaks: unknown[] = [];
		for (const higher of labels) {
			for (const lower of labels) {
				if (!dominates(exercisePolicy, higher, lower)) continue;
				dominated++;
				for (const someClearance of clearances) {
					if (canAccess(exercisePolicy, higher, someClearance) && !canAccess(exercisePolicy, lower, someClearance)) {
						leaks.push({ higher, lower, someClearance });
					}
				}
			}
		}
		expect(leaks).toEqual([]);
		expect(dominated).toBeGreaterThan(1000);
	});
});

describe('combineLabels', () => {
	const sorted = (combined: ReturnType<typeof combineLabels>) =>
		combined && {
			...combined,
			categories: [...combined.categories].sort((a, b) => `${a.tagSetId}${a.lacv}`.localeCompare(`${b.tagSetId}${b.lacv}`)),
		};

	it('takes the highest classification and every restrictive category', () => {
		expect(sorted(combineLabels(exercisePolicy, [label(CONFIDENTIAL, ATOMAL), label(SECRET, CRYPTO)]))).toEqual(
			label(SECRET, ATOMAL, CRYPTO),
		);
	});

	it('releases only to the parties every label releases to', () => {
		expect(combineLabels(exercisePolicy, [label(SECRET, REL_GBR, REL_USA), label(SECRET, REL_USA, REL_FRA)])).toEqual(
			label(SECRET, REL_USA),
		);
		expect(combineLabels(exercisePolicy, [label(SECRET, REL_GBR), label(SECRET)])).toEqual(label(SECRET, REL_GBR));
	});

	it('keeps informative categories', () => {
		expect(combineLabels(exercisePolicy, [label(SECRET), label(RESTRICTED, ORCON)])).toEqual(label(SECRET, ORCON));
	});

	it('finds no label for parties no label has in common, other policies, or nothing', () => {
		expect(combineLabels(exercisePolicy, [label(SECRET, REL_GBR), label(SECRET, REL_USA)])).toBeUndefined();
		expect(combineLabels(exercisePolicy, [label(SECRET), { ...label(SECRET), policyId: '2.999.2' }])).toBeUndefined();
		expect(combineLabels(exercisePolicy, [label(99)])).toBeUndefined();
		expect(combineLabels(exercisePolicy, [])).toBeUndefined();
	});

	it('never reveals more than its sources: the result dominates each of them, and is dominated by any label that does', () => {
		const labels = subsets([ATOMAL, REL_GBR, REL_USA, EXERCISE, ORCON]).flatMap((cats) =>
			[UNCLASSIFIED, SECRET].map((classification) => label(classification, ...cats)),
		);

		const failures: unknown[] = [];
		let combined = 0;
		for (const first of labels) {
			for (const second of labels) {
				const result = combineLabels(exercisePolicy, [first, second]);
				if (!result) continue;
				combined++;
				if (!dominates(exercisePolicy, result, first) || !dominates(exercisePolicy, result, second)) {
					failures.push({ first, second, result });
				}
				for (const upper of labels) {
					if (
						dominates(exercisePolicy, upper, first) &&
						dominates(exercisePolicy, upper, second) &&
						!dominates(exercisePolicy, upper, result)
					) {
						failures.push({ first, second, result, upper });
					}
				}
			}
		}
		expect(failures).toEqual([]);
		expect(combined).toBeGreaterThan(500);
	});
});
