# Compliance: security labels over federation

The standards the security labels project implements over XMPP, derived from the frontmatter of
[spec.md](spec.md). The package's own [compliance matrix](../compliance.md) belongs to the native
XMPP project and is not edited by this project; its XEP-0258 row still reads `not-planned`.

| Standard | Title | Status | Owner | Notes |
| --- | --- | --- | --- | --- |
| [XEP-0258](https://xmpp.org/extensions/xep-0258.html) | Security Labels in XMPP | draft | [spec](spec.md) | message labels, disco feature and room catalog; provisional until the ADatP-4778.2 text is checked |
| ADatP-4774 (STANAG 4774) | Confidentiality Metadata Label Syntax | draft | [spec](spec.md) | XML syntax only; no BER/ESS, no JSON (ADatP-4774.7) |
| ADatP-4778.2 | Metadata Binding, chapter 4 (XMPP) | draft | [spec](spec.md) | unsigned binding first; nothing is declared conformant until checked against the text (G3) |
