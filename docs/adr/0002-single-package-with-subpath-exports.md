# One Package with subpath exports

The Package is published as a single npm package (`@raphaelmdcoelho/iconic`) with subpath exports `/react`, `/angular` and `/svg`, instead of one package per framework. For one owner and one version line this is simpler to version, publish and keep in sync; the cost is a combined build (Angular needs `ng-packagr`) and a single peer-dependency surface.

## Consequences

Verified when building `/angular`: ng-packagr must run in partial compilation mode (full mode emits a `prepublishOnly` guard and a build Angular apps cannot link), and only its FESM and typings are kept while the Package's root `package.json` owns the `exports` map. Built with Angular 21 and also checked by hand against a real Angular 17 app (not part of the test suite); the `@if` block syntax makes 17 the floor.
