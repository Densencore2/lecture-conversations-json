import MarkdownIt from "markdown-it";
import footnote from "markdown-it-footnote";
import { katex } from "@mdit/plugin-katex";
import hljs from "highlight.js/lib/core";
import javascript from "highlight.js/lib/languages/javascript";
import typescript from "highlight.js/lib/languages/typescript";
import python from "highlight.js/lib/languages/python";
import bash from "highlight.js/lib/languages/bash";
import json from "highlight.js/lib/languages/json";
import yaml from "highlight.js/lib/languages/yaml";

for (const [name, definition] of Object.entries({ javascript, typescript, python, bash, json, yaml })) {
  hljs.registerLanguage(name, definition);
}
hljs.registerAliases(["js"], { languageName: "javascript" });
hljs.registerAliases(["ts"], { languageName: "typescript" });
hljs.registerAliases(["py"], { languageName: "python" });
hljs.registerAliases(["sh", "shell"], { languageName: "bash" });

const md = new MarkdownIt({
  html: false,
  linkify: true,
  breaks: true,
  highlight(source, language) {
    if (!language || !hljs.getLanguage(language) || source.length > 20000) return "";
    return hljs.highlight(source, { language, ignoreIllegals: true }).value;
  }
}).use(footnote).use(katex, {
  output: "mathml",
  delimiters: "all",
  trust: false,
  throwOnError: false,
  maxExpand: 500,
  maxSize: 24
});

// Exports are documents. Load only raster images already embedded in their text.
const raster = /^data:image\/(?:gif|png|jpe?g|webp);base64,[a-z0-9+/\s=]+$/i;
md.validateLink = url => /^(?:https?:\/\/|mailto:|#[\w:.-]*$)/i.test(url) ||
  (url.length <= 2800000 && raster.test(url));
const image = md.renderer.rules.image;
md.renderer.rules.image = (tokens, index, options, env, self) => {
  const token = tokens[index];
  const src = token.attrGet("src") || "";
  if (src.length <= 2800000 && raster.test(src)) {
    token.attrSet("loading", "lazy");
    return image(tokens, index, options, env, self);
  }
  const caption = md.utils.escapeHtml(token.content || "Image liée à l’export");
  return '<span class="cjr-attachment">' + caption + '</span>';
};

export function renderText(value, docId) {
  return md.render(value, { docId });
}
