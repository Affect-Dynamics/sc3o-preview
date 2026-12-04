# Private sc3o preview deployment

The package contains sc3o and a compatible IC3O runtime pinned at `8e8d35c76ff1a6a32dff3fcb28d409ffa45b88e0`. The runtime install preserves its license, notice and authors. No local `.env`, host credentials, or workspace state are copied. The image tag uses Node 22 Bookworm (not pinned by digest). Do not expose this trusted single-operator preview publicly. Host and Origin checks are not authentication.

## Docker (recommended)

From a checkout of main, with current Docker Engine/Desktop and Compose installed:

```sh
git pull --ff-only origin main
docker compose up -d --build
docker compose ps
docker compose exec -T sc3o node deploy/smoke.mjs
```

Visit http://127.0.0.1:8788. Stop any native sc3o instance using that port first. The build fetches the pinned public runtime and gates startup on all tests, including the actual native-runtime test. The running container uses a non-root user, read-only root filesystem, temporary scratch space, resource limits and a named workspace volume. The only published host port is loopback. Keep it that way; do not connect untrusted containers to the service network. Current Docker Engine is required for loopback publication isolation. No live Azure/BoxLite effect execution is permitted in this packaged preview. Native and simulated transfer executions are available.

Use `docker compose logs -f sc3o` to inspect startup or `docker compose down` to stop. Do not use `down -v` unless you intend to delete the workspace. After stopping, use `docker compose run --rm --no-deps sc3o cat /data/workspace.json` to export a backup (or use the in-app portable project export); keep backups private. On a remote VM, use an authenticated SSH tunnel from the client: `ssh -N -L 127.0.0.1:8788:127.0.0.1:8788 user@server`. Keep the original browser URL, since sc3o checks Host and Origin.

## BoxLite Cloud (private box)

From WSL/Linux with an authenticated BoxLite CLI and a clean, published checkout of main:

```sh
bash deploy/boxlite.sh sc3o-preview
boxlite exec sc3o-preview -- node -e "fetch('http://127.0.0.1:8788/healthz').then(async r=>{console.log(await r.text());if(!r.ok)process.exitCode=1})"
```

The launcher requests a new 0.5 CPU / 512 MiB box with Node 22, fetches the exact local committed sc3o revision and pinned runtime, and runs the tests before starting the service. It does not use or replace an existing box. Cloud usage may incur charges. The service binds only to guest loopback. Use the provider's authenticated SSH setup (`boxlite ssh sc3o-preview` on supported CLI versions), then add `-N -L 127.0.0.1:8788:127.0.0.1:8788` to the printed SSH command. Open http://127.0.0.1:8788. Do not enable a public preview URL or public inbound access. Provider CLI versions and SSH access policies vary; check the CLI help if SSH is unavailable.

Workspace data is at `/home/node/sc3o-deployment/workspace/workspace.json` on the box's root filesystem. It persists only as long as the provider preserves that box/disk. Export projects or copy that file with `boxlite cp sc3o-preview:/home/node/sc3o-deployment/workspace/workspace.json ./workspace-backup.json` before stopping/deleting. Check auto-stop/auto-delete policy in the provider console. Stop the box when finished (`boxlite stop sc3o-preview`); do not remove it until data is backed up. This script has no live cloud credentials, and does not enable live transfer effects or public sharing.

## Health and diagnostics

`GET /healthz` returns 200 only when the IC3O runtime can be imported with the required interface; 503 otherwise. `npm run smoke` checks readiness and workspace availability without mutating any projects. It is not an end-to-end execution benchmark. The packaged builds run the real runtime integration tests before starting. The local native development server still accepts `IC3O_ROOT` via `.env`; on Windows use an absolute Windows directory and on Linux an absolute Linux directory. `IC3O_ROOT` is a directory, never a shell command.

## Boundary

This is an isolated developer preview, not a tenant security boundary or production deployment. It accepts trusted native definitions and executes synchronously. Do not grant access to untrusted users. Public hosting requires authentication, per-tenant process/storage isolation, restricted native resolution, secret storage, execution limits, asynchronous scheduling, cancellation and operational audit controls. Docker and BoxLite resource limits are initial sizing choices, not benchmark results.

## Public HTTPS endpoint (trusted operators only)

Public mode is opt-in and uses a separate fresh box. It serves the existing app behind the BoxLite HTTPS proxy with HTTP Basic operator authentication. It is not an anonymous demo or a multi-user SaaS. Every workspace/API/asset request requires login; live effects are disabled. Only health is anonymous. The origin must be explicitly configured before any workspace access. Do not enable arbitrary inbound ports or plain HTTP access.

```sh
bash deploy/boxlite.sh sc3o-public --public
# After the guest health check returns ok:true:
boxlite network tunnel sc3o-public 8788
```

Copy the returned HTTPS origin (no path/query) and set it in the box. Replace the example URL with the real returned URL:

```sh
boxlite exec sc3o-public -- bash -c 'umask 077; printf "%s\\n" "$1" > /home/node/sc3o-deployment/public-origin' _ 'https://YOUR-RETURNED-HOST'
boxlite exec sc3o-public -- cat /home/node/sc3o-deployment/operator-password
```

Open the returned HTTPS URL. Browser username: `operator`. Password: the generated token printed by the second command. Treat it as a credential. Never commit, share publicly, or include it in the URL. The app requires the proxy to preserve the configured public Host header and forwards no trust to X-Forwarded-Host. Test the actual HTTPS endpoint before sharing. Revoke access with `boxlite network tunnel sc3o-public 8788 --revoke`. This box starts with a fresh workspace; your original private box is not changed.

## One-command meeting demo

```sh
git pull --ff-only origin main
bash deploy/boxlite.sh sc3o-meeting --demo
```

Creates a new billable box, waits for startup tests and runtime readiness, enables inbound networking, creates the public port 8788 tunnel, configures the exact returned HTTPS origin, and checks the remote workspace endpoint before printing READY. If setup fails after provisioning, it attempts to revoke the tunnel, disable inbound and stop the new box. Node 22 and coreutils are needed on the launcher host. The old box is untouched. No login, no shared workspace, no secrets, no live effects. Each browser tab starts with stock sample projects; edits and history are held in that tab, and export downloads a project. The first-visit Start here dialog runs the fixed order PEP with three bounded integer inputs. Its server endpoint permits 60 attempts per minute across the box, one execution at a time, and a 2 KiB request body. The source is always supplied by the server. Transfer Run and sample Validate replay recorded results; changed native definitions cannot run. Anonymous HTTP requests cannot modify server state or submit native programs. Close the demo after the meeting: `boxlite network tunnel sc3o-meeting 8788 --revoke && boxlite stop sc3o-meeting`. Public operator mode (`--public`) now also automates the network and origin setup and verifies the login challenge.

## Browser-only remote deployment

One-time setup: generate a dedicated, preferably short-lived BoxLite Cloud API key in https://app.boxlite.ai (API Keys), and store it as the repository Actions secret `BOXLITE_API_KEY`. This is a fleet-level credential, so restrict repository write access and never paste the value into source, issue comments or workflow inputs. The workflow uses the official v0.16.1 Linux CLI archive pinned by SHA-256, Node 22 and the cloud API. No local CLI or KVM is required.

Open [Deploy sc3o](https://github.com/Affect-Dynamics/sc3o-preview/actions/workflows/deploy-sc3o.yml), choose Run workflow on main, and select deploy. The Actions run summary will show a verified HTTPS link and a unique meeting box name. The workflow only offers isolated anonymous demo mode. The box continues running after the workflow finishes and may accrue charges. To shut it down, run the same workflow with operation stop and the exact box name from the deployment summary. Failed launcher setup attempts cleanup; after a canceled or failed workflow, check the BoxLite console for leftover boxes and stop them.

No credentials are passed to the guest. The public workflow logs and summary contain the public demo URL and box name, not private workspace data. This workflow requires GitHub Actions to be enabled and has not been verified against a live cloud account.

## Primary infrastructure (0.7)

Deploy a trusted Primary with `bash deploy/boxlite.sh sc3o-primary --public`. The launcher installs the pinned Linux x86_64 BoxLite remote client. Log in, open Environments and connect a dedicated BoxLite Cloud API key. The key stays in the Primary process and must be re-entered on restart; use the same fleet. The key grants fleet-level access.

P001 is registered automatically. Data (D), Generative (G), Transform (T), Routing (R), Compute (C), Custom (X) are starter types; custom types may use an unused uppercase prefix. Durable infrastructure.json in SC3O_DATA stores one increasing sequence per Primary. IDs are reserved before provisioning. Failed and retired numbers remain allocated. Verified private servers appear in the execution selector. Placement applies to the whole pipeline. There is no fallback. Native and simulated-transfer execution are supported; no provider-specific inference or storage service, per-capability scheduling or automatic scaling yet.

Retire additional servers before stopping P001. Retirement stops the box, not its retained disk. Failed bootstraps that cannot prove their identity must be stopped in the provider console. After restart, external readiness becomes unknown until checked. Back up infrastructure.json with workspace.json; the allocation guarantee assumes a single Primary process and no stale backup restoration. Docker builds include the registry but need a separately installed remote CLI and published SC3O_REVISION for provisioning. No anonymous visitor can use provisioning endpoints.

### Browser-only Primary bootstrap

The Deploy sc3o Actions workflow now also accepts operation `primary`. In addition to BOXLITE_API_KEY, add the repository secret SC3O_OPERATOR_PASSWORD: a randomly generated 64-character lowercase hexadecimal password. Keep the original password in your password manager. The launcher transfers it through a temporary private file, does not print it, and verifies that the public endpoint challenges anonymous requests. Log in as operator, then connect your BoxLite key in Environments. No credential is printed in the Actions summary. Retire additional servers before using the workflow's stop operation. The deployment and provisioning integration require live-account verification.
