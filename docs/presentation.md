# Presentation as a network

The first migration creates a shared presentation boundary, public/network-view.mjs. Domain adapters resolve data into nodes, edges and permitted actions. The renderer does not interpret PEP grammar, execute a contract, fetch Collective records or decide authority.

- Native editor: uses shared node shell; retains typed ports, editing, compilation, and existing interaction handlers.
- Collective: uses shared network renderer and properties renderer; force layout and read-only actions remain in adapter.
- Examples: uses shared network renderer; playback supplies contextual visual state.
- Next: consolidate canvas lifecycle, toolbar and inspector composition; recursively resolve nested contexts; migrate infrastructure.

Layout and domain semantics remain separate. A Collective reference is not a typed executable binding. Example animation is not a live trace. UI controls do not enforce server authorization. No native IC3O presentation grammar introduced.

Second migration: network-context.mjs provides a recursive stack with breadcrumb navigation. Collective can enter principal contribution networks and record neighborhoods. Examples can enter the allocation PEP illustration without changing pages. createViewport centralizes pan, zoom and optional node dragging for the Collective; the editable native pipeline still has specialized typed-port interaction. The renderer is not an authority boundary.
