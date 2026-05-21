import { execSync } from "node:child_process";
import {
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";

const repoRoot = process.cwd();
const tempDir = mkdtempSync(path.join(tmpdir(), "ui-primitives-verify-"));
const outputFile = path.join(tempDir, "tailwind-output.css");
const tailwindBin =
  process.platform === "win32"
    ? path.join(repoRoot, "node_modules", ".bin", "tailwindcss.cmd")
    : path.join(repoRoot, "node_modules", ".bin", "tailwindcss");

const sourceRoots = [
  path.join(repoRoot, "src", "components", "ui"),
  path.join(repoRoot, "src", "app", "globals.css"),
];

const bannedPatterns = [
  "outline-hidden",
  "field-sizing-content",
  "origin-(--",
  "max-h-(--",
  "w-(--",
  "rounded-4xl",
];

const requiredCssSnippets = [
  ".bg-card",
  ".text-card-foreground",
  ".bg-popover",
  ".text-popover-foreground",
  ".border-input",
  ".ring-ring\\/50",
  ".data-\\[open\\]\\:animate-in[data-open]",
  ".data-\\[open\\]\\:fade-in-0[data-open]",
  ".data-\\[open\\]\\:zoom-in-95[data-open]",
  ".data-\\[side\\=bottom\\]\\:slide-in-from-top-2[data-side=\"bottom\"]",
];

function collectFiles(root) {
  const files = [];

  function visit(currentPath) {
    const stats = statSync(currentPath);
    if (stats.isDirectory()) {
      for (const child of readdirSync(currentPath)) {
        visit(path.join(currentPath, child));
      }
      return;
    }

    files.push(currentPath);
  }

  visit(root);
  return files;
}

const sourceFiles = sourceRoots.flatMap((rootPath) => collectFiles(rootPath));
const bannedHits = [];

for (const filePath of sourceFiles) {
  const content = readFileSync(filePath, "utf8");
  for (const pattern of bannedPatterns) {
    if (content.includes(pattern)) {
      bannedHits.push(`${path.relative(repoRoot, filePath)} -> ${pattern}`);
    }
  }
}

if (bannedHits.length > 0) {
  console.error("Found banned Tailwind 4-only syntax:");
  for (const hit of bannedHits) {
    console.error(`- ${hit}`);
  }
  process.exit(1);
}

execSync(
  `"${tailwindBin}" -i "${path.join(repoRoot, "src", "app", "globals.css")}" -o "${outputFile}" --content "src/components/ui/**/*.{ts,tsx},src/app/**/*.{ts,tsx},tests/**/*.{ts,tsx}"`,
  {
    cwd: repoRoot,
    stdio: "pipe",
  }
);

const compiledCss = readFileSync(outputFile, "utf8");
const missingCss = requiredCssSnippets.filter(
  (snippet) => !compiledCss.includes(snippet)
);

rmSync(tempDir, { recursive: true, force: true });

if (missingCss.length > 0) {
  console.error("Compiled Tailwind output is missing required utilities:");
  for (const snippet of missingCss) {
    console.error(`- ${snippet}`);
  }
  process.exit(1);
}

process.stdout.write("UI primitive verification passed.\n");
