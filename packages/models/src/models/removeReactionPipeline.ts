import type { Document } from 'mongodb';

export function buildRemoveReactionPipeline(
	fieldPath: 'reactions' | 'lastMessage.reactions',
	reaction: string,
	username: string,
): Document[] {
	const fieldRef = `$${fieldPath}`;

	return [
		{
			$set: {
				[fieldPath]: {
					$let: {
						vars: {
							updated: {
								$filter: {
									input: {
										$map: {
											input: { $objectToArray: { $ifNull: [fieldRef, {}] } },
											as: 'entry',
											in: {
												$cond: [
													{ $eq: ['$$entry.k', reaction] },
													{
														k: '$$entry.k',
														v: {
															$mergeObjects: [
																'$$entry.v',
																{
																	usernames: {
																		$filter: {
																			input: { $ifNull: ['$$entry.v.usernames', []] },
																			as: 'u',
																			cond: { $ne: ['$$u', username] },
																		},
																	},
																},
															],
														},
													},
													'$$entry',
												],
											},
										},
									},
									as: 'entry',
									cond: {
										$or: [{ $ne: ['$$entry.k', reaction] }, { $gt: [{ $size: { $ifNull: ['$$entry.v.usernames', []] } }, 0] }],
									},
								},
							},
						},
						in: {
							$cond: [{ $gt: [{ $size: '$$updated' }, 0] }, { $arrayToObject: '$$updated' }, '$$REMOVE'],
						},
					},
				},
			},
		},
	];
}
