# Dekoy updater repair (not enabled)
This branch replaces the old public-source patch with independent private staging. The controller draft remains under repair/ and is not active. No bundled binaries, keys, credentials, accounts, or profiles are in this branch.

## Verified in disposable checks
- Staged current source and an ordinary app edit without rebasing a patch.
- Built a one-file unsigned Windows setup with pinned runtimes and the existing updater.
- Verified the extracted Settings flow with a signed test offer, inert download, and restart intent without launching it.
- Preserved a named watchlist entry across a v0.1.6 to candidate WebView cold reopen; seek/resume passed for a mapped synthetic episode with the packaged player.

## Production hold
Do not activate this draft yet. Validate the unprivileged trailer path, confirm the media library's complete corresponding sources and notices (or reproducibly replace it), and run the disposable installer upgrade. Run the full production gate before making any signing request. The exact upstream container image used to build the currently tested media DLL was not retrievable. Do not substitute its floating latest tag. No main or public release change was made.