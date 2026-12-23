import { PHP } from '@php-wasm/universal'; import { loadNodeRuntime, createNodeFsMountHandler } from '@php-wasm/node';
export async function mk(dir) { const php = new PHP(await loadNodeRuntime('8.3', { emscriptenOptions: { processId: 1 } })); php.mkdir('/www'); await php.mount('/www', createNodeFsMountHandler(dir)); return php; }
