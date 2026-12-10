import { FileView, FuzzySuggestModal, Notice, Plugin, TFile } from "obsidian";
import { parseConversations } from "./conversations.js";
import { Reader } from "./reader.js";

const VIEW = "lecture-conversations-json";
const TITLE = "Conversations JSON";
const ICON = "messages-square";
const EXTENSION = "chatlog";
const extensionOf = file => file instanceof TFile ? file.extension.toLowerCase() : "";
const isConversation = file => [EXTENSION, "json"].includes(extensionOf(file));

class ConversationPicker extends FuzzySuggestModal {
  constructor(app, onFile) {
    super(app);
    this.onFile = onFile;
    this.setPlaceholder("Chercher un fichier .chatlog ou .json dans le coffre…");
  }
  getItems() { return this.app.vault.getFiles().filter(isConversation); }
  getItemText(file) { return file.path; }
  onChooseItem(file) { this.onFile(file); }
}

class ConversationView extends FileView {
  constructor(leaf, choose) {
    super(leaf);
    this.choose = choose;
    this.allowNoFile = true;
  }
  getViewType() { return VIEW; }
  getDisplayText() { return this.file?.basename || TITLE; }
  getIcon() { return ICON; }
  canAcceptExtension(extension) { return [EXTENSION, "json"].includes(extension.toLowerCase()); }

  createReader() {
    this.reader = new Reader(this.contentEl, {
      notice: message => new Notice(message),
      choose: this.choose
    });
  }

  async onOpen() {
    if (!this.reader) this.createReader();
  }

  async onLoadFile(file) {
    if (!this.reader) this.createReader();
    await this.reader.load(file.name, () => this.app.vault.cachedRead(file));
  }

  async onUnloadFile() {
    this.reader?.destroy();
    this.reader = undefined;
  }

  async onClose() {
    this.reader?.destroy();
    this.reader = undefined;
  }

  async onRename(file) {
    await super.onRename(file);
    this.reader?.setFilename(file.name);
  }
}

export default class ConversationsJsonPlugin extends Plugin {
  onload() {
    const choose = () => this.chooseFile();
    this.registerView(VIEW, leaf => new ConversationView(leaf, choose));
    this.registerExtensions([EXTENSION], VIEW);
    this.addRibbonIcon(ICON, "Ouvrir une conversation", choose);
    this.addCommand({ id: "ouvrir", name: "Ouvrir une conversation", callback: choose });

    this.registerEvent(this.app.workspace.on("file-menu", (menu, file) => {
      if (extensionOf(file) !== "json") return;
      menu.addItem(item => item.setTitle("Lire comme conversation")
        .setIcon(ICON).onClick(() => { void this.open(file); }));
      menu.addItem(item => item.setTitle("Renommer en .chatlog")
        .setIcon("file-pen").onClick(() => { void this.rename(file); }));
    }));
  }

  chooseFile() {
    new ConversationPicker(this.app, file => { void this.open(file); }).open();
  }

  async open(file) {
    try {
      const current = this.app.workspace.getLeavesOfType(VIEW).find(leaf => leaf.view.file?.path === file.path);
      if (current) {
        await this.app.workspace.revealLeaf(current);
        return;
      }
      const leaf = this.app.workspace.getLeaf("tab");
      if (extensionOf(file) === EXTENSION) await leaf.openFile(file);
      else await leaf.setViewState({ type: VIEW, active: true, state: { file: file.path } });
      await this.app.workspace.revealLeaf(leaf);
    } catch (error) {
      new Notice(error?.message || "Impossible d’ouvrir cette conversation.");
    }
  }

  async rename(file) {
    try {
      const path = file.path.replace(/\.json$/i, ".chatlog");
      if (this.app.vault.getAbstractFileByPath(path)) {
        new Notice("Un fichier .chatlog du même nom existe déjà dans ce dossier.");
        return;
      }
      const source = await this.app.vault.cachedRead(file);
      parseConversations(source, file.name);
      await this.app.fileManager.renameFile(file, path);
      await this.open(file);
    } catch (error) {
      new Notice(error?.message || "Impossible de renommer ce fichier.");
    }
  }
}
