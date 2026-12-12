# One Package with subpath exports

The Package is published as a single npm package (`@raphaelmdcoelho/iconic`) with subpath exports `/react`, `/angular` and `/svg`, instead of one package per framework. For one owner and one version line this is simpler to version, publish and keep in sync; the cost is a combined build (Angular needs `ng-packagr`) and a single peer-dependency surface.
