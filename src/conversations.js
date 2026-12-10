// Normalisation locale du contrat JSON du ChatGPT Exporter et des exports ChatGPT.
const USER = new Set(["user", "prompt", "question", "utilisateur", "vous", "you", "moi"]);
const ASSISTANT = new Set(["assistant", "response", "reponse", "answer", "chatgpt", "ai", "ia"]);

export function fold(value) {
  return String(value ?? "").normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

function text(value) {
  return typeof value === "string" ? value : "";
}

function readParts(value) {
  if (typeof value === "string") return { body: value, attachments: 0 };
  if (value && typeof value === "object" && !Array.isArray(value)) {
    if (typeof value.text === "string") return { body: value.text, attachments: 0 };
    value = Array.isArray(value.parts) ? value.parts : [value];
  }
  if (!Array.isArray(value)) return { body: "", attachments: 0 };
  const parts = [];
  let attachments = 0;
  for (const part of value) {
    if (typeof part === "string") parts.push(part);
    else if (typeof part?.text === "string") parts.push(part.text);
    else if (part != null) attachments++;
  }
  return { body: parts.join("\n\n"), attachments };
}

function branchMessages(mapping, current) {
  if (!current) {
    const parents = new Set(Object.values(mapping).map(node => node?.parent).filter(Boolean));
    const leaves = Object.keys(mapping).filter(key => !parents.has(key));
    if (leaves.length !== 1) throw new Error("Plusieurs branches sont présentes sans branche active indiquée.");
    current = leaves[0];
  }
  const visited = new Set();
  const messages = [];
  while (current != null) {
    if (typeof current !== "string" || visited.has(current) || !Object.hasOwn(mapping, current)) {
      throw new Error("La branche active du JSON est incomplète ou contient une boucle.");
    }
    const node = mapping[current];
    if (!node || typeof node !== "object") throw new Error("Message de branche invalide.");
    visited.add(current);
    if (node.message) messages.push(node.message);
    current = node.parent;
  }
  return messages.reverse();
}

function roleOf(entry, personalName) {
  const raw = text(entry.role) || text(entry.author?.role);
  const label = fold(raw);
  if (label === "system") return { kind: "system", label: "Système" };
  if (label === "tool" || label === "function") return { kind: "tool", label: "Outil" };
  if ((personalName && label === personalName) || USER.has(label)) {
    return { kind: "user", label: USER.has(label) ? "Vous" : raw };
  }
  if (entry.model || ASSISTANT.has(label)) {
    return { kind: "assistant", label: !raw || ASSISTANT.has(label) ? "Assistant" : raw };
  }
  return { kind: "other", label: raw || "Message" };
}

export function displayDate(value) {
  let date;
  if (typeof value === "number") {
    date = new Date(value < 1e12 ? value * 1000 : value);
  } else if (typeof value === "string" && /^\d{4}-\d\d-\d\dT/.test(value)) {
    date = new Date(value);
  } else {
    return text(value);
  }
  return Number.isNaN(date.getTime()) ? "" : new Intl.DateTimeFormat("fr-FR", {
    dateStyle: "medium", timeStyle: "short"
  }).format(date);
}

function normalize(document, fallbackTitle) {
  if (!document || typeof document !== "object") throw new Error("Structure JSON de conversation inconnue.");
  const meta = document.metadata || {};
  const history = document.mapping && typeof document.mapping === "object";
  const entries = history ? branchMessages(document.mapping, document.current_node) : document.messages;
  if (!Array.isArray(entries)) throw new Error("Aucune liste de messages n’a été trouvée dans ce JSON.");
  const personalName = fold(meta.user?.name);
  const messages = [];
  for (const entry of entries) {
    if (!entry || typeof entry !== "object") continue;
    const value = entry.say ?? entry.text ?? entry.content;
    const content = readParts(value);
    if (!content.body.trim() && !content.attachments) continue;
    const role = roleOf(entry, personalName);
    const model = text(entry.model) || text(entry.metadata?.model_slug);
    messages.push({
      ...content,
      ...role,
      model,
      date: displayDate(entry.time ?? entry.create_time ?? entry.timestamp ?? entry.date),
      searchable: fold(role.label + " " + model + " " + content.body)
    });
  }
  if (!messages.length) throw new Error("Cette conversation ne contient aucun message lisible.");
  return {
    title: text(meta.title).trim() || text(document.title).trim() || fallbackTitle,
    date: displayDate(meta.dates?.created ?? meta.dates?.updated ?? meta.dates?.exported ?? document.create_time),
    messages
  };
}

export function parseConversations(value, filename = "Conversation") {
  let data;
  try {
    data = JSON.parse(String(value).replace(/^\uFEFF/, ""));
  } catch {
    throw new Error("Le fichier ne contient pas de JSON valide.");
  }
  const fallback = filename.replace(/\.(?:chatlog|json)$/i, "") || "Conversation";
  if (Array.isArray(data)) {
    if (data.length && data.every(item => item && typeof item === "object" && ("role" in item || "say" in item))) {
      return [normalize({ messages: data }, fallback)];
    }
    if (!data.length) throw new Error("Ce fichier ne contient aucune conversation.");
    return data.map((item, index) => normalize(item, data.length === 1 ? fallback : "Conversation " + (index + 1)));
  }
  return [normalize(data, fallback)];
}
