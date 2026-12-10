import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { parseConversations } from "../src/conversations.js";
import { renderText } from "../src/markdown.js";

const fixture = await readFile(new URL("./export-exemple.chatlog", import.meta.url), "utf8");

test("reads metadata.title, say, role, time and model from the installed export format", () => {
  const [chat] = parseConversations("\uFEFF" + fixture, "export.json");
  assert.equal(chat.title, "Préparer un carnet de recherche");
  assert.equal(chat.messages.length, 4);
  assert.equal(chat.messages[0].kind, "user");
  assert.match(chat.messages[0].body, /carnet/);
  assert.equal(chat.messages[1].kind, "assistant");
  assert.equal(chat.messages[1].model, "GPT-5");
  assert.equal(chat.messages[1].date, "09/12/2026 14:31");
  assert.match(chat.messages[0].searchable, /structure/);
});

test("supports both local and multi-conversation OpenAI exports", () => {
  const mapping = {
    root: {parent: null},
    prompt: {parent: "root", message: {author: {role: "user"}, content: {parts: ["Question"]}}},
    hidden: {parent: "prompt", message: {author: {role: "assistant"}, content: {parts: ["Autre branche"]}}},
    active: {parent: "prompt", message: {author: {role: "assistant"},
      content: {parts: ["Réponse active", {type: "image_asset_pointer"}]}}}
  };
  const msgOnly = {messages: [{role: "user", text: "Exemple"}]};
  const chats = parseConversations(JSON.stringify([{title: "Historique", mapping, current_node: "active"}, msgOnly]));
  assert.deepEqual(chats[0].messages.map(entry => entry.body), ["Question", "Réponse active"]);
  assert.equal(chats[0].messages[1].attachments, 1);
  assert.equal(chats[1].title, "Conversation 2");
  assert.throws(() => parseConversations(JSON.stringify({mapping, current_node: "introuvable"})), /branche active/i);
});

test("rejects invalid and unrelated JSON", () => {
  assert.throws(() => parseConversations("JSON?"), /JSON valide/);
  assert.throws(() => parseConversations('{"name":"manifest"}'), /messages/);
});

test("renders tables, syntax, MathML and footnotes as a local document", () => {
  const fence = String.fromCharCode(96).repeat(3);
  const md = [
    "| Nom | Valeur |", "| --- | --- |", "| A | 1 |", "",
    fence + "js", "const value = 2;", fence, "",
    "Une formule $E=mc^2$ et une note[^ref].", "", "[^ref]: Note d’exemple."
  ].join("\n");
  const rendered = renderText(md, "fixture");
  for (const token of ["<table>", "hljs-keyword", "<math", "Note d’exemple."]) assert.ok(rendered.includes(token), token);
});

test("remote image requests and script URLs do not become active", () => {
  const code = renderText("<script>bad()</script>\n\n![distante](https://example.test/x.png)\n\n[bad](javascript:bad())", "unsafe");
  assert.doesNotMatch(code, /<script|<img|href="javascript:/i);
  assert.match(code, /distante/);
  assert.match(code, /&lt;script&gt;/);
});
