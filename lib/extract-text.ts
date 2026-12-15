import JSZip from "jszip";
import { extractText as extractPdfText, getDocumentProxy } from "unpdf";
import { MAX_MATERIAL_CHARS } from "./config";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

function decodeXml(text: string) {
  return text.replace(/&(?:#x([\da-f]+)|#(\d+)|(amp|lt|gt|quot|apos));/gi, (match, hex, dec, name) => {
    if (name) return ENTITIES[name.toLowerCase()];
    const code = hex ? parseInt(hex, 16) : Number(dec);
    return code <= 0x10ffff ? String.fromCodePoint(code) : match;
  });
}

async function extractPptxText(bytes: Uint8Array) {
  const zip = await JSZip.loadAsync(bytes);
  const slides = Object.keys(zip.files)
    .map((name) => ({ name, number: Number(/^ppt\/slides\/slide(\d+)\.xml$/.exec(name)?.[1]) }))
    .filter((slide) => slide.number > 0)
    .sort((a, b) => a.number - b.number);

  const texts: string[] = [];
  let length = 0;
  for (const { name } of slides) {
    if (length >= MAX_MATERIAL_CHARS) break;
    const xml = await zip.files[name].async("string");
    const paragraphs = xml.split("</a:p>").map((paragraph) =>
      [...paragraph.matchAll(/<a:t(?:\s[^>]*)?>([^<]*)<\/a:t>/g)]
        .map((match) => decodeXml(match[1]))
        .join(""),
    );
    const text = paragraphs.filter((paragraph) => paragraph.trim()).join("\n");
    texts.push(text);
    length += text.length;
  }
  return texts.join("\n\n");
}

// Tidies text and trims it to MAX_MATERIAL_CHARS.
export function cleanText(text: string) {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/[\u0000-\u0008\u000b-\u001f\u007f]/g, " ") // Postgres can't store null characters
    .replace(/[^\S\n]+/g, " ")
    .replace(/ ?\n ?/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim()
    .slice(0, MAX_MATERIAL_CHARS)
    .toWellFormed();
}

export async function extractText(bytes: Uint8Array, fileName: string) {
  if (fileName.toLowerCase().endsWith(".pptx")) return cleanText(await extractPptxText(bytes));

  const pdf = await getDocumentProxy(bytes);
  try {
    const { text } = await extractPdfText(pdf, { mergePages: false });
    return cleanText(text.join("\n\n"));
  } finally {
    await pdf.loadingTask.destroy();
  }
}
