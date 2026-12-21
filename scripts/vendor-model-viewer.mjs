// Self-host <model-viewer> (Apache-2.0) so the CSP can stay strict. Run after upgrading @google/model-viewer.
import { copyFileSync, mkdirSync } from "node:fs";
mkdirSync("apps/web/public/vendor", { recursive: true });
copyFileSync("node_modules/@google/model-viewer/dist/model-viewer.min.js", "apps/web/public/vendor/model-viewer.min.js");
console.log("copied");
