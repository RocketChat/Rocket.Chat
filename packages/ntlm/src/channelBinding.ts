import { createHash, X509Certificate } from 'crypto';

/**
 * Channel binding for Extended Protection, the `tls-server-end-point` variant of RFC 5929.
 *
 * No NTLM library implements this, and the reason is structural rather than an oversight: the value comes
 * from the TLS certificate of the connection, which lives in the socket, while the field it goes into
 * lives inside the NTLM message. Libraries keep those layers apart, so the feature falls in the gap.
 */

/** MS-NLMP AV_PAIR identifier for `MsvAvChannelBindings`. */
const AV_ID_CHANNEL_BINDINGS = 0x000a;
/** MS-NLMP AV_PAIR identifier for `MsvAvEOL`, which terminates the list. */
const AV_ID_EOL = 0x0000;

const CHANNEL_BINDING_PREFIX = 'tls-server-end-point:';

/** RFC 5929 4.1: the certificate's own signature hash, except MD5 and SHA-1 which upgrade to SHA-256. */
const SIGNATURE_OID_TO_HASH: Record<string, string> = {
	'1.2.840.113549.1.1.4': 'sha256', // md5WithRSA, upgraded per RFC 5929
	'1.2.840.113549.1.1.5': 'sha256', // sha1WithRSA, upgraded per RFC 5929
	'1.2.840.113549.1.1.11': 'sha256',
	'1.2.840.113549.1.1.12': 'sha384',
	'1.2.840.113549.1.1.13': 'sha512',
	'1.2.840.113549.1.1.10': 'sha256', // RSASSA-PSS, parameters not inspected
	'1.2.840.10045.4.3.2': 'sha256', // ecdsa-with-SHA256
	'1.2.840.10045.4.3.3': 'sha384',
	'1.2.840.10045.4.3.4': 'sha512',
};

const DEFAULT_HASH = 'sha256';

const certificateHashAlgorithm = (der: Buffer): string => {
	try {
		return SIGNATURE_OID_TO_HASH[new X509Certificate(der).signatureAlgorithmOid] ?? DEFAULT_HASH;
	} catch {
		return DEFAULT_HASH;
	}
};

export const computeChannelBindingHash = (certificateDer: Buffer): Buffer => {
	const algorithm = certificateHashAlgorithm(certificateDer);
	const certificateHash = createHash(algorithm).update(certificateDer).digest();

	const applicationData = Buffer.concat([Buffer.from(CHANNEL_BINDING_PREFIX, 'ascii'), certificateHash]);

	const struct = Buffer.alloc(20 + applicationData.length);
	struct.writeUInt32LE(applicationData.length, 16);
	applicationData.copy(struct, 20);

	return createHash('md5').update(struct).digest();
};

export const withChannelBindings = (targetInfo: Buffer, channelBindingHash: Buffer): Buffer => {
	const pair = Buffer.alloc(4 + channelBindingHash.length);
	pair.writeUInt16LE(AV_ID_CHANNEL_BINDINGS, 0);
	pair.writeUInt16LE(channelBindingHash.length, 2);
	channelBindingHash.copy(pair, 4);

	const eolOffset = findEolOffset(targetInfo);

	if (eolOffset === -1) {
		return Buffer.concat([targetInfo, pair, Buffer.alloc(4)]);
	}

	return Buffer.concat([targetInfo.subarray(0, eolOffset), pair, targetInfo.subarray(eolOffset)]);
};

const findEolOffset = (targetInfo: Buffer): number => {
	let offset = 0;

	while (offset + 4 <= targetInfo.length) {
		const id = targetInfo.readUInt16LE(offset);
		const length = targetInfo.readUInt16LE(offset + 2);

		if (id === AV_ID_EOL) {
			return offset;
		}

		offset += 4 + length;
	}

	return -1;
};
