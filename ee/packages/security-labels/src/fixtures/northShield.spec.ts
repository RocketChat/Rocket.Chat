import { NORTH_SHIELD_ID, northShieldMatrix, northShieldSpif } from './northShield';

describe('NORTH SHIELD fixtures', () => {
	it('names the policy the SPIF declares', () => {
		expect(northShieldMatrix.policy.id).toBe(NORTH_SHIELD_ID);
		expect(northShieldSpif).toContain(`id="${NORTH_SHIELD_ID}"`);
	});

	it('has six people, one without a clearance', () => {
		expect(northShieldMatrix.people).toHaveLength(6);
		expect(northShieldMatrix.people.filter(({ clearance }) => clearance === null)).toHaveLength(1);
	});

	it('has an expected answer for every person on every decision', () => {
		const ids = northShieldMatrix.people.map(({ id }) => id).sort();
		expect(northShieldMatrix.decisions).toHaveLength(14);
		for (const decision of northShieldMatrix.decisions) {
			expect(Object.keys(decision.expected).sort()).toEqual(ids);
		}
	});

	it('has five invalid labels and nine room cases', () => {
		expect(northShieldMatrix.invalid_labels).toHaveLength(5);
		expect(northShieldMatrix.ceiling.cases).toHaveLength(9);
	});
});
