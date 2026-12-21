import { SignedXml } from 'xml-crypto';

import { privateKey } from './data';
import type {
	SAMLDocumentType,
	SAMLPOSTEnvelope,
	SAMLRedirectEnvelope,
} from '../../../../app/meteor-accounts-saml/server/definition/SAMLEnvelope';

export function makeLogoutEnvelope<T extends SAMLDocumentType>(
	type: T,
	xml: string,
	signedContent?: string,
	signature?: string,
): SAMLRedirectEnvelope<T> {
	return {
		binding: 'HTTP-Redirect',
		encodedDocument: xml,
		decodedDocument: xml,
		type,
		relayState: 'relayState',
		...(signedContent && { signedContent }),
		...(signature && {
			signature,
			sigAlg: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
		}),
	};
}

export function makeLogoutRequestEnvelope(xml: string, signedContent?: string, signature?: string) {
	return makeLogoutEnvelope('SAMLRequest', xml, signedContent, signature);
}

export function makeLogoutResponseEnvelope(xml: string, signedContent?: string, signature?: string) {
	return makeLogoutEnvelope('SAMLResponse', xml, signedContent, signature);
}

export function makeLoginEnvelope<T extends SAMLDocumentType>(type: T, xml: string): SAMLPOSTEnvelope<T> {
	return {
		binding: 'HTTP-POST',
		encodedDocument: xml,
		decodedDocument: xml,
		type,
		relayState: 'relayState',
	};
}

export function makeLoginResponseEnvelope(xml: string) {
	return makeLoginEnvelope('SAMLResponse', xml);
}

const DSIG_EXC_C14N = 'http://www.w3.org/2001/10/xml-exc-c14n#';
const DSIG_ENVELOPED = 'http://www.w3.org/2000/09/xmldsig#enveloped-signature';

function signElement(xml: string, elementXPath: string, issuerXPath: string): string {
	const signer = new SignedXml({
		privateKey,
		signatureAlgorithm: 'http://www.w3.org/2001/04/xmldsig-more#rsa-sha256',
		canonicalizationAlgorithm: DSIG_EXC_C14N,
	});
	signer.addReference({
		xpath: elementXPath,
		transforms: [DSIG_ENVELOPED, DSIG_EXC_C14N],
		digestAlgorithm: 'http://www.w3.org/2001/04/xmlenc#sha256',
	});
	signer.computeSignature(xml, { prefix: 'ds', location: { reference: issuerXPath, action: 'after' } });

	return signer.getSignedXml();
}

/** A login response for `email` whose Assertion and Response are both signed with the test key pair. */
export function makeSignedLoginResponse(email: string): string {
	const now = Date.now();
	const instant = new Date(now).toISOString();
	const notBefore = new Date(now - 3 * 60_000).toISOString();
	const notOnOrAfter = new Date(now + 3 * 60_000).toISOString();

	const unsigned =
		`<samlp:Response xmlns:samlp="urn:oasis:names:tc:SAML:2.0:protocol" xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" ID="_response" Version="2.0" IssueInstant="${instant}" Destination="http://localhost:3000/_saml/validate/test-sp">` +
		'<saml:Issuer>http://idp.example.test</saml:Issuer>' +
		'<samlp:Status><samlp:StatusCode Value="urn:oasis:names:tc:SAML:2.0:status:Success"/></samlp:Status>' +
		`<saml:Assertion ID="_assertion" Version="2.0" IssueInstant="${instant}">` +
		'<saml:Issuer>http://idp.example.test</saml:Issuer>' +
		`<saml:Subject><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${email}</saml:NameID></saml:Subject>` +
		`<saml:Conditions NotBefore="${notBefore}" NotOnOrAfter="${notOnOrAfter}"/>` +
		`<saml:AuthnStatement AuthnInstant="${instant}" SessionIndex="_session"><saml:AuthnContext><saml:AuthnContextClassRef>urn:oasis:names:tc:SAML:2.0:ac:classes:Password</saml:AuthnContextClassRef></saml:AuthnContext></saml:AuthnStatement>` +
		`<saml:AttributeStatement><saml:Attribute Name="email"><saml:AttributeValue>${email}</saml:AttributeValue></saml:Attribute></saml:AttributeStatement>` +
		'</saml:Assertion></samlp:Response>';

	const assertionSigned = signElement(
		unsigned,
		"//*[local-name(.)='Assertion']",
		"//*[local-name(.)='Assertion']/*[local-name(.)='Issuer']",
	);

	return signElement(assertionSigned, "/*[local-name(.)='Response']", "/*/*[local-name(.)='Issuer']");
}

/** The identity block an attacker wants the parser to read: a different user, and a validity window that never ends. */
function forgedIdentityBlock(email: string): string {
	return (
		`<saml:Subject xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"><saml:NameID Format="urn:oasis:names:tc:SAML:1.1:nameid-format:emailAddress">${email}</saml:NameID></saml:Subject>` +
		'<saml:Conditions xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion" NotBefore="2020-01-01T00:00:00Z" NotOnOrAfter="2099-01-01T00:00:00Z"/>' +
		`<saml:AttributeStatement xmlns:saml="urn:oasis:names:tc:SAML:2.0:assertion"><saml:Attribute Name="email"><saml:AttributeValue>${email}</saml:AttributeValue></saml:Attribute></saml:AttributeStatement>`
	);
}

function endOfAssertionSignature(signedResponse: string): number {
	return signedResponse.indexOf('</ds:Signature>', signedResponse.indexOf('<saml:Assertion '));
}

/** Hides the forged block in a Signature nested in the Assertion's Signature, repeating the Response's SignatureValue. */
export function forgeNestedSignature(signedResponse: string, email: string): string {
	const responseSignatureValue = /<ds:SignatureValue>([^<]*)</.exec(signedResponse)?.[1];
	const nested = `<ds:Signature xmlns:ds="http://www.w3.org/2000/09/xmldsig#"><ds:SignatureValue>${responseSignatureValue}</ds:SignatureValue>${forgedIdentityBlock(email)}</ds:Signature>`;
	const at = endOfAssertionSignature(signedResponse);

	return signedResponse.slice(0, at) + nested + signedResponse.slice(at);
}

/** Hides the forged block in a ds:Object appended to the Assertion's Signature. */
export function forgeSignatureObject(signedResponse: string, email: string): string {
	const object = `<ds:Object xmlns:ds="http://www.w3.org/2000/09/xmldsig#">${forgedIdentityBlock(email)}</ds:Object>`;
	const at = endOfAssertionSignature(signedResponse);

	return signedResponse.slice(0, at) + object + signedResponse.slice(at);
}
