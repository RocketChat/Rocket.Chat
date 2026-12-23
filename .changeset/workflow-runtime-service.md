---
'@rocket.chat/meteor': minor
'@rocket.chat/core-services': minor
'@rocket.chat/workflow-runtime': minor
---

Adds the `workflow-runtime` microservice, which runs AI agents and workflows that survive a restart and can wait for a caller to resume them. It reads agents, LLM providers and MCP servers from a config file, and other services call it through the service broker.
