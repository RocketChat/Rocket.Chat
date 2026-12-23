# Workflow runtime

The `workflow-runtime` microservice (`ee/apps/workflow-runtime/`) runs AI agents and [Mastra](https://mastra.ai) workflows. A run survives a restart of the service, and a paused run waits for a caller to resume it. Other services call it through the service broker. It has no REST API.

## What it needs

- MongoDB as a replica set: the database that the workspace uses.
- A workspace on the same transporter, with a license for microservices. The service waits for the `settings` and `license` services of the workspace. Until they answer, `/health` does not listen.
- A config file.

## Start the service

Both ways below start from the repository root, after `yarn install`.

### In a container

Warning: these steps publish ports 3000 and 27017. Stop any process that uses them.

1. Build the service and its workspace dependencies.

   ```bash
   yarn turbo run build --filter=@rocket.chat/workflow-runtime...
   ```

2. Create the build context of the image.

   ```bash
   yarn turbo prune @rocket.chat/workflow-runtime --use-gitignore=false --out-dir out/workflow-runtime
   find out/workflow-runtime \( -name node_modules -o -name .turbo \) -type d -prune -exec rm -rf {} +
   ```

3. Set the variables of the compose file. `ENTERPRISE_LICENSE` holds your license.

   ```bash
   export GITHUB_WORKSPACE=$PWD LOWERCASE_REPOSITORY=rocketchat DOCKER_TAG=develop
   export TRANSPORTER=nats://nats:4222 ENTERPRISE_LICENSE='<license>'
   ```

4. Build the image, then start the service next to a workspace.

   ```bash
   docker compose -f docker-compose-ci.yml build workflow-runtime-service
   docker compose -f docker-compose-ci.yml up -d rocketchat workflow-runtime-service
   ```

5. Check the health endpoint. The workspace needs about a minute to start.

   ```bash
   docker compose -f docker-compose-ci.yml exec workflow-runtime-service wget -qO- http://127.0.0.1:3000/health
   ```

The container reads [`development/workflow-runtime/config.json`](../../development/workflow-runtime/config.json), which defines no agent. To add agents, edit that file. Add each secret variable that it names to the `environment` of `workflow-runtime-service` in the compose file. Then run step 4 again, or restart the container if only the config file changed.

### From source

1. Build the workspaces.

   ```bash
   yarn build
   ```

2. Start a workspace in one terminal. It serves MongoDB on port 3101. `ROCKETCHAT_LICENSE` holds your license.

   ```bash
   ROCKETCHAT_LICENSE='<license>' yarn workspace @rocket.chat/meteor ms
   ```

3. Wait until the workspace runs. Then start the service in a second terminal.

   ```bash
   export WORKFLOW_RUNTIME_CONFIG_PATH=$PWD/development/workflow-runtime/config.json
   export MONGO_URL=mongodb://localhost:3101/meteor
   yarn workspace @rocket.chat/workflow-runtime ms
   ```

4. Check the health endpoint in a third terminal.

   ```bash
   curl http://localhost:3041/health
   ```

Both `ms` scripts use the `TCP` transporter. To use another one, set `TRANSPORTER` for both processes. Unset `PORT` in both terminals if your shell sets it.

Warning: the root `yarn ms` also starts this service. Set `WORKFLOW_RUNTIME_CONFIG_PATH` and `MONGO_URL` before you run it, or the service exits with an error.

## Environment variables

| Variable | Meaning | Default |
| --- | --- | --- |
| `WORKFLOW_RUNTIME_CONFIG_PATH` | Path of the config file. Required. | none |
| `MONGO_URL` | Cluster database. The service writes only `mastra_*` collections. | `mongodb://localhost:27017/rocketchat` |
| `TRANSPORTER` | Transporter of the service broker, as in the other microservices. | none |
| `PORT` | Port of `GET /health`. | `3041`, and `3000` in the image |
| Names from the config file | Secrets: API keys and MCP header values. | none |

`GET /health` answers 200 when the service reaches the broker and MongoDB, and 500 otherwise.

## Config file

The config file is JSON. The service reads it once, at startup.

```json
{
	"providers": {
		"openai": { "apiKeyEnv": "OPENAI_API_KEY" },
		"local": { "url": "http://llm.internal/v1" }
	},
	"mcpServers": {
		"docs": { "url": "https://docs.example.com/mcp", "headersEnv": { "Authorization": "DOCS_MCP_AUTH" } }
	},
	"agents": {
		"support": {
			"name": "Support",
			"instructions": "Answer in one paragraph.",
			"provider": "openai",
			"model": "gpt-4.1",
			"mcpServers": ["docs"]
		}
	}
}
```

- All three sections are optional. The key of an entry is its ID.
- A provider takes an optional `url` and an optional `apiKeyEnv`. A provider without `url` needs an ID that Mastra knows, such as `openai` or `anthropic`.
- An MCP server takes an `http` or `https` `url`. The config cannot name a command to run on the service host.
- `headersEnv` maps a header name to the variable that holds the whole header value, for example `Bearer <token>`.
- An agent takes `name`, `instructions`, `provider`, `model` and an optional list of `mcpServers`.

The service exits with a non-zero code when the file is missing or invalid, or when a named variable is not set. The log names the faulty entry.

Never put a secret in the file. The service removes the values of the named variables from its logs, and from the final text and the errors of agent runs.

## Broker actions

The service registers as `workflow-runtime`. Other services call it through the `WorkflowRuntime` proxy of `@rocket.chat/core-services`. The service does not check users, so the caller must do it.

| Action | Input | Answer |
| --- | --- | --- |
| `startRun` | `workflowId`, `input` | `{ runId }`, before the run completes |
| `resumeRun` | `workflowId`, `runId`, `payload` | `{ runId }` |
| `getRun` | `workflowId`, `runId` | `{ status, suspendPayload?, result?, error? }` |

One workflow ships with the service: `run-agent`. Its input is `{ agentId, message }`, and its result is `{ text }`.

```ts
const { runId } = await WorkflowRuntime.startRun({ workflowId: 'run-agent', input: { agentId: 'support', message: 'Hello' } });
const { status, result, error } = await WorkflowRuntime.getRun({ workflowId: 'run-agent', runId });
```

`startRun` rejects an unknown workflow and an invalid input. `resumeRun` rejects a run that is not `suspended`, a payload that does not match the paused step, and a run that is paused on more than one step. `getRun` rejects an unknown run.

An unknown agent, an unreachable MCP server or a provider error ends the run with status `failed`. The service logs a failed run of `run-agent` with its workflow ID, run ID and error message.

## Restart rules

- The service continues each interrupted run without a request. It can take about a minute.
- A completed step does not run again.
- A step that was in progress runs again from its start.
- A `run-agent` run is one step. A restart repeats the whole agent turn, with its model calls and tool calls.
- A paused run stays `suspended`, without a time limit, until a caller resumes it.
- A step uses the config that the service holds when the step executes. A paused run can therefore resume with new instructions, or fail because its agent is gone.
- A change of the config file needs a restart.

## Tools must be repeatable

Warning: give an agent only tools that are safe to run twice.

A restart repeats an interrupted agent turn, so a tool can run a second time with the same request. A tool that sends a message, creates a record or charges money then does it twice. The repeated turn also costs tokens again.

## Limits

- The service is tested with one replica only.
- Finished runs are never deleted. The run snapshots hold messages and answers in plain text.
- There is no action to cancel a run, and no approval step for tool calls.
