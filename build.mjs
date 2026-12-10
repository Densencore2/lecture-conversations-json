import { build } from "esbuild";
import { copyFile, readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";

const { metafile, outputFiles } = await build({
  entryPoints: ["src/main.js"],
  outfile: "lecture-conversations-json/main.js",
  bundle: true,
  format: "cjs",
  platform: "browser",
  target: "es2020",
  external: ["obsidian"],
  minifySyntax: true,
  minifyIdentifiers: false,
  minifyWhitespace: false,
  legalComments: "inline",
  write: false,
  metafile: true
});

const paths = new Set();
for (const input of Object.keys(metafile.inputs)) {
  const match = input.replaceAll("\\", "/").match(/^node_modules\/((?:@[^/]+\/)?[^/]+)\//);
  if (match) paths.add(match[1]);
}
const notices = [];
for (const name of [...paths].sort()) {
  const dir = path.join("node_modules", name);
  const pkg = JSON.parse(await readFile(path.join(dir, "package.json"), "utf8"));
  const files = (await readdir(dir)).filter(item => /^(?:licen[cs]e|copying|notice)(?:\.[\w.-]+)?$/i.test(item));
  const content = await Promise.all(files.map(file => readFile(path.join(dir, file), "utf8")));
  notices.push([pkg.name + " " + pkg.version + " — " + (pkg.license || ""), ...content].join("\n\n"));
}
const output = "lecture-conversations-json";
const projectLicense = await readFile("LICENSE", "utf8");
const licenses = [projectLicense.trim(), ...notices].join("\n\n" + "-".repeat(65) + "\n\n") + "\n";
const licenseComment = "/*!\n" + licenses.replace(/\*\//g, "* /") + "*/\n";
await Promise.all([
  writeFile(path.join(output, "main.js"), licenseComment + outputFiles[0].text),
  writeFile(path.join(output, "LICENCES.txt"), licenses),
  copyFile("manifest.json", path.join(output, "manifest.json"))
]);
