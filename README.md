<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="./.github/assets/readme/hero-dark.svg">
    <source media="(prefers-color-scheme: light)" srcset="./.github/assets/readme/hero-light.svg">
    <img src="./.github/assets/readme/hero-light.svg" alt="Multi-RAG connects document retrieval, agents and applications." width="100%">
  </picture>
</p>

<a id="multi-rag-frontend"></a>

<h1 align="center">Multi-RAG Web</h1>

<p align="center">
  <strong>Trace an AI answer to its source.</strong><br>
  MultiRAG’s browser workspace for knowledge teams and developers building chat apps and agent workflows.
</p>

<p align="center">
  <strong>English</strong> · <a href="./README_zh.md">简体中文</a>
</p>

<p align="center">
  <a href="#walkthrough">Check a citation</a> ·
  <a href="#quick-start">Run locally</a> ·
  <a href="#agents">Agents</a><br>
  <a href="#deployment">Deploy</a> ·
  <a href="#development">Develop</a> ·
  <a href="#documentation">Docs</a> ·
  <a href="#contributing">Contribute</a>
</p>

<a id="walkthrough"></a>

## Check a citation

**Which port should I use to reach the local MultiRAG API directly?** The setup guide mentions three ports. Can your assistant tell them apart?

Sign in to your team’s workspace or [run Web locally](#quick-start). You’ll need permission to create a knowledge base and a chat app. Check **Settings → Model providers** for an embedding model and a chat model.

### 1. Upload a note

Save these three lines as `web-ports.txt`.

```text
Open Web on port 5173.
The example API URL uses 8000.
Direct MultiRAG API uses 8123.
```

In **Knowledge** (`/knowledge`), choose **Upload files** on first use or **Create knowledge base** if you already have one. Name it `WebSetup`, select English and an embedding model, then choose **Create and add documents**.

Upload the file with **Parse after upload** on. In **Documents**, wait for **Completed** and a positive chunk count. Click the filename and check that the text still pairs `8123` with the direct API.

### 2. Inspect the match

Open **Retrieval test** in the same knowledge base (`/knowledge/:id/search`). Enter the question above and select **Start retrieval**. Open **Details → Raw** on a hit from `web-ports.txt`. A similarity score tells you how closely a passage matches the question. Read the passage to see which port it recommends.

### 3. Check the citation in Studio

1. Open **Studio** (`/studio`). Choose **Create a chat app** on first use or **New project → Conversational app**. Enter a name and description.
2. Select a chat model. Under **Knowledge → Add knowledge base**, select `WebSetup`. In **Knowledge enhancements**, keep **Show sources** on.
3. Save the app and start a new **Test chat**. Ask the same question and request a citation. Open the citation beside the answer and check both the filename and the passage.

**What counts as a match?** The answer should say `8123` and cite the line about the direct API in `web-ports.txt`. **Not cited** means the server returned passages but the answer didn’t cite them.

Now go to **Home** (`/home`), type `@` and choose your saved app under **Apps**. Ask **“Which port does our staging server use?”** The note doesn’t say. If the assistant gives a number, check whether its source supports that claim.

<details>
<summary><strong>What to check if the answer is wrong</strong></summary>

- **No chunks.** Check the parsing status and logs. If parsing never started, select **Start parsing**. The backend needs a running worker and a working embedding model.
- **Chunks but no hits.** Check that retrieval is enabled for the document. Clear document and metadata filters, then retry before lowering the similarity threshold.
- **Hits but no citation.** In **Test chat → Run details**, check the knowledge base count and returned references. Check the app’s own retrieval settings and **Show sources**, save, then start a new test.

</details>

<details>
<summary><strong>See the Studio editor and test chat in light or dark mode</strong></summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="./docs/acceptance/studio-editor-refinement-20261007/06-preview-zh-dark.jpg">
  <source media="(prefers-color-scheme: light)" srcset="./docs/acceptance/studio-editor-refinement-20261007/03-preview-light.jpg">
  <img src="./docs/acceptance/studio-editor-refinement-20261007/03-preview-light.jpg" alt="Studio with app instructions on the left and a sample data analysis chat on the right" width="100%">
</picture>

The [Studio review from October 7, 2026](./docs/acceptance/studio-editor-refinement-20261007.md) used a separate data analysis example. The layout has since evolved.

</details>

<a id="quick-start"></a>

## Run Web locally

This repository starts the React client. The MultiRAG backend handles storage, parsing, indexing and model calls. Get an account and API address from your administrator or follow the [backend setup guide](https://github.com/yuehong136/MultiRAG/blob/main/README_EN.md#self-hosting) if you have repository access.

### 1. Prepare the environment

Use **Node.js 24.x** and [**npm 11.9.0**](./package.json). [CI](./.github/workflows/ci.yml) selects Node 24 via [`.nvmrc`](./.nvmrc). Choose **24.15 or later** on that line to satisfy the [locked version of `jsdom`](./package-lock.json).

Clone the repository with `git clone https://github.com/yuehong136/web`, then run the following commands.

```bash
cd web
npm ci
cp .env.example .env.local
```

`npm ci` applies the [dependency patches](./patches/) during `postinstall`. If you disabled install scripts, run `npx patch-package` before starting Web.

### 2. Connect your backend

In `.env.local`, use the API origin without a trailing slash, `/v1` or `/api/v1`. For a direct connection to the default local service, replace the existing API setting with this line.

`VITE_API_BASE_URL=http://127.0.0.1:8123`

[`.env.example`](./.env.example) and the [Web fallback](./src/constants/index.ts) use `http://localhost:8000`. Keep that value only if your API or proxy listens there. For a direct local connection, open [the ping endpoint](http://127.0.0.1:8123/api/v1/system/ping) and look for `pong`. This checks API reachability only.

**Treat every `VITE_*` value as public.** Keep provider secrets on the backend. Web sign-in needs no RAG API key in the build.

### 3. Open the workspace

```bash
npm run dev
```

Open [localhost:5173](http://localhost:5173) or the URL printed by Vite. The sign-in page uses the name **Cairvo**. Sign in and [try the citation check](#walkthrough). Restart Vite after editing `.env.local`.

For LAN testing, `npm run dev:host` binds to all interfaces. Use a backend address reachable from the other device’s browser.

<a id="capabilities"></a>
<a id="agents"></a>

## Build a support agent

In **Agents** (`/agents`), create an Agent. Use the canvas (`/agent/:id`) to connect these four nodes in order.

**Begin → Retrieval → Agent → Message**

1. In **Retrieval**, select `WebSetup` and keep `{sys.query}` as the question.
2. In **Agent**, choose a model. Use the variable picker to include the question and the Retrieval node’s `formalized_content` in the prompt. Ask the model to flag missing evidence.
3. In **Message**, insert the Agent node’s `content` output. Run the draft with the port question. Inspect the recorded steps to see which passage reached the model and what it returned.

Use **Versions and publishing** to compare nodes and connections or create a private copy of a supported historical version. The [editor runs the draft](./src/pages/agent/runtime-contract.md). To check a release, choose **Published run** and start a new session. Existing sessions keep their original snapshot.

[Sharing and embedding](./src/pages/agent/share/README.md) have separate access settings. Saving widget options writes the draft. Publishing creates a release. Generating a share link also requires a configured system token. Treat generated links and embed code as sensitive.

### More workspace tools

- Create a **Pipeline** in **Agents** to parse documents and write them to a knowledge base. Use **Search** (`/search`) to build a search app.
- Discover and test MCP tools in **Connectors** (`/settings/mcp`). Browse packages and files in the [Skill library](./docs/skills-ui.md) (`/skills`).
- Inspect sources in **Memory** (`/memory`) and [preview corrections](./docs/memory-revisions.md) where the backend supports them.
- Create an image in `/images` and use it as the first frame of a clip in `/videos`. Availability and charges depend on the configured provider.

<a id="deployment"></a>

## Build and deploy

Set the public endpoints for the target environment **before building**. A deployed client that points to `localhost` will contact each visitor’s own machine. Rebuild when the endpoints change.

```bash
npm run build
npm run preview
```

`build` runs `tsc -b` and `vite build`. Use `preview` to inspect the build locally. For hosting, serve `dist/` at the site root, excluding `*.map` and any `stats.html`.

- Route `/api/` and `/v1/` requests to MultiRAG before the SPA fallback. Preserve streaming responses and allow the browser to reach the configured API origin.
- Serve the [share and widget documents](./scripts/vite/embedded-documents.mjs) at `/agent/share` and `/chats/widget`. Fall back to `index.html` for application routes. Check a direct reload of `/knowledge` and a streamed answer after deployment.

<details>
<summary><strong>Admin, WebSocket and Skills settings</strong></summary>

- The [Vite dev proxy](./vite.config.ts) forwards `/admin-api` to the API host on port `8130`. The [production admin client](./src/api/admin.ts) reads `VITE_ADMIN_API_BASE_URL` or derives port `8130` if unset.
- The example `VITE_WS_BASE_URL` is `ws://localhost:8000`. Chat streams use server-sent events (SSE) over HTTP.
- `VITE_SKILLS_API_PROTOCOL` selects `multirag-assets-v1` by default or `ragflow-skills-v1`. Match the [backend contract](./src/api/skill-protocol.ts) explicitly. There is no automatic fallback.

</details>

## Development

### Stack

React 19, TypeScript 7 and Vite 8 power the Web client. TanStack Query manages server data, Zustand holds UI state, and streaming chunks stay outside the Query cache. Browser targets in [`package.json`](./package.json) are Chrome and Edge 111+, Firefox 128+ and Safari 16.4+.

### Everyday commands

- `npm run lint` checks the application source.
- `npm run test:unit` runs source and tooling unit tests.
- `npm run test:ci` validates the test inventory and runs source, tooling and desktop tests.
- `npm run build:themes` regenerates theme CSS and tokens.
- `npm run build:analyze` builds the client and generates a bundle treemap.
- `npm run check:bundle-size` checks bundle budgets after a build.

The full Web type check runs in `npm run build`. With Chromium installed, run `npm run test:browser:production` against that build to check the workspace with simulated HTTP and SSE responses. See the [verification matrix](./docs/agent-guidance/verification.md#scope) for setup and focused checks.

### Repository map

- Follow a screen from the [router](./src/lib/router.tsx) to [pages](./src/pages/), [query hooks](./src/hooks/) and [domain API clients](./src/api/).
- Follow an answer through [streaming](./src/lib/streaming/), [message rendering](./src/components/chat/message-parts.tsx) and [cited versus retrieved passages](./src/components/chat/source-strip.tsx).
- Find shared controls in [components](./src/components/), translations in [locales](./src/locales/) and design tokens in [themes](./src/themes/).

## Desktop preview

The [Electron shell](./desktop/README.md) shares the Web renderer and adds a workbench, native menus and a sandboxed preload bridge. It is an **internal preview**. Native authentication, durable run recovery, automatic updates and verified Windows distribution remain outside this preview. See the [Client Platform roadmap](./docs/client-platform/README.md).

## Documentation

Most engineering guides are in Chinese.

- **Knowledge** · [Parsing and GraphRAG](./src/pages/knowledge/settings/README.md) · [Metadata](./src/pages/knowledge/metadata/README.md)
- **Apps and agents** · [Studio settings](./src/pages/studio/create-app/README.md) · [Agent execution](./src/pages/agent/runtime-contract.md) · [Sharing](./src/pages/agent/share/README.md)
- **Cairvo Studio** · [Creative workspace](./src/pages/creative/README.md) · [3D motion editing](./src/pages/creative/P10A.md) · [Windows handoff and next steps](./src/pages/creative/CONTINUE.md)
- **Engineering** · [Roadmap](./docs/engineering-modernization-roadmap.md) · [Frontend](./docs/agent-guidance/frontend.md) · [Runtime and security](./docs/agent-guidance/runtime.md) · [Themes](./src/themes/development-guide.md) · [Team handbook](./AI前端技术栈开发规范.md)

## Contributing

Open an [issue](https://github.com/yuehong136/web/issues) or [pull request](https://github.com/yuehong136/web/pulls). Read [`AGENTS.md`](./AGENTS.md), keep changes focused and use Conventional Commits. Update English and Chinese UI text together. Report the checks you ran and any unverified behavior. Include light and dark screenshots for UI changes.

## License

[Apache License 2.0](./LICENSE) · [CI on master](https://github.com/yuehong136/web/actions/workflows/ci.yml)
