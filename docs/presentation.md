# Presentation as a network

The first migration creates a shared presentation boundary, public/network-view.mjs. Domain adapters resolve data into nodes, edges and permitted actions. The renderer does not interpret PEP grammar, execute a contract, fetch Collective records or decide authority.

- Native editor: uses shared node shell; retains typed ports, editing, compilation, and existing interaction handlers.
- Collective: uses shared network renderer and properties renderer; force layout and read-only actions remain in adapter.
- Examples: uses shared network renderer; playback supplies contextual visual state.
- Next: consolidate canvas lifecycle, toolbar and inspector composition; recursively resolve nested contexts; migrate infrastructure.

Layout and domain semantics remain separate. A Collective reference is not a typed executable binding. Example animation is not a live trace. UI controls do not enforce server authorization. No native IC3O presentation grammar introduced.
