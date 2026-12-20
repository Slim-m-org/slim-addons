// esbuild turns each of these into the file's bytes; see build/build.mjs.
declare module '*.glb' { const bytes: Uint8Array; export default bytes; }
declare module '*.mp3' { const bytes: Uint8Array; export default bytes; }
declare module '*.webp' { const bytes: Uint8Array; export default bytes; }
