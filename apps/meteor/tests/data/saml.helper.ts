import { createSign, generateKeyPairSync, randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { deflateRawSync } from 'node:zlib';

import { SignedXml } from 'xml-crypto';

const idpKeyPairDir = path.join(__dirname, '../e2e/containers/saml/config/simplesamlphp');

const idpPrivateKey = readFileSync(path.join(idpKeyPairDir, 'server_pem'), 'utf8');

export const idpCertificate = readFileSync(path.join(idpKeyPairDir, 'server_crt'), 'utf8')
	.replace(/-----(BEGIN|END) CERTIFICATE-----/g, '')
	.replace(/\s/g, '');

export const samlIdpIssuer = 'https://idp.example.com';

export const createUntrustedSigningKey = () =>
	generateKeyPairSync('rsa', { modulusLength: 3072 }).privateKey.export({ type: 'pkcs8', format: 'pem' }).toString();

type SAMLResponseOptions = {
	nameID: string;
	attributes: Record<string, string>;
	notOnOrAfter?: Date;
	sessionIndex?: string;
	signingKey?: string;
	signed?: boolean;
};

const escapeXml = (value: string) => value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const sign = (xml: string, id: string, privateKey: string) => {
	const signature = new SignedXml({
		privateKey,
		canonicalizationAlgorithm: 'http://www.w3.org/2001/10/xml-exc-c14n#',
		signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
	});
	signature.addReference({
		xpath: `//*[@ID='${id}']`,
		digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
		transforms: ['http://www.w3.org/2000/09/xmldsig#enveloped-signature', 'http://www.w3.org/2001/10/xml-exc-c14n#'],
	});
	signature.computeSignature(xml, { location: { reference: `//*[@ID='${id}']/*[local-name(.)='Issuer']`, action: 'after' } });
	return signature.getSignedXml();
};

/**
 * A SAML response as an IdP posts it to `/_saml/validate`, with the response and its assertion both signed.
 */
export const createSAMLResponse = ({
	nameID,
	attributes,
	notOnOrAfter = new Date(Date.now() + 5 * 60_000),
	sessionIndex = `_${randomUUID()}`,
	signingKey = idpPrivateKey,
	signed = true,
}: SAMLResponseOptions): string => {
	const responseId = `_${randomUUID()}`;
	const assertionId = `_${randomUUID()}`;
	const now = new Date(Date.now() - 60_000).toISOString();
	const expiry = notOnOrAfter.toISOString();
	const attributeStatement = Object.entries(attributes)
		.map(
			([name, value]) =>
				`<saml:Attribute Name="${escapeXml(name)}"><saml:AttributeValue>${escapeXml(value)}</saml:AttributeValue></saml:Attribute>`,
		)
		.join('');

	const xml = [
		`<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="${responseId}" Version="2.0" IssueInstant="${now}">`,
		`<saml:Issuer>${samlIdpIssuer}</saml:Issuer>`,
		'<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>',
		`<saml:Assertion ID="${assertionId}" Version="2.0" IssueInstant="${now}">`,
		`<saml:Issuer>${samlIdpIssuer}</saml:Issuer>`,
		'<saml:Subject>',
		`<saml:NameID Format="urn:oasis:names:tc:SAML:2.0:nameid-format:transient">${escapeXml(nameID)}</saml:NameID>`,
		`<saml:SubjectConfirmation Method="urn:oasis:names:tc:SAML:2.0:cm:bearer"><saml:SubjectConfirmationData NotOnOrAfter="${expiry}"/></saml:SubjectConfirmation>`,
		'</saml:Subject>',
		`<saml:Conditions NotBefore="${now}" NotOnOrAfter="${expiry}"/>`,
		`<saml:AuthnStatement AuthnInstant="${now}" SessionIndex="${escapeXml(sessionIndex)}"/>`,
		`<saml:AttributeStatement>${attributeStatement}</saml:AttributeStatement>`,
		'</saml:Assertion>',
		'</samlp:Response>',
	].join('');

	if (!signed) {
		return xml;
	}

	return sign(sign(xml, assertionId, signingKey), responseId, signingKey);
};

export const encodeSAMLResponse = (xml: string) => Buffer.from(xml).toString('base64');

type LogoutRequestOptions = {
	nameID: string;
	sessionIndex: string;
	relayState?: string;
	signingKey?: string;
	signed?: boolean;
};

/**
 * The query string of a LogoutRequest an IdP sends to `/_saml/logout` over the redirect binding, signed as that binding signs it.
 */
export const createLogoutRequestQuery = ({
	nameID,
	sessionIndex,
	relayState = 'idp-relay-state',
	signingKey = idpPrivateKey,
	signed = true,
}: LogoutRequestOptions): string => {
	const xml = [
		`<samlp:LogoutRequest xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_${randomUUID()}" Version="2.0" IssueInstant="${new Date().toISOString()}">`,
		`<saml:Issuer>${samlIdpIssuer}</saml:Issuer>`,
		`<saml:NameID>${escapeXml(nameID)}</saml:NameID>`,
		`<samlp:SessionIndex>${escapeXml(sessionIndex)}</samlp:SessionIndex>`,
		'</samlp:LogoutRequest>',
	].join('');

	const params = [
		`SAMLRequest=${encodeURIComponent(deflateRawSync(xml).toString('base64'))}`,
		`RelayState=${encodeURIComponent(relayState)}`,
	];
	if (!signed) {
		return params.join('&');
	}

	params.push(`SigAlg=${encodeURIComponent('http://www.w3.org/2001/04/xmldsig-more#rsa-sha256')}`);
	const signature = createSign('RSA-SHA256').update(params.join('&')).sign(signingKey, 'base64');
	return [...params, `Signature=${encodeURIComponent(signature)}`].join('&');
};
