import { describe, it } from 'node:test';

import type { ISecurityLabel, SecurityLabelDescription } from '@rocket.chat/core-typings';
import { expect } from 'chai';
import sinon from 'sinon';

import { createMessageClassifier } from './messageClassification';

const secret: ISecurityLabel = {
	policyId: '1.2.3',
	classification: 4,
	categories: [
		{ tagSetId: '1.2.3.9', tagType: 'permissive', lacv: '2' },
		{ tagSetId: '1.2.3.9', tagType: 'permissive', lacv: '1' },
	],
};

const described = (text: string) => ({ valid: true, marking: { text } }) as SecurityLabelDescription;

describe('Export - message classification (fmn-spiral-6 accounting R4)', () => {
	it('names a labelled message by its display marking, and an unlabelled one by nothing', async () => {
		const classify = createMessageClassifier(async () => described('SECRET REL TO A, B'));

		expect(await classify({ securityLabel: secret })).to.equal('SECRET REL TO A, B');
		expect(await classify({})).to.equal(undefined);
	});

	it('describes each distinct label once, whatever the order of its categories', async () => {
		const describeLabel = sinon.stub().resolves(described('SECRET'));
		const classify = createMessageClassifier(describeLabel);

		await classify({ securityLabel: secret });
		await classify({ securityLabel: { ...secret, categories: [...secret.categories].reverse() } });
		await classify({ securityLabel: { ...secret, classification: 2 } });

		expect(describeLabel.callCount).to.equal(2);
	});

	it('still marks a message whose label the policy cannot describe', async () => {
		const classify = createMessageClassifier(async () => {
			throw new Error('no policy');
		});

		expect(await classify({ securityLabel: secret })).to.equal('1.2.3 4');
	});
});
