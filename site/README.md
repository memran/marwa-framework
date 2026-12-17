# Marwa Pages

From a checkout with release tags and Node 24 or later, run these commands in `site/`.

```sh
npm ci --ignore-scripts
node build.mjs
python3 -m http.server 8000 --directory dist
```

Open http://localhost:8000/. The build checks internal links and heading anchors.
The two newest minor lines use the latest stable vX.Y.Z tag in each line.
Development reads the working tree under `docs/`. Add new topics to `groups`
in `build.mjs` to control their placement. Unlisted files appear under API
Reference or More Guides. The version picker falls back to the selected
edition's index when a topic is unavailable.

Choose GitHub Actions under Settings → Pages → Build and deployment.
The Documentation workflow builds pull requests affecting the site and publishes
from main on pushes to main, release tags, or manual runs. Only `dist/` ships.
