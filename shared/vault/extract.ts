/**
 * Pure extraction of what a note links to and is about: wikilinks, tags,
 * headings and frontmatter keys. One implementation, used by the main-process
 * VaultIndex and by the renderer, so "what counts as a tag or a link" cannot
 * drift between the index and the editor.
 *
 * A note is HTML inside a .md file (vaults created before ADR 0001) or Markdown. Every function takes the
 * raw file text; the ones that depend on the format take it too, and when it is not given they sniff it.
 * The caller that knows the vault's format should pass it: a Markdown note can start with `<`
 * (an HTML block, an autolink) without being HTML.
 */

import { extractHtmlFrontmatterComment, extractMarkdownFrontmatter } from '../markdown/frontmatter.js';
import type { NoteFormat } from './format.js';
import { aliasesFromFrontmatter } from './aliases.js';
import { fieldsFromFrontmatter, type FieldValue } from './fields.js';

export interface WikiLink {
  /** Note the link points at, without alias/heading/".md": "Folder/Note". */
  target: string;
  /** `[[Target|alias]]` */
  alias?: string;
  /** `[[Target#Heading]]` */
  heading?: string;
}

export interface Heading {
  level: number;
  text: string;
}

const ENTITIES: Record<string, string> = { '&amp;': '&', '&lt;': '<', '&gt;': '>', '&quot;': '"', '&#39;': "'", '&apos;': "'", '&nbsp;': ' ' };

export function decodeEntities(s: string): string {
  return s.replace(/&(?:amp|lt|gt|quot|apos|nbsp|#39);/g, m => ENTITIES[m] ?? m);
}

const looksLikeHtml = (s: string, format?: NoteFormat) => (format ? format === 'html' : s.trimStart().startsWith('<'));

/** Body of a note with its frontmatter (either flavour) removed. */
function bodyAndFrontmatter(raw: string, format?: NoteFormat): { body: string; frontmatter: string | null } {
  if (looksLikeHtml(raw, format)) {
    const { body, frontmatter } = extractHtmlFrontmatterComment(raw);
    return { body, frontmatter };
  }
  const { body, frontmatter } = extractMarkdownFrontmatter(raw);
  return { body, frontmatter };
}

/** The note's text without its frontmatter, as stored (Markdown stays Markdown, HTML stays HTML). */
export function noteBody(raw: string, format?: NoteFormat): string {
  return bodyAndFrontmatter(raw, format).body;
}

const WIKILINK_RE = /\[\[([^\]\n]+)\]\]/g;

/**
 * Every `[[...]]` in the note, in order, duplicates kept (callers that only need
 * the set of targets dedupe; a rewrite needs every occurrence).
 */
export function parseWikilinks(raw: string): WikiLink[] {
  const out: WikiLink[] = [];
  for (const m of raw.matchAll(WIKILINK_RE)) {
    const inner = decodeEntities(m[1]);
    const pipe = inner.indexOf('|');
    const head = (pipe === -1 ? inner : inner.slice(0, pipe)).trim();
    const alias = pipe === -1 ? undefined : inner.slice(pipe + 1).trim() || undefined;
    const hash = head.indexOf('#');
    const target = (hash === -1 ? head : head.slice(0, hash)).trim().replace(/\.md$/i, '');
    const heading = hash === -1 ? undefined : head.slice(hash + 1).trim() || undefined;
    if (!target) continue; // "[[#Heading]]" and "[[ ]]" point at no other note
    out.push({ target, ...(alias ? { alias } : {}), ...(heading ? { heading } : {}) });
  }
  return out;
}

/** Distinct link targets, in order of first appearance. */
export function linkTargets(raw: string): string[] {
  return [...new Set(parseWikilinks(raw).map(l => l.target))];
}

const FENCE = /^[ \t]{0,3}(`{3,}|~{3,})/;

/** A line with its inline code spans (`a`, ``a ` b``) blanked: a backtick run is closed only by a run of the same length. */
function withoutCodeSpans(line: string): string {
  let out = '';
  let at = 0;
  for (let i = 0; i < line.length;) {
    if (line[i] !== '`') { i++; continue; }
    let run = 1;
    while (line[i + run] === '`') run++;
    let close = -1;
    for (let j = i + run; j < line.length;) {
      if (line[j] !== '`') { j++; continue; }
      let other = 1;
      while (line[j + other] === '`') other++;
      if (other === run) { close = j; break; }
      j += other;
    }
    if (close === -1) { i += run; continue; } // an unclosed run is literal text
    // Not a space: a span glued to a word (a`x`#b) must not give the "#b" after it a start of its own.
    out += `${line.slice(at, i)}\u0000`;
    i = at = close + run;
  }
  return out + line.slice(at);
}

/**
 * Markdown text with its code removed: the lines of a fenced block (closed as shared/tasks/parse.ts closes one: the same
 * character, at least as long, nothing but spaces after it) become empty, and each inline code span becomes one NUL.
 */
function withoutMarkdownCode(markdown: string): string {
  let fence: { char: string; length: number } | null = null;
  return markdown.split('\n').map(line => {
    const fenced = FENCE.exec(line);
    if (fenced) {
      const char = fenced[1][0];
      const length = fenced[1].length;
      if (fence === null) fence = { char, length };
      else if (char === fence.char && length >= fence.length && /^[ \t]*\r?$/.test(line.slice(fenced[0].length))) fence = null;
      return '';
    }
    return fence === null ? withoutCodeSpans(line) : '';
  }).join('\n');
}

/**
 * #tags, lowercased and distinct. A tag starts at the beginning of the text or
 * right after whitespace (as task tags do), so a URL anchor ("...guide#install")
 * or a glued-on hash ("issue#42") is not one. One optional namespace segment is
 * allowed (#project/aurora); a second slash is not part of the tag. HTML tags
 * and character references (`&#39;` is not the tag "#39") are ignored. In a Markdown note, code is not searched:
 * `#include` in a fenced block or `#fff` in an inline code span is not a tag.
 */
export function extractTags(content: string, format?: NoteFormat): string[] {
  // A Markdown note's YAML frontmatter is data, not text ("# a comment" in it is not a tag).
  const body = format === 'markdown' ? extractMarkdownFrontmatter(content).body : content;
  const searched = looksLikeHtml(content, format) ? body : withoutMarkdownCode(body);
  // A link's "#Heading" anchor ([[Note#Setup]]) is not a tag, so links are dropped first.
  const text = searched
    .replace(/\[\[[^\]\n]*\]\]/g, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#?\w+;/g, m => (m in ENTITIES ? ENTITIES[m] : ' '));
  // A capturing group per tag: with the g flag match() returns whole matches, so matchAll.
  const TAG = /(?:^|\s)(#[\p{L}\p{M}\p{N}_-]+(?:\/[\p{L}\p{M}\p{N}_-]+)?)/gu;
  const matches = [...text.matchAll(TAG)].map(m => m[1]);
  return [...new Set(matches.map(t => t.toLowerCase()))];
}

const stripTags = (s: string) => decodeEntities(s.replace(/<[^>]+>/g, '')).replace(/\s+/g, ' ').trim();

/** Headings in document order: <h1>-<h6> for HTML notes, `#`-lines (outside code fences) for Markdown. */
export function extractHeadings(raw: string, format?: NoteFormat): Heading[] {
  const { body } = bodyAndFrontmatter(raw, format);
  const out: Heading[] = [];
  if (looksLikeHtml(raw, format)) {
    for (const m of body.matchAll(/<h([1-6])\b[^>]*>([\s\S]*?)<\/h\1>/gi)) {
      const text = stripTags(m[2]);
      if (text) out.push({ level: Number(m[1]), text });
    }
    return out;
  }
  let fenced = false;
  for (const line of body.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) { fenced = !fenced; continue; }
    if (fenced) continue;
    const m = /^(#{1,6})\s+(.+?)\s*#*\s*$/.exec(line);
    if (m) out.push({ level: m[1].length, text: m[2].trim() });
  }
  return out;
}

/** Top-level keys of the note's YAML frontmatter, if any. */
export function extractFrontmatterKeys(raw: string, format?: NoteFormat): string[] {
  const { frontmatter } = bodyAndFrontmatter(raw, format);
  if (!frontmatter) return [];
  const keys: string[] = [];
  for (const line of frontmatter.split('\n')) {
    const m = /^([A-Za-z0-9_][A-Za-z0-9_-]*)\s*:/.exec(line);
    if (m && !keys.includes(m[1])) keys.push(m[1]);
  }
  return keys;
}

/** Does a link target point at this note? Case-insensitive, with or without ".md". */
export function linkPointsAt(target: string, noteName: string): boolean {
  const norm = (s: string) => s.replace(/\.md$/i, '').toLowerCase();
  return norm(target) === norm(noteName);
}

/** The note's frontmatter as typed fields (see fields.ts), the rows of a view. */
export function extractFields(raw: string, format?: NoteFormat): Record<string, FieldValue> {
  return fieldsFromFrontmatter(bodyAndFrontmatter(raw, format).frontmatter);
}

/** The note's aliases (frontmatter `aliases:`), the other names `[[links]]` and Quick Open know it by. */
export function extractAliases(raw: string, format?: NoteFormat): string[] {
  return aliasesFromFrontmatter(bodyAndFrontmatter(raw, format).frontmatter);
}
