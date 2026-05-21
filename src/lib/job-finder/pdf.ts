import type { TailoredCoverLetterDraft, TailoredResumeDraft } from "@/lib/types";

function escapePdfText(value: string) {
  return value.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
}

function wrapText(lines: string[], width = 92) {
  const wrapped: string[] = [];
  for (const line of lines) {
    const words = line.split(/\s+/).filter(Boolean);
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (next.length > width) {
        if (current) wrapped.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) wrapped.push(current);
    if (line.trim() === "") wrapped.push("");
  }
  return wrapped;
}

function buildPdf(title: string, sections: string[]) {
  const lines = wrapText([title, "", ...sections]);
  let stream = "BT\n/F1 11 Tf\n14 TL\n50 760 Td\n";
  lines.forEach((line, index) => {
    if (index === 0) {
      stream += `(${escapePdfText(line)}) Tj\n`;
      return;
    }
    stream += "0 -14 Td\n";
    if (line) {
      stream += `(${escapePdfText(line)}) Tj\n`;
    }
  });
  stream += "ET";

  const objects = [
    "1 0 obj << /Type /Catalog /Pages 2 0 R >> endobj",
    "2 0 obj << /Type /Pages /Kids [3 0 R] /Count 1 >> endobj",
    "3 0 obj << /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >> endobj",
    "4 0 obj << /Type /Font /Subtype /Type1 /BaseFont /Helvetica >> endobj",
    `5 0 obj << /Length ${Buffer.byteLength(stream, "utf8")} >> stream\n${stream}\nendstream endobj`,
  ];

  let pdf = "%PDF-1.4\n";
  const offsets: number[] = [];
  for (const object of objects) {
    offsets.push(Buffer.byteLength(pdf, "utf8"));
    pdf += `${object}\n`;
  }
  const xrefStart = Buffer.byteLength(pdf, "utf8");
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) {
    pdf += `${offset.toString().padStart(10, "0")} 00000 n \n`;
  }
  pdf += `trailer << /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`;
  return Buffer.from(pdf, "utf8");
}

export function renderResumePdf(draft: TailoredResumeDraft) {
  return buildPdf(`${draft.headline}`, [
    draft.summary,
    "",
    "Selected bullets",
    ...draft.bullets.map((bullet) => `- ${bullet.rewrite}`),
    "",
    `Skills: ${draft.skills.join(", ")}`,
  ]);
}

export function renderCoverLetterPdf(draft: TailoredCoverLetterDraft) {
  return buildPdf("Tailored Cover Letter", [
    draft.greeting,
    "",
    draft.opening,
    "",
    ...draft.body,
    "",
    draft.closing,
  ]);
}
