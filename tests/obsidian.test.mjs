import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const payload = await readFile(new URL("./export-exemple.chatlog", import.meta.url), "utf8");
const bundle = await readFile(new URL("../lecture-conversations-json/main.js", import.meta.url), "utf8");

function workspace() {
  const handlers = {};
  const registrations = new Map();
  const types = new Map();
  const files = new Map();
  const shown = [];
  const notices = [];
  const reads = [];
  class TFile {
    constructor(path) { this.rename(path); }
    rename(path) {
      this.path = path;
      const name = path.split("/").pop();
      this.name = name;
      this.extension = name.split(".").pop();
      this.basename = name.slice(0, -this.extension.length - 1);
    }
  }
  class FileView {
    constructor(leaf) { this.leaf = leaf; this.app = leaf.app; }
    async onRename() {}
  }
  class Plugin {
    constructor(app) { this.app = app; }
    registerView(type, create) { types.set(type, create); }
    registerExtensions(extensions, type) {
      for (const extension of extensions) registrations.set(extension, type);
    }
    addRibbonIcon() {}
    addCommand() {}
    registerEvent() {}
  }
  class FuzzySuggestModal {}
  class Notice {
    constructor(message) { notices.push(message); }
  }
  const obsidian = { FileView, FuzzySuggestModal, Notice, Plugin, TFile };
  const compiled = { exports: {} };
  const load = name => {
    assert.equal(name, "obsidian");
    return obsidian;
  };
  new Function("require", "module", "exports", bundle)(load, compiled, compiled.exports);
  const app = {
    vault: {
      getFiles: () => [...files.values()].map(({ file }) => file),
      getAbstractFileByPath: path => files.get(path)?.file ?? null,
      cachedRead: async file => files.get(file.path).source
    },
    fileManager: {
      renameFile: async (file, destination) => {
        const record = files.get(file.path);
        assert.equal(files.has(destination), false);
        files.delete(file.path);
        file.rename(destination);
        files.set(destination, record);
      }
    },
    workspace: {
      on: (name, handler) => { handlers[name] = handler; },
      getLeavesOfType: () => shown,
      revealLeaf: async () => {},
      getLeaf: () => ({
        app,
        async openFile(file) {
          const type = registrations.get(file.extension);
          assert.ok(type, "registered native extension");
          await this.setViewState({ type, state: { file: file.path } });
        },
        async setViewState({ type, state }) {
          this.view = types.get(type)(this);
          this.view.file = files.get(state.file).file;
          this.view.reader = { load: async (name, read) => reads.push({ name, source: await read() }) };
          shown.push(this);
          await this.view.onLoadFile(this.view.file);
        }
      })
    }
  };
  const module = new compiled.exports.default(app);
  module.onload();
  function add(name, source) {
    const file = new TFile(name);
    files.set(name, { file, source });
    return file;
  }
  return { module, app, registrations, notices, reads, handlers, add };
}

test("registers chatlog as a native FileView, leaving ordinary JSON registration separate", async () => {
  const { registrations, app, add, reads } = workspace();
  assert.equal(registrations.get("chatlog"), "lecture-conversations-json");
  assert.equal(registrations.has("json"), false);
  const file = add("Lectures/carnet.chatlog", payload);
  await app.workspace.getLeaf("tab").openFile(file);
  assert.deepEqual(reads, [{ name: "carnet.chatlog", source: payload }]);
});

test("supports direct explicit viewing and byte-preserving rename of valid JSON", async () => {
  const { module, app, add, reads, notices, handlers } = workspace();
  const file = add("Lectures/carnet.json", payload);
  const menu = [];
  handlers["file-menu"]({ addItem(build) {
    const item = { setTitle(title) { menu.push(title); return this; }, setIcon() { return this; }, onClick() {} };
    build(item);
  } }, file);
  assert.deepEqual(menu, ["Lire comme conversation", "Renommer en .chatlog"]);
  await module.open(file);
  assert.equal(reads.at(-1).name, "carnet.json");
  await module.rename(file);
  assert.equal(file.path, "Lectures/carnet.chatlog");
  assert.equal(await app.vault.cachedRead(file), payload);
  assert.deepEqual(notices, []);
  const invalid = add("manifest.json", '{"name":"module"}');
  await module.rename(invalid);
  assert.equal(invalid.path, "manifest.json");
  assert.match(notices.at(-1), /messages/);
  const collision = add("Lectures/carnet.json", payload);
  await module.rename(collision);
  assert.equal(collision.path, "Lectures/carnet.json");
  assert.match(notices.at(-1), /existe déjà/);
});
