# sc3o / developer workspace

**0.7.0 · Primary and server registry · trusted single operator only**

sc3o is the proposed hosted workspace above the open-source IC3O framework. This is the first local baseline, not a publicly deployable SaaS. It does not replace IC3O or introduce a second workflow DSL. The native files are the source of truth; the visual editor compiles typed data dependencies back into native PEP source, and validation/execution call the actual IC3O runtime from an existing checkout.

## Quick deploy

For a no-login, disposable BoxLite meeting demo: `bash deploy/boxlite.sh sc3o-meeting --demo`. This automatically configures the HTTPS tunnel and prints a verified URL. The demo opens with a browser-only onboarding dialog. Visitors can run the fixed order PEP with bounded numeric inputs, replay the simulated transfer, edit graphs and export. Arbitrary anonymous execution is disabled.

`docker compose up -d --build` builds the pinned IC3O runtime, runs the tests (including native integration), and starts a persistent private workspace at http://127.0.0.1:8788. No separate IC3O checkout or .env is needed. See [deployment guide](deploy/README.md) for Docker, BoxLite, health checks, backup and shutdown. This is not an authenticated multi-user service.

## Run it

Requires Node.js 22.13+ (22.16 or newer recommended), and your existing IC3O checkout. Implemented against the documented runtime interface at commit `8e8d35c76ff1a6a32dff3fcb28d409ffa45b88e0`; the checkout is not included. No npm packages are required.

```bash
cd sc3o-preview
cp .env.example .env
# Edit IC3O_ROOT if your checkout lives elsewhere.
npm start
```

Open **http://127.0.0.1:8788** (the exact address, not localhost). Keep the server on loopback. Windows users can launch it in Ubuntu 24.04 WSL and open the browser on Windows. If loopback forwarding is disabled, resolve that before proceeding; do not expose the server to the internet.

Start with **Order allocation**. Click Validate, then Run pipeline. Expected Outtake: `{"allocation":5,"total":1250,"remaining":0}`. Change requested, available or a contract and run again. Create a pipeline from either template, edit and add native files, switch entry PEP, inspect traces, and export. No commit, DCO, PR, registry push or cloud deployment is needed for the local loop.

## Upgrade from 0.2.0 or 0.1.0

Stop the old server. Extract this archive beside the old directory. Copy only your old `.env` and `.sc3o` directory into the new `sc3o-v03` directory, if they exist. Do not overwrite the new application files with old files. Existing project records use the same schema. Keep the old directory as a backup.

## Graph editor

The canvas occupies the available workspace. Open the searchable capability picker with **+ Node**, select a node and use Properties or double-click it, and open Source, Input / output or Trace only when needed. Click a dock tab again to close it. Escape closes the graph tools and cancels a pending wire. Open Order allocation for a working fan-out example, or create an Empty pipeline. Click a palette item to add a capability. Drag nodes to arrange them. Drag an output port to an input port, click the two ports in succession, or select bindings from the inspector. The v0.2 wire renderer passed a numeric control-point offset rather than a path command; v0.3 uses the actual cubic path and tests all nine default order wires. Reuse a producer for multiple consumers; join independent paths at a capability with multiple inputs. Add an Outtake by wiring a producer into the Add result port. To edit input fields, select Intake; to remove a result, select Outtake. Click Apply to compile the draft to native source, or Save / Validate / Run to compile automatically. Undo reverses unapplied graph edits; Discard restores the last applied source. Unwired inputs, type mismatches, cycles and effects as data producers are rejected. Node arrangement is stored in local browser storage; it is not execution order. The Fit and Auto layout controls help navigate the canvas.

The graph view supports built-in arithmetic/hash primitives and single-output local capabilities and nested PEPs. Select a PEP from the dropdown to edit its internal graph. Other native constructs or unresolved Mode references can still be edited in source; the graph reports unsupported signatures instead of silently dropping steps. Graph apply canonicalizes formatting and does not preserve source comments. Renaming a binding updates wire references and Outtake but does not rewrite arbitrary contract/context expressions: edit and validate those explicitly. New input fields also need matching invocation JSON. Save, Validate, Run and Export compile pending graph changes first; invalid graphs fail rather than silently saving incomplete bindings. The native runtime still determines actual execution semantics; fan-out and joins are dependency relationships, not concurrent execution or conditional branches. No separate scheduler or switch-node DSL is introduced. The Azure adapter is still a special host-side intake and a root deferred effect, not a general external-node engine.

## Azure to BoxLite

The second template is explicitly simulated by default, using a fixed sample blob. To run a real transfer:

1. Obtain a read-only URL for a single test blob in Azure Blob Storage (public blob or short-lived read-only SAS). Use an object URL on `*.blob.core.windows.net`, not an account key. Do not put the SAS in a PEP, input JSON, or exported bundle.
2. Authenticate the BoxLite CLI in your shell and verify `boxlite list`. Choose a trusted existing Node-based box with writable `/home/node` (e.g. breezy-duck). The CLI must support `cp` and `exec BOX -- COMMAND`. The adapter uses the current CLI context unless `BOXLITE_CONTEXT` is configured.
3. Put the URL and box name in `.env` (`AZURE_BLOB_URL`, `BOXLITE_BOX`), restrict access to the file (`chmod 600 .env`), and restart the dashboard. The connection page indicates configuration, not actual connectivity.
4. Select **Azure to BoxLite**, keep `limit` at or below 1 MiB, open the Input / output dock, tick the live option, and run. This fetches a bounded blob, computes its digest and size, and passes those into the native PEP. The runtime checks the contract, then invokes the trusted delivery binding. The adapter copies bytes to a unique path in the box, checks SHA-256 and length using Node.js, and attempts cleanup. The receipt is separate from native Outtake. No arbitrary command field or Azure credential is passed to the box.

The Azure acquisition is a host-side read before native contract evaluation. The BoxLite write is a synchronous native root-level effect after the root Guarantees. Nested effects and sidechains are rejected for this template. It is not general async external capability composition. The transfer is not a durable file-delivery service: the temporary remote copy is removed; interrupted transfers or failed cleanup can leave a file behind. The host error is reported without dumping provider output or credential values. Use non-sensitive sample data.

## Export and tests

The dashboard exports a portable JSON bundle of native files. To unpack into a new directory:

```bash
npm run export -- order-allocation.json ./native-project
node /path/to/ic3o/cli.mjs inspect ./native-project/pep/order.pep
```

For transfer definitions, the host delivery binding is required; plain CLI execution intentionally fails closed. Input JSON and the entry filename are also stored in the exported bundle. Workspace data and the last 20 execution records live in `.sc3o/workspace.json`. Keep secrets and sensitive inputs out of it. Do not share the state file publicly.

```bash
npm test
# Also exercise the real native runtime, using your local checkout:
IC3O_ROOT=/mnt/c/Users/jjtur/dev/ic3o-developer-preview npm test
```

The default tests use a runtime boundary double and mocked external adapters, plus native graph compiler unit tests. Browser automation was blocked by environment policy; verify visual interactions locally. The opt-in integration test uses the actual runtime and verifies both sample PEPs and a rejected contract. Actual cloud transfer requires your credentials and box.

## Public preview gates

Before deploying to `sc3o.affectdynamics.ad`, implement authentication and workspace authorization, isolate every tenant's native compiler/runtime and files in a separate worker, restrict reference resolution to authorized roots, use a secret vault with per-connection credentials, enforce egress allowlists and resource/time/usage limits, add asynchronous execution jobs and cancellation, rate limits, redacted traces, deletion/retention policy, and audit logging. Do not reverse-proxy this local server publicly. The native runtime trusts local definitions, and synchronous CLI delivery can block the local server for the duration of a transfer.

Proposed next milestone: explicit conditional routing, tenant-private workspaces, capability adapter interfaces with typed return values and async semantics, user-created connection records and BoxLite environment provisioning. The initial adapters are deliberately narrow. No production credentials, domain deployment, or repository changes are included.

## v0.3 verification

The renderer regression test uses a minimal DOM implementation to inspect the actual SVG path attributes, not a screenshot. It also tests the default hidden tool panels, graph edit undo, filtering the palette and applying a graph. Full browser pointer interaction and live cloud execution require local verification.

## v0.4 workspace

The permanent project sidebar is gone. Use Projects in the header to switch pipelines; name, entry, node picker and execution controls share one toolbar. Select a node without opening its inspector, or double-click it / use Properties. Drag an overflowing canvas to pan; Ctrl/Command + wheel zooms around the pointer. Double-click a wire to disconnect it, or focus it and press Delete. Undo restores the dependency. The layout storage key is versioned to reset old saved positions. Native definitions and execution backend remain unchanged. Keep the server on loopback.

## v0.5 editor ergonomics

The neutral graphite palette and v0.4 canvas-first layout stay. Use the ? button for shortcuts. Shift/Ctrl-click for multi-select, Shift-drag background for additive marquee, drag selected nodes together, double-click/right-click background or press N for search. Drop an output wire on the empty canvas to filter for compatible capabilities and connect the first matching input. Ctrl/Cmd+C/V copies capabilities and internal wires, Shift+V retains compatible external bindings, Ctrl/Cmd+D duplicates with bindings. Clipboard is internal to this browser editor and preserves no secrets or external effect receipts. Delete removes only capabilities, not Intake/Outtake. Undo/redo covers graph changes and node moves, including after Apply/Save within the same editor scope. Switching native files or projects resets history. F toggles focus mode and Esc exits. Period fits selected nodes. Ctrl/Cmd+S saves, Ctrl/Cmd+Enter runs. Copied effects remain effects and are never automatically executed. Missing input bindings must be wired before validation. No execution semantics change.

### Remaining editor and runtime ergonomics

- Editor-only: pin/lock, collapse while preserving ports, resize, named groups and notes, reroute points, minimap, bookmarks, snap/align/distribute, typed wire insertion/reconnection, configurable shortcuts, cross-tab clipboard, project tabs and portable layout metadata, workflow import, command palette, searchable capability catalog.
- Native composition: extract selection to a PEP with explicit boundary inputs/outputs and reviewed contracts, nested breadcrumb navigation, reusable Mode publishing. Never silently move or discard requirements, guarantees, or effect boundaries.
- Execution: job queue, cancel, retries with explicit idempotency, node-level trace highlighting, value inspection and profiling, failure localization and partial evaluation of pure capabilities. Bypass/mute and cached/partial execution must not skip contract checks or replay side effects. These need runtime/host semantics before UI controls can be considered functional.

## Execution infrastructure

P001 is the default execution environment. Additional servers have a function prefix and one deployment-wide increasing number (D002, G003, T004). Register new types in Environments. Connect BoxLite Cloud on an authenticated Primary, provision a private server, then choose its UID in the pipeline toolbar. The full native pipeline runs there through the remote CLI; native definitions are unchanged. Anonymous demo mode cannot provision infrastructure.

## Collective inspection

The Collective tab reuses sc3o's graph styling, wire geometry, pan/zoom and properties panel. Set SC3O_COLLECTIVE_URL and SC3O_COLLECTIVE_TOKEN on the private host. The same-origin read-only API forwards only get_changes to the fixed configured endpoint; no browser secrets or arbitrary proxy destination. Disabled in anonymous demo. Refresh manually; no polling. Dashed edges show referenced record to referencing record, not executable PEP bindings. Principal labels are credential attribution only. Synthetic data only.

## Toolbox

The existing capability palette is a docked searchable toolbox. Native operations insert typed nodes; Azure/BoxLite operations open the existing transfer template or infrastructure controls; MCP opens Collective inspection. Other adapters are explicitly marked not implemented. Port-specific searches return only compatible insertable operations. Provider declarations live in public/toolbox.mjs; the UI does not grant authority or claim live connectivity.

## Multiple Intake sources

Native projects may bind each scalar Intake field independently to a manual value, an inline JSON/CSV source (including file upload), or a named host source configured in SC3O_INTAKE_SOURCES. Host kinds: http-json, http-csv, file-json, file-csv, env-json. JSON pointers select fields, e.g. /available or /0/price. CSV fields are text; explicit conversion is available. No implicit coercion. A source is acquired once per invocation and fields are validated before native execution. Host source endpoints and file paths are administrator configuration, not browser parameters. HTTP is HTTPS GET, bounded, no redirects. Optional tokenEnv must reference SC3O_SOURCE_TOKEN_*; source values and secrets are not in the source catalog. Inline data and bindings persist with the project, so use synthetic nonsecret data. Host sources disabled in public deployments and on remote execution placement; anonymous demo retains fixed execution only. The existing byte-transfer template remains separate.

Toolbox source operations now open inline JSON/CSV or named host-source previews. The Multi-source order template combines manual requested quantity, JSON inventory and CSV pricing. SQLite supports fixed read-only SELECT statements; MCP supports fixed JSON-response stateless tool calls (not arbitrary session-based MCP servers). Both require host configuration. No external provider account has been validated by these changes.
