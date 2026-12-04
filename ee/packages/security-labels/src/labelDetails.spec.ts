import { ATOMAL, POLICY_ID, REL_FRA, REL_GBR, SECRET, exercisePolicy, label } from './fixtures/exercisePolicy';
import { labelDetails } from './labelDetails';

describe('labelDetails', () => {
	it('names the policy, the classification and the categories of each tag in SPIF order', () => {
		expect(labelDetails(exercisePolicy, label(SECRET, REL_FRA, ATOMAL, REL_GBR))).toEqual({
			policyName: 'EXERCISE',
			policyVersion: '3',
			classification: { name: 'SECRET', color: exercisePolicy.classificationsByLacv.get(SECRET)?.color, marking: 'EXERCISE SECRET' },
			tags: [
				{ name: 'Additional Sensitivity', tagType: 'restrictive', categories: ['ATOMAL'] },
				{ name: 'Releasable To', tagType: 'permissive', categories: ['GBR', 'FRA'] },
			],
		});
	});

	it('leaves out what the policy does not define', () => {
		expect(labelDetails(exercisePolicy, { policyId: POLICY_ID, classification: 99, categories: [{ ...ATOMAL, lacv: '77' }] })).toEqual({
			policyName: 'EXERCISE',
			policyVersion: '3',
			tags: [],
		});
		expect(labelDetails(exercisePolicy, { ...label(SECRET, ATOMAL), policyId: 'other' })).toEqual({
			policyName: 'EXERCISE',
			policyVersion: '3',
			tags: [],
		});
	});
});
