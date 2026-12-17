import { defineConfig } from 'tsdown'

import pkg from './package.json' with { type: 'json' }

export default defineConfig({
  entry: {
    index: 'src/index.ts',
    playwright: 'src/playwright.ts',
  },
  target: 'es2023',
  format: ['esm'],
  clean: true,
  // The only node_modules packages allowed into the bundle: small utilities,
  // bundled so users of this package don't install them. tsdown already bundles
  // devDependencies the source imports; this fails the build if anything else
  // from node_modules would end up in dist.
  deps: { onlyBundle: ['es-toolkit', 'ts-extras'] },
  dts: {
    // declaration maps are omitted: rolldown-plugin-dts always strips sourcesContent,
    // so they'd only resolve if src were published
    sourcemap: false,
  },
  // emit .js/.d.ts rather than tsdown's default .mjs/.d.mts — package is type: module
  fixedExtension: false,
  minify: false,
  sourcemap: true,
  treeshake: true,
  banner: { js: `\n// ${pkg.name} ${pkg.version}` },
})
