# Dekoy updater repair (not enabled)
This branch replaces the old public-source patch with independent private staging. The controller draft remains under repair/ and is not active. No bundled binaries, keys, credentials, accounts, or profiles are in this branch.

## Verified in disposable checks
- Staged current source and an ordinary app edit without rebasing a patch.
- Built a one-file unsigned Windows setup with pinned runtimes and the existing updater.
- Verified the extracted Settings flow with a signed test offer, inert download, and restart intent without launching it.
- Preserved a named watchlist entry across a v0.1.6 to candidate WebView cold reopen; seek/resume passed for a mapped synthetic episode with the packaged player.

## Production hold
Do not activate this draft yet. Validate live provider playback, confirm the media library's complete corresponding sources and notices (or reproducibly replace it), and run the disposable installer upgrade. Run the full production gate before making any signing request. The exact upstream container image used to build the currently tested media DLL was not retrievable. Do not substitute its floating latest tag. No main or public release change was made.

## Trailer integration checkpoint

Private staging replaces only the desktop trailer presentation inside the staged trailer.js. The public button still selects the trailer. The host checks the trusted document and active profile, resolves a provider and ID, and opens a single owned nonmodal window. The separate TrailerWebView2 browser directory keeps provider storage out of the app view. No update or player bridge is installed there. The application frame ban stays in place.

Windows 10 scratch root C:\Users\zmbeez\AppData\Local\Temp\DekoyIntegration-b997423ad49e4b28877932ad3bb3449b
Selected local unsigned build under trailer-integrated\desktop\windows\dist\build-e99336a46dc644c7bdbd74705d8c3914\Dekoy-0.1.7-x64-Setup.exe
96,830,277 bytes. SHA-256 d79680bccb600f55b938b923f7e545bea84e1de3882840d3936af1e492496089. No production sign request.

The changed package passed 22 status and 46 updater checks, extraction and scan. From controller, run ./repair/verify-complete-windows.ps1 -Checkout ../trailer-integrated -LastPublished 0.1.6 -VerifyOnly to reuse it. Passed 13 numbered WebView assertions plus catalog policy and separate trailer isolation. The extracted Play Trailer action emitted a synthetic YouTube ID. The harness directly constructed the same surface and intercepted the exact iframe request with inert HTML. Web messages, host objects and privileged APIs were absent or disabled. This does not test live playback, the installed host dispatch or the Dailymotion service. Signed fixture download was inert and restart intercepted.

## Outstanding production gates

- libmpv-2.dll SHA-256 94fb87247732c59915cd59808bc582e843a71c22214b7b6c1e5563aa8149cef4. Public v0.42.0 release inventory had no matching dependency-source bundle. https://raw.githubusercontent.com/mpv-player/mpv/v0.42.0/ci/build-mingw64-full.sh SHA-256 9546cf70ad0a6361d986e32f81b1b2682ac02913a6f411b43df312f4187d8423 uses shallow clones including LuaJIT v2.1, libsixel and libarchive. The known FFmpeg baa68e68b34e2de912eb7e94342cebd2545f05ed cannot identify those or the static libraries in the unavailable BtbN image d2290020ecfd15e95366c828f236c7e3d8066fd6a92507d93b6b119bc3aed48a. No substitution of current heads.
- No WSL guest, Docker or Podman, Meson, Ninja, make, pkg-config or NASM was found on the checked paths. The pinned LLVM player compiler alone cannot run that recipe. Next use a dedicated Linux cross-build worker with pinned toolchain, lock every source and submodule before building, preserve patches, flags, source archives, notices and relink inputs, reproduce and compare the DLL and run player compatibility tests before changing any runtime pin. No verified-runtime-distribution.json or final verify-distribution-package.ps1 is supplied.
- No disposable Windows guest identified. Real setup writes HKCU, Start and LocalAppData and launches the installed app. A temporary browser directory cannot isolate those writes. In a clean Windows VM install the delivered 0.1.6, seed a watchlist and mapped episode, upgrade manually to the cleared candidate, check restart and retention, then validate an actual approved signed updater offer separately. The standing public feed cannot deliver this unsigned local build. Keep production disabled.
