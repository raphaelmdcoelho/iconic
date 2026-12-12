# The git repo is the database; no backend

Icons are optimized SVG files plus a single `icons.json` manifest, committed to this repo. Import is a CLI that writes those files; CI builds the Package and a read-only static Preview. We rejected a web app with a server and upload UI because a single-owner library doesn't justify running, securing and hosting a backend, and git already gives history and review.

## Consequences

Adding an Icon always requires a commit and PR, and the Preview can never edit the Library.
