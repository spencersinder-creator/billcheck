import { PDFDocument, StandardFonts, rgb } from "pdf-lib";

/** Renders a plain letter to a US-letter PDF with simple word wrapping. */
export async function letterToPdf(body: string, opts: { draft?: boolean } = {}): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  doc.setTitle("Letter");
  doc.setProducer("BillCheck");
  const font = await doc.embedFont(StandardFonts.TimesRoman);
  const size = 11.5;
  const lineHeight = 15;
  const margin = 72;
  const width = 612;
  const height = 792;
  const maxWidth = width - margin * 2;

  // pdf-lib standard fonts only cover WinAnsi; replace anything else.
  const clean = (s: string) =>
    s
      .replace(/[‘’]/g, "'")
      .replace(/[“”]/g, '"')
      .replace(/[–—]/g, "-")
      .replace(/[^\x09\x0A\x0D\x20-\x7E\xA0-\xFF]/g, "");

  const lines: string[] = [];
  for (const para of clean(body).split("\n")) {
    if (para.trim() === "") {
      lines.push("");
      continue;
    }
    const indent = para.match(/^(\s*-\s+)/)?.[1] ?? "";
    let line = "";
    for (const word of para.split(/\s+/)) {
      const test = line ? `${line} ${word}` : word;
      if (font.widthOfTextAtSize(test, size) > maxWidth && line) {
        lines.push(line);
        line = (indent ? "  " : "") + word;
      } else line = test;
    }
    lines.push(line);
  }

  let page = doc.addPage([width, height]);
  let y = height - margin;
  const newPage = () => {
    page = doc.addPage([width, height]);
    y = height - margin;
  };
  for (const l of lines) {
    if (y < margin) newPage();
    if (l) page.drawText(l, { x: margin, y, size, font, color: rgb(0, 0, 0) });
    y -= lineHeight;
  }
  if (opts.draft) {
    for (const p of doc.getPages()) {
      p.drawText("DRAFT PREVIEW", { x: 140, y: 400, size: 60, font, color: rgb(0.85, 0.85, 0.85), opacity: 0.5 });
    }
  }
  return doc.save();
}
