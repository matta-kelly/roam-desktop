// Packages the app into dist/Roam-linux-x64: Electron, the app in app.asar, and Electron's own ways to run other code
// (as Node, with NODE_OPTIONS, with --inspect, from a loose folder) turned off in the binary.
import { join } from "node:path";
import { flipFuses, FuseV1Options, FuseVersion } from "@electron/fuses";
import { packager } from "@electron/packager";

const root = join(import.meta.dirname, "..");
const [folder] = await packager({
	dir: root,
	out: join(root, "dist"),
	overwrite: true,
	platform: "linux",
	arch: "x64",
	executableName: "roam",
	appVersion: process.env.APP_VERSION,
	asar: true,
	prune: true,
	ignore: [/^\/(dist|build|flatpak|scripts|test|\.github|\.flatpak-builder)($|\/)/, /^\/(README\.md|package-lock\.json|\.gitignore)$/],
});
await flipFuses(join(folder, "roam"), {
	version: FuseVersion.V1,
	[FuseV1Options.RunAsNode]: false,
	[FuseV1Options.EnableNodeOptionsEnvironmentVariable]: false,
	[FuseV1Options.EnableNodeCliInspectArguments]: false,
	[FuseV1Options.OnlyLoadAppFromAsar]: true,
	[FuseV1Options.GrantFileProtocolExtraPrivileges]: false,
});
console.log(folder);
