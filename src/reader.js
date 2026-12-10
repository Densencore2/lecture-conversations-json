import { sanitizeHTMLToDom } from "obsidian";
import { fold, parseConversations } from "./conversations.js";
import { renderText } from "./markdown.js";

let nextReader = 0;
const initials = { user: "U", assistant: "A", system: "S", tool: "O", other: "M" };

function element(parent, tag, className, value) {
  const item = parent.ownerDocument.createElement(tag);
  if (className) item.className = className;
  if (value !== undefined) item.textContent = value;
  parent.append(item);
  return item;
}

function control(parent, label, cls, handler) {
  const button = element(parent, "button", cls, label);
  button.type = "button";
  button.addEventListener("click", handler);
  return button;
}

export class Reader {
  constructor(root, { notice = () => {}, choose = () => {} } = {}) {
    this.root = root;
    this.notice = notice;
    this.choose = choose;
    this.docId = "cjr" + (++nextReader);
    this.version = 0;
    this.cards = [];
    this.matches = [];
    this.matchIndex = -1;
    this.init();
  }

  init() {
    this.root.replaceChildren();
    this.root.classList.add("cjr");
    const header = element(this.root, "header", "cjr-top");
    const brand = element(header, "div", "cjr-brand");
    element(brand, "div", "cjr-brand-name", "Conversations JSON");
    this.filename = element(brand, "span", "cjr-filename");
    const open = control(header, undefined, "cjr-open cjr-open-top", this.choose);
    open.setAttribute("aria-label", "Ouvrir une conversation");
    element(open, "span", "cjr-open-full", "Ouvrir une conversation");
    element(open, "span", "cjr-open-short", "Ouvrir");
    this.bar = element(this.root, "div", "cjr-bar");
    this.search = element(this.bar, "input", "cjr-search");
    this.search.type = "search";
    this.search.placeholder = "Rechercher dans la conversation";
    this.search.setAttribute("aria-label", "Rechercher dans la conversation");
    this.search.addEventListener("input", () => this.updateSearch());
    this.search.addEventListener("keydown", event => {
      if (event.key === "Enter") {
        event.preventDefault();
        this.step(event.shiftKey ? -1 : 1);
      }
    });
    this.count = element(this.bar, "span", "cjr-count");
    this.count.setAttribute("aria-live", "polite");
    this.prev = control(this.bar, "↑", "cjr-nav", () => this.step(-1));
    this.next = control(this.bar, "↓", "cjr-nav", () => this.step(1));
    this.prev.setAttribute("aria-label", "Résultat précédent");
    this.next.setAttribute("aria-label", "Résultat suivant");
    this.noticeLine = element(this.root, "div", "cjr-notice");
    this.noticeLine.setAttribute("role", "status");
    this.noticeLine.hidden = true;

    this.workspace = element(this.root, "div", "cjr-workspace");
    this.rail = element(this.workspace, "aside", "cjr-rail");
    this.scroll = element(this.workspace, "div", "cjr-scroll");
    this.scroll.setAttribute("aria-label", "Messages");
    this.story = element(this.scroll, "div", "cjr-story");
    this.story.addEventListener("click", event => {
      const link = event.target.closest?.('a[href^="#"]');
      const id = link?.getAttribute("href")?.slice(1);
      const target = id && this.story.querySelector("#" + CSS.escape(id));
      if (target) {
        event.preventDefault();
        target.scrollIntoView({ block: "nearest" });
      }
    });
    this.empty = element(this.root, "div", "cjr-empty");
    const emptyBody = element(this.empty, "div", "cjr-empty-body");
    element(emptyBody, "h2", "", "Lire une conversation");
    element(emptyBody, "p", "", "Ouvre un fichier .chatlog dans le coffre ou sélectionne un export JSON.");
    control(emptyBody, "Choisir une conversation", "cjr-open", this.choose);
    this.workspace.hidden = this.bar.hidden = true;

  }

  setFilename(filename) {
    this.filename.textContent = filename;
    this.filename.title = filename;
  }

  setNotice(message) {
    this.noticeLine.hidden = !message;
    this.noticeLine.textContent = message;
  }

  async load(filename, read) {
    const version = ++this.version;
    this.root.setAttribute("aria-busy", "true");
    this.setNotice("Ouverture de " + filename + "…");
    try {
      const raw = await read();
      if (version !== this.version) return;
      const threads = parseConversations(raw, filename);
      this.threads = threads;
      this.setFilename(filename);
      this.empty.hidden = true;
      this.workspace.hidden = this.bar.hidden = false;
      this.setNotice("");
      this.showThread(0);
    } catch (error) {
      if (version === this.version) this.setNotice(error?.message ?? "Impossible d’ouvrir ce fichier.");
    } finally {
      if (version === this.version) this.root.removeAttribute("aria-busy");
    }
  }

  showThread(index) {
    const thread = this.threads[index];
    this.rail.replaceChildren();
    this.story.replaceChildren();
    this.search.value = "";
    this.cards = thread.messages.map((msg, i) => this.renderMessage(msg, i));

    if (this.threads.length > 1) {
      element(this.rail, "h2", "cjr-rail-label", "Conversations");
      const choose = element(this.rail, "select", "cjr-select");
      choose.setAttribute("aria-label", "Conversations dans ce fichier");
      this.threads.forEach((item, i) => {
        const option = element(choose, "option", "", item.title);
        option.value = String(i);
      });
      choose.value = String(index);
      choose.addEventListener("change", () => this.showThread(Number(choose.value)));
    }

    element(this.rail, "h2", "cjr-rail-label", "Sommaire");
    const nav = element(this.rail, "nav", "cjr-outline");
    nav.setAttribute("aria-label", "Sommaire des messages");
    const headings = this.cards.some(({ msg }) => msg.kind === "user")
      ? this.cards.filter(({ msg }) => msg.kind === "user") : this.cards;
    headings.forEach(card => {
      const firstLine = card.msg.body.split(/\r?\n/).find(line => line.trim()) || "Pièce jointe";
      const label = firstLine.trim().replace(/^#{1,6}\s+/, "");
      const button = control(nav, "", "cjr-outline-item", () => this.jump(card, true));
      element(button, "span", "cjr-outline-label", label);
      button.title = label;
    });

    const hero = element(this.story, "header", "cjr-intro");
    const metadata = element(hero, "div", "cjr-meta");
    const total = thread.messages.length;
    element(metadata, "span", "", total + (total === 1 ? " message" : " messages"));
    if (thread.date) element(metadata, "span", "", thread.date);
    element(hero, "h1", "cjr-title", thread.title);
    const list = element(this.story, "div", "cjr-messages");
    for (const card of this.cards) list.append(card.node);
    this.scroll.scrollTop = 0;
    this.updateSearch();
  }

  renderMessage(msg, i) {
    const node = this.root.ownerDocument.createElement("article");
    node.className = "cjr-message cjr-" + msg.kind;
    node.tabIndex = -1;
    const head = element(node, "header", "cjr-message-head");
    const emblem = element(head, "span", "cjr-emblem", initials[msg.kind]);
    emblem.setAttribute("aria-hidden", "true");
    const meta = element(head, "div", "cjr-speaker");
    element(meta, "span", "cjr-name", msg.label);
    if (msg.model) element(meta, "span", "cjr-model", msg.model);
    if (msg.date) element(head, "span", "cjr-date", msg.date);
    if (msg.body) {
      const copy = control(head, "Copier", "cjr-copy", async () => {
        try {
          await node.ownerDocument.defaultView.navigator.clipboard.writeText(msg.body);
          this.notice("Message copié.");
        } catch {
          this.notice("Le presse-papiers est indisponible.");
        }
      });
      copy.setAttribute("aria-label", "Copier le message " + (i + 1));
      const body = element(node, "div", "cjr-markdown");
      const content = sanitizeHTMLToDom(renderText(msg.body, this.docId + "-" + i));
      for (const link of content.querySelectorAll("a[href]")) {
        if (/^(?:https?:\/\/|mailto:)/i.test(link.getAttribute("href"))) {
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
      }
      body.append(content);
    }
    if (msg.attachments) {
      const count = msg.attachments;
      element(node, "span", "cjr-attachment", count + (count === 1 ? " pièce jointe référencée" : " pièces jointes référencées"));
    }
    return { msg, node };
  }

  updateSearch() {
    const query = fold(this.search.value);
    this.matches = [];
    for (const card of this.cards) {
      const match = !!query && card.msg.searchable.includes(query);
      card.node.classList.toggle("cjr-match", match);
      card.node.classList.remove("cjr-current");
      if (match) this.matches.push(card);
    }
    this.matchIndex = -1;
    this.prev.disabled = this.next.disabled = !this.matches.length;
    this.count.textContent = query ? (this.matches.length ? this.matches.length + " résultat(s)" : "Aucun résultat") : "";
  }

  jump(card, focus) {
    const pos = this.scroll.scrollTop + card.node.getBoundingClientRect().top - this.scroll.getBoundingClientRect().top - 14;
    const reduced = this.root.ownerDocument.defaultView.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.scroll.scrollTo({ top: pos, behavior: reduced ? "auto" : "smooth" });
    if (focus) card.node.focus({ preventScroll: true });
  }

  step(direction) {
    const size = this.matches.length;
    if (!size) return;
    if (this.matchIndex >= 0) this.matches[this.matchIndex].node.classList.remove("cjr-current");
    else if (direction < 0) this.matchIndex = 0;
    this.matchIndex = (this.matchIndex + direction + size) % size;
    const card = this.matches[this.matchIndex];
    card.node.classList.add("cjr-current");
    this.count.textContent = (this.matchIndex + 1) + " / " + size;
    this.jump(card, false);
  }

  destroy() {
    this.version++;
    this.root.replaceChildren();
    this.root.classList.remove("cjr");
    this.root.removeAttribute("aria-busy");
  }
}
