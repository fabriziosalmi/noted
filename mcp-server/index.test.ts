// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';
import * as fs from 'node:fs';
import * as path from 'node:path';
import * as os from 'node:os';
import { Server } from '@modelcontextprotocol/sdk/server/index.js';
import { readAgentMetadata } from '../shared/agent/index';

// These tests run on a pretend file system; the journal has its own tests on a real one (journal.test.ts, agent-journal.test.ts).
vi.mock('../shared/vault/journalFile.js', () => ({ appendEntry: vi.fn(() => ({})) }));

const mockFiles = new Map<string, { content: string; mtime: Date; size: number }>();

vi.mock('node:fs', async (importOriginal) => {
  const actual = (await importOriginal()) as any;
  return {
    ...actual,
    existsSync: (p: fs.PathLike) => {
      const strPath = String(p).replace(/\/$/, '');
      if (strPath.endsWith('symfolder/note.md')) return false;
      if (strPath.endsWith('symfolder')) return true;
      if (mockFiles.has(strPath)) return true;
      if (strPath === '/mockdir') return true;
      for (const key of mockFiles.keys()) {
        if (key.startsWith(strPath + '/')) return true;
      }
      return actual.existsSync(p);
    },
    realpathSync: (p: fs.PathLike, _options?: any) => {
      const strPath = String(p);
      if (strPath.endsWith('symfolder')) {
        return '/etc'; // Escape route!
      }
      return strPath;
    },
    readdirSync: (p: fs.PathLike, options?: any) => {
      const strPath = String(p);
      if (strPath.includes('mockdir')) {
        // Return files and folders for listAllNotes
        const entries: any[] = [];
        for (const [key] of mockFiles.entries()) {
          if (key.startsWith(strPath)) {
            const rel = key.slice(strPath.length).replace(/^\//, '');
            if (rel && !rel.includes('/')) {
              entries.push({
                isFile: () => true,
                isDirectory: () => false,
                name: rel,
              });
            } else if (rel && rel.includes('/')) {
              const subfolder = rel.split('/')[0];
              if (!entries.some(e => e.name === subfolder)) {
                entries.push({
                  isFile: () => false,
                  isDirectory: () => true,
                  name: subfolder,
                });
              }
            }
          }
        }
        if (options && options.withFileTypes) {
          return entries;
        }
        return entries.map(e => e.name);
      }
      return actual.readdirSync(p, options);
    },
    readFileSync: (p: fs.PathLike, encoding?: any) => {
      const strPath = String(p);
      if (mockFiles.has(strPath)) {
        return mockFiles.get(strPath)!.content;
      }
      return actual.readFileSync(p, encoding);
    },
    writeFileSync: (p: fs.PathLike, content: any, _options?: any) => {
      const strPath = String(p);
      const cleanPath = strPath.replace(/\.[a-f0-9]+\.tmp$/, '');
      mockFiles.set(cleanPath, {
        content: String(content),
        mtime: new Date(),
        size: Buffer.byteLength(String(content), 'utf8'),
      });
    },
    statSync: (p: fs.PathLike) => {
      const strPath = String(p);
      if (mockFiles.has(strPath)) {
        return {
          mtime: mockFiles.get(strPath)!.mtime,
          size: mockFiles.get(strPath)!.size,
        };
      }
      return actual.statSync(p);
    },
    unlinkSync: (p: fs.PathLike) => {
      const strPath = String(p);
      if (mockFiles.has(strPath)) {
        mockFiles.delete(strPath);
        return;
      }
      return actual.unlinkSync(p);
    },
    mkdirSync: vi.fn(),
    renameSync: (from: fs.PathLike, to: fs.PathLike) => {
      const strFrom = String(from);
      const strTo = String(to);
      const item = mockFiles.get(strFrom);
      if (item) {
        mockFiles.set(strTo, item);
        mockFiles.delete(strFrom);
      }
    },
  };
});

let sseTransportInstances: any[] = [];

vi.mock('@modelcontextprotocol/sdk/server/sse.js', () => {
  return {
    SSEServerTransport: class SSEServerTransport {
      sessionId = 'mock-session-id';
      onclose?: () => void;
      handlePostMessage = vi.fn();
      constructor() {
        sseTransportInstances.push(this);
      }
    },
  };
});

const mockHttpServer = {
  listen: vi.fn((port, host, cb) => {
    if (cb) cb();
    return mockHttpServer;
  }),
};
let httpHandler: any = null;

vi.mock('node:http', () => {
  return {
    createServer: vi.fn((handler) => {
      httpHandler = handler;
      return mockHttpServer;
    }),
  };
});

process.argv.push('--notes-dir=/mockdir');

const {
  validateNoteName,
  validateFolderName,
  safeNotePath,
  markdownToHtml,
  stripUnsafeHtml,
  toHtml,
  htmlToText,
  handleListNotes,
  handleReadNote,
  handleCreateNote,
  handleUpdateNote,
  handleSearchNotes,
  handleDeleteNote,
  handleRestoreNote,
  handleListTrash,
  __resetSearchIndex,
  handleCreateAgentWorkflow,
  handleAppendAgentEvent,
  handleAdvanceAgentState,
  handleApproveAgentGate,
  handleRejectAgentGate,
  buildAgentWorkflowFiles,
  getArgValue,
  excerpt,
  main,
  resolveNotesDir,
  defaultNotesDirCandidates,
  formatLocal,
  taskListsToTiptap,
} = await import('./index');

describe('MCP note writes', () => {
  it('flush the bytes to disk before renaming them into place', async () => {
    const fsModule = await import('node:fs');
    const writes = vi.spyOn(fsModule, 'writeFileSync');
    await handleCreateNote({ name: 'Durable.md', content: 'kept after a power cut' });
    const tmpWrite = writes.mock.calls.find(c => String(c[0]).includes('Durable.md') && String(c[0]).endsWith('.tmp'));
    expect(tmpWrite?.[2]).toMatchObject({ flush: true });
    writes.mockRestore();
  });
});

describe('MCP taskListsToTiptap', () => {
  it('rewrites a tight GFM task list into TipTap taskList markup', () => {
    const html = markdownToHtml('- [x] done\n- [ ] todo');
    expect(html).toContain('<ul data-type="taskList">');
    expect(html).toContain('data-type="taskItem" data-checked="true"');
    expect(html).toContain('data-type="taskItem" data-checked="false"');
    expect(html).toContain('<input type="checkbox" checked>');
    // The inert, disabled checkbox that marked emits must be gone.
    expect(html).not.toContain('disabled');
  });

  it('handles loose task lists (items wrapped in <p>)', () => {
    const html = markdownToHtml('- [x] a\n\n- [ ] b');
    expect(html).toContain('<ul data-type="taskList">');
    expect((html.match(/data-type="taskItem"/g) ?? []).length).toBe(2);
  });

  it('leaves a plain bullet list untouched', () => {
    const html = markdownToHtml('- one\n- two');
    expect(html).not.toContain('taskList');
    expect(html).not.toContain('taskItem');
  });

  it('preserves item text', () => {
    expect(taskListsToTiptap('<ul>\n<li><input disabled="" type="checkbox"> Buy milk</li>\n</ul>'))
      .toContain('<p>Buy milk</p>');
  });
});

describe('MCP formatLocal', () => {
  it('renders the local calendar date, not the UTC one', () => {
    // 2026-07-23T22:36:10Z is already the 24th in any timezone east of UTC.
    const d = new Date('2026-07-23T22:36:10Z');
    const expected = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    expect(formatLocal(d)).toBe(expected);
  });

  it('renders local wall-clock time when asked for it', () => {
    const d = new Date('2026-07-23T22:36:10Z');
    expect(formatLocal(d, true)).toBe(
      `${formatLocal(d)} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}:10`
    );
  });

  it('pads single-digit months, days and times', () => {
    const d = new Date(2026, 0, 5, 7, 8, 9); // local by construction
    expect(formatLocal(d, true)).toBe('2026-01-05 07:08:09');
  });
});

describe('MCP validateNoteName', () => {
  it('accepts valid markdown filenames and single subfolder notes', () => {
    expect(() => validateNoteName('nota.md')).not.toThrow();
    expect(() => validateNoteName('Nuova Nota.md')).not.toThrow();
    expect(() => validateNoteName('my-note_1.md')).not.toThrow();
    expect(() => validateNoteName('note (copy).md')).not.toThrow();
    expect(() => validateNoteName('Lavoro/sprint.md')).not.toThrow();
    expect(() => validateNoteName('Café.md')).not.toThrow();
    expect(() => validateNoteName('venerdì.md')).not.toThrow();
    expect(() => validateNoteName('folder/[test] note.md')).not.toThrow();
    expect(() => validateNoteName("note's copy.md")).not.toThrow();
    expect(() => validateNoteName("note, copy.md")).not.toThrow();
    expect(() => validateNoteName("📝 Nota.md")).not.toThrow();
    expect(() => validateNoteName("Lavoro/sprint#.md")).not.toThrow();
    expect(() => validateNoteName("Idea & Draft.md")).not.toThrow();
    expect(() => validateNoteName("Lavoro + Progetti.md")).not.toThrow();
  });

  it('rejects invalid types and empty strings', () => {
    expect(() => validateNoteName(null)).toThrow('Note name must be a non-empty string');
    expect(() => validateNoteName(undefined)).toThrow('Note name must be a non-empty string');
    expect(() => validateNoteName(42)).toThrow('Note name must be a non-empty string');
    expect(() => validateNoteName('')).toThrow('Note name must be a non-empty string');
    expect(() => validateNoteName('   ')).toThrow('Note name must be a non-empty string');
  });

  it('rejects path traversal and absolute paths', () => {
    expect(() => validateNoteName('../nota.md')).toThrow('Path traversal');
    expect(() => validateNoteName('../../secret.md')).toThrow('Path traversal');
    expect(() => validateNoteName('a/../b.md')).toThrow('Path traversal');
    expect(() => validateNoteName('/etc/passwd.md')).toThrow('Absolute paths');
  });

  it('accepts notes in nested folders, up to a limit, and never under a hidden folder', () => {
    expect(() => validateNoteName('dir1/dir2/note.md')).not.toThrow();
    expect(() => validateNoteName('a/b/c/d/e/f/note.md')).not.toThrow();
    expect(() => validateNoteName('d/'.repeat(17) + 'note.md')).toThrow('at most 16 levels');
    for (const hidden of ['.noted/trash/2026/x.md', 'dir/.git/x.md', '.obsidian/x.md']) {
      expect(() => validateNoteName(hidden), hidden).toThrow('Hidden names');
    }
  });

  it('rejects filenames without .md extension', () => {
    expect(() => validateNoteName('nota.txt')).toThrow('.md extension');
    expect(() => validateNoteName('nota')).toThrow('.md extension');
  });

  it('rejects segment names with forbidden characters', () => {
    expect(() => validateNoteName('nota;rm.md')).toThrow('contains reserved characters');
    expect(() => validateNoteName('nota|cat.md')).toThrow('contains reserved characters');
    expect(() => validateNoteName('nota`whoami`.md')).toThrow('contains reserved characters');
    expect(() => validateNoteName('nota$var.md')).toThrow('contains reserved characters');
  });
});

describe('MCP markdownToHtml (escaping and inline elements)', () => {
  it('escapes &, <, > in paragraphs', () => {
    const md = 'Comparison: A < B & B > C';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<p>Comparison: A &lt; B &amp; B &gt; C</p>');
  });

  it('escapes and formats inline code segments', () => {
    const md = 'This is inline code: `x < y & z`';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<p>This is inline code: <code>x &lt; y &amp; z</code></p>');
  });

  it('avoids parsing markdown tags inside inline code', () => {
    const md = 'Code like `**not bold**` or `_not italic_`';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<p>Code like <code>**not bold**</code> or <code>_not italic_</code></p>');
  });

  it('escapes and formats fenced code blocks', () => {
    const md = '```typescript\nconst x = 1 < 2 && 2 > 1;\n```';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<pre><code class="language-typescript">const x = 1 &lt; 2 &amp;&amp; 2 &gt; 1;\n</code></pre>');
  });

  it('renders inline formatting correctly', () => {
    const md = 'This is **bold**, __also bold__, *italic*, _also italic_, and [link](http://x.com?a=1&b=2)';
    const html = markdownToHtml(md);
    expect(html).toContain('<strong>bold</strong>');
    expect(html).toContain('<strong>also bold</strong>');
    expect(html).toContain('<em>italic</em>');
    expect(html).toContain('<em>also italic</em>');
    // marked >= 18.1 escapes `&` in href (markedjs/marked#4053); the attribute
    // value a browser or DOMParser reads back is still http://x.com?a=1&b=2.
    expect(html).toContain('<a href="http://x.com?a=1&amp;b=2">link</a>');
  });

  it('renders GFM pipe tables correctly', () => {
    const md = '| Col A | Col B |\n|---|---|\n| Val A | Val B |';
    const html = markdownToHtml(md);
    expect(html).toContain('<table>');
    expect(html).toContain('<thead>');
    expect(html).toContain('<th>Col A</th>');
    expect(html).toContain('<td>Val A</td>');
  });
});

describe('MCP markdownToHtml (Lists)', () => {
  it('renders simple unordered lists', () => {
    const md = '- Item 1\n- Item 2';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<ul>\n<li>Item 1</li>\n<li>Item 2</li>\n</ul>');
  });

  it('renders simple ordered lists', () => {
    const md = '1. Item 1\n2. Item 2';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<ol>\n<li>Item 1</li>\n<li>Item 2</li>\n</ol>');
  });

  it('renders nested unordered lists', () => {
    const md = '- Item 1\n  - Subitem 1.1\n  - Subitem 1.2\n- Item 2';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<ul>\n<li>Item 1<ul>\n<li>Subitem 1.1</li>\n<li>Subitem 1.2</li>\n</ul>\n</li>\n<li>Item 2</li>\n</ul>');
  });

  it('renders nested ordered lists within unordered lists', () => {
    const md = '- Item 1\n  1. Ordered A\n  2. Ordered B';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<ul>\n<li>Item 1<ol>\n<li>Ordered A</li>\n<li>Ordered B</li>\n</ol>\n</li>\n</ul>');
  });

  it('correctly handles list transitions', () => {
    const md = '- Bullet\n1. Number';
    const html = markdownToHtml(md);
    expect(html.trim()).toBe('<ul>\n<li>Bullet</li>\n</ul>\n<ol>\n<li>Number</li>\n</ol>');
  });
});

describe('MCP htmlToText', () => {
  it('converts basic formatting back to plaintext', () => {
    const html = '<h1>Title</h1><p>Paragraph with <br> break and <strong>bold</strong> text</p>';
    const text = htmlToText(html);
    expect(text).toBe('Title\nParagraph with \n break and bold text');
  });

  it('unescapes HTML entities', () => {
    const html = '<p>A &lt; B &amp; B &gt; C &quot;quoted&quot; &#39;single&#39;</p>';
    const text = htmlToText(html);
    expect(text).toBe("A < B & B > C \"quoted\" 'single'");
  });
});

describe('MCP stripUnsafeHtml', () => {
  it('removes scripts, iframes, objects, embeds, event handlers', () => {
    const dirty = '<div>Safe</div><script>alert(1)</script><iframe src="xyz"></iframe><img src="x" onerror="bad()">';
    const clean = stripUnsafeHtml(dirty);
    expect(clean).toBe('<div>Safe</div><img src="x">');
  });
  it('decodes numeric HTML entities before filtering to catch obfuscated payloads', () => {
    const obfuscated = '&#x3C;script&#x3E;alert(1)&#x3C;/script&#x3E;';
    const clean = stripUnsafeHtml(obfuscated);
    expect(clean).toBe(obfuscated);
  });

  it('decodes decimal HTML entities before filtering', () => {
    const obfuscated = '&#60;script&#62;alert(1)&#x3C;/script&#x3E;';
    const clean = stripUnsafeHtml(obfuscated);
    expect(clean).toBe(obfuscated);
  });
});

describe('MCP toHtml', () => {
  it('converts markdown to safe html', () => {
    const md = 'This is **bold** and <script>alert(1)</script>';
    const html = toHtml(md);
    expect(html.trim()).toBe('<p>This is <strong>bold</strong> and </p>');
  });

  it('passes through safe HTML as-is', () => {
    const raw = '<p>Already HTML</p>';
    const html = toHtml(raw);
    expect(html).toBe('<p>Already HTML</p>');
  });

  it('sanitizes unsafe HTML passed as HTML', () => {
    const raw = '<div>Hello</div><script>alert(1)</script>';
    const html = toHtml(raw);
    expect(html).toBe('<div>Hello</div>');
  });
});

describe('MCP validateFolderName', () => {
  it('accepts valid folder names', () => {
    expect(() => validateFolderName('Lavoro')).not.toThrow();
    expect(() => validateFolderName('Sprint 2026')).not.toThrow();
    expect(() => validateFolderName('Progetti (2026)')).not.toThrow();
    expect(() => validateFolderName('my-notes_1')).not.toThrow();
    expect(() => validateFolderName('Café')).not.toThrow();
    expect(() => validateFolderName('[Progetti]')).not.toThrow();
    expect(() => validateFolderName("L'ufficio")).not.toThrow();
    expect(() => validateFolderName("Progetti, Idee")).not.toThrow();
    expect(() => validateFolderName("📝 Folder")).not.toThrow();
    expect(() => validateFolderName("Folder & Co.")).not.toThrow();
    expect(() => validateFolderName("Lavoro + Personale")).not.toThrow();
    expect(() => validateFolderName("tag #urgent")).not.toThrow();
  });

  it('rejects invalid types and empty strings', () => {
    expect(() => validateFolderName(null)).toThrow('Folder name must be a non-empty string');
    expect(() => validateFolderName(undefined)).toThrow('Folder name must be a non-empty string');
    expect(() => validateFolderName('')).toThrow('Folder name must be a non-empty string');
    expect(() => validateFolderName('   ')).toThrow('Folder name must be a non-empty string');
  });

  it('rejects folder names with traversal or slashes', () => {
    expect(() => validateFolderName('..')).toThrow('not contain ".."');
    expect(() => validateFolderName('a/b')).toThrow('not contain ".."');
    expect(() => validateFolderName('a\\b')).toThrow('not contain ".."');
  });

  it('still rejects a name starting with ".." but allows ".." inside a name', () => {
    // Regression: "Q1..Q2" / "v1..v2" are legitimate folder names; only a leading ".." can climb out.
    expect(() => validateFolderName('Q1..Q2')).not.toThrow();
    expect(() => validateFolderName('v1..v2')).not.toThrow();
    expect(() => validateFolderName('..Q2')).toThrow('not contain ".."');
    expect(() => validateFolderName('..')).toThrow('not contain ".."');
  });

  it('rejects invalid characters', () => {
    expect(() => validateFolderName('Lavoro;')).toThrow('invalid characters');
    expect(() => validateFolderName('Lavoro$')).toThrow('invalid characters');
  });
});

describe('MCP stripUnsafeHtml (Draconian Bypasses)', () => {
  it('strips unclosed script and iframe tags', () => {
    expect(stripUnsafeHtml('<script src="bad.js"')).toBe('');
    expect(stripUnsafeHtml('<script src="bad.js">alert(1)')).toBe('');
    expect(stripUnsafeHtml('<iframe src="evil.com"')).toBe('');
  });

  it('strips inline event handlers with slash separators or no whitespace', () => {
    expect(stripUnsafeHtml('<body/onload=alert(1)>')).toBe('');
    expect(stripUnsafeHtml('<img/onerror="alert(1)">')).toBe('<img>');
    expect(stripUnsafeHtml('<p onclick=alert(1)>Click</p>')).toBe('<p>Click</p>');
  });

  it('strips obfuscated javascript and vbscript protocols', () => {
    expect(stripUnsafeHtml('<a href="java\tscript:alert(1)">Link</a>')).toBe('<a>Link</a>');
    expect(stripUnsafeHtml('<a href="j\na\r\x00v\tascript:alert(1)">Link</a>')).toBe('<a>Link</a>');
    expect(stripUnsafeHtml('<a href="java&Tab;script&colon;alert(1)">Link</a>')).toBe('<a>Link</a>');
    expect(stripUnsafeHtml('<a href="vb\tscript:alert(1)">Link</a>')).toBe('<a>Link</a>');
  });

  it('handles recursive entity obfuscation', () => {
    const nested = '&amp;#x3C;script&amp;#x3E;alert(1)&amp;#x3C;/script&amp;#x3E;';
    expect(stripUnsafeHtml(nested)).toBe(nested);
  });
});

describe('MCP Tool Handlers', () => {
  beforeEach(() => {
    mockFiles.clear();
    __resetSearchIndex();
  });

  describe('handleListNotes', () => {
    it('returns empty notes message if directory does not have notes', async () => {
      const res = await handleListNotes({});
      expect(res.content[0].text).toContain('No notes found.');
    });

    it('returns list of notes sorted by mtime', async () => {
      mockFiles.set('/mockdir/note1.md', {
        content: 'Content 1',
        mtime: new Date('2026-01-01T10:00:00Z'),
        size: 100
      });
      mockFiles.set('/mockdir/note2.md', {
        content: 'Content 2',
        mtime: new Date('2026-01-02T10:00:00Z'),
        size: 200
      });
      
      const res = await handleListNotes({});
      expect(res.content[0].text).toContain('2 notes');
      expect(res.content[0].text).toContain('note2.md  [0.2 KB, 2026-01-02]');
      expect(res.content[0].text).toContain('note1.md  [0.1 KB, 2026-01-01]');
    });

    it('filters by folder name', async () => {
      mockFiles.set('/mockdir/note1.md', {
        content: 'Content 1',
        mtime: new Date(),
        size: 100
      });
      mockFiles.set('/mockdir/Lavoro/note2.md', {
        content: 'Content 2',
        mtime: new Date(),
        size: 200
      });

      const res = await handleListNotes({ folder: 'Lavoro' });
      expect(res.content[0].text).toContain('1 note in "Lavoro"');
      expect(res.content[0].text).toContain('Lavoro/note2.md');
      expect(res.content[0].text).not.toContain('note1.md');
    });

    it('skips malformed note names when listing', async () => {
      mockFiles.set('/mockdir/good.md', {
        content: 'Content 1',
        mtime: new Date(),
        size: 100
      });
      mockFiles.set('/mockdir/bad;name.md', {
        content: 'Content 2',
        mtime: new Date(),
        size: 100
      });

      const res = await handleListNotes({});
      expect(res.content[0].text).toContain('1 note');
      expect(res.content[0].text).toContain('good.md');
      expect(res.content[0].text).not.toContain('bad;name.md');
    });

    it('returns folder empty message if folder has no notes', async () => {
      const res = await handleListNotes({ folder: 'EmptyFolder' });
      expect(res.content[0].text).toContain('No notes found in folder "EmptyFolder"');
    });

    it('rejects invalid folder names', async () => {
      await expect(handleListNotes({ folder: '../invalid' })).rejects.toThrow();
    });
  });

  describe('handleReadNote', () => {
    it('reads existing note successfully', async () => {
      mockFiles.set('/mockdir/note1.md', {
        content: '<p>Hello World</p>',
        mtime: new Date('2026-05-22T12:00:00Z'),
        size: 18
      });

      const res = await handleReadNote({ name: 'note1.md' });
      expect(res.content[0].text).toContain('# note1');
      expect(res.content[0].text).toContain('Hello World');
      expect(res.content[0].text).toContain('<p>Hello World</p>');
    });

    it('throws error if note not found', async () => {
      await expect(handleReadNote({ name: 'nonexistent.md' })).rejects.toThrow('Note not found');
    });

    it('rejects invalid note names', async () => {
      await expect(handleReadNote({ name: 'invalid' })).rejects.toThrow();
    });
  });

  describe('handleCreateNote', () => {
    it('creates note successfully', async () => {
      const res = await handleCreateNote({ name: 'new-note.md', content: '# Welcome\nHello!' });
      expect(res.content[0].text).toContain('Note created: new-note.md');
      expect(mockFiles.has('/mockdir/new-note.md')).toBe(true);
      expect(mockFiles.get('/mockdir/new-note.md')?.content).toContain('<h1>Welcome</h1>');
    });

    it('rejects if note already exists', async () => {
      mockFiles.set('/mockdir/existing.md', { content: 'Exists', mtime: new Date(), size: 6 });
      await expect(handleCreateNote({ name: 'existing.md', content: 'New content' })).rejects.toThrow('Note already exists');
    });

    it('rejects if content is not a non-empty string', async () => {
      await expect(handleCreateNote({ name: 'new.md', content: '' })).rejects.toThrow('content must be a non-empty string');
      await expect(handleCreateNote({ name: 'new.md', content: null })).rejects.toThrow('content must be a non-empty string');
    });
  });

  describe('handleUpdateNote', () => {
    it('overwrites content by default', async () => {
      mockFiles.set('/mockdir/edit.md', { content: '<p>Old</p>', mtime: new Date(), size: 10 });
      const res = await handleUpdateNote({ name: 'edit.md', content: 'New text' });
      expect(res.content[0].text).toContain('Note updated: edit.md');
      expect(mockFiles.get('/mockdir/edit.md')?.content).toBe('<p>New text</p>\n');
    });

    it('appends content when append=true', async () => {
      mockFiles.set('/mockdir/edit.md', { content: '<p>Old</p>', mtime: new Date(), size: 10 });
      const res = await handleUpdateNote({ name: 'edit.md', content: 'Appended text', append: true });
      expect(res.content[0].text).toContain('Note appended to: edit.md');
      expect(mockFiles.get('/mockdir/edit.md')?.content).toBe('<p>Old</p>\n<hr>\n<p>Appended text</p>\n');
    });

    it('rejects if note does not exist', async () => {
      await expect(handleUpdateNote({ name: 'nonexistent.md', content: 'New text' })).rejects.toThrow('Note not found');
    });

    it('rejects if content is not a non-empty string', async () => {
      await expect(handleUpdateNote({ name: 'edit.md', content: '' })).rejects.toThrow('content must be a non-empty string');
      await expect(handleUpdateNote({ name: 'edit.md', content: null })).rejects.toThrow('content must be a non-empty string');
    });
  });

  describe('handleSearchNotes', () => {
    it('searches successfully across files', async () => {
      mockFiles.set('/mockdir/note1.md', { content: '<p>Find this secret word</p>', mtime: new Date(), size: 28 });
      mockFiles.set('/mockdir/note2.md', { content: '<p>Nothing here</p>', mtime: new Date(), size: 18 });

      const res = await handleSearchNotes({ query: 'secret' });
      expect(res.content[0].text).toContain('1 result for "secret"');
      expect(res.content[0].text).toContain('note1.md');
      expect(res.content[0].text).not.toContain('note2.md');
    });

    it('returns no results found message', async () => {
      const res = await handleSearchNotes({ query: 'missing' });
      expect(res.content[0].text).toContain('No notes found matching "missing"');
    });

    it('respects max_results limit', async () => {
      mockFiles.set('/mockdir/note1.md', { content: '<p>test search</p>', mtime: new Date(), size: 17 });
      mockFiles.set('/mockdir/note2.md', { content: '<p>test search</p>', mtime: new Date(), size: 17 });
      
      const res = await handleSearchNotes({ query: 'test', max_results: 1 });
      expect(res.content[0].text).toContain('1 result for "test"');
    });

    it('returns pluralized results count for multiple matches', async () => {
      mockFiles.set('/mockdir/note1.md', { content: '<p>test search</p>', mtime: new Date(), size: 17 });
      mockFiles.set('/mockdir/note2.md', { content: '<p>test search</p>', mtime: new Date(), size: 17 });
      const res = await handleSearchNotes({ query: 'test' });
      expect(res.content[0].text).toContain('2 results for "test"');
    });

    it('skips malformed note names instead of crashing', async () => {
      mockFiles.set('/mockdir/good.md', { content: '<p>needle</p>', mtime: new Date(), size: 13 });
      mockFiles.set('/mockdir/bad;name.md', { content: '<p>needle</p>', mtime: new Date(), size: 13 });

      const res = await handleSearchNotes({ query: 'needle' });
      expect(res.content[0].text).toContain('1 result for "needle"');
      expect(res.content[0].text).toContain('good.md');
      expect(res.content[0].text).not.toContain('bad;name.md');
    });

    it('rejects invalid query', async () => {
      await expect(handleSearchNotes({ query: '' })).rejects.toThrow('query must be a non-empty string');
      await expect(handleSearchNotes({ query: null })).rejects.toThrow('query must be a non-empty string');
    });
  });

  describe('handleDeleteNote (moves to the trash)', () => {
    const trashed = () => [...mockFiles.keys()].filter(k => k.includes('/.noted/trash/'));

    it('moves the note into .noted/trash instead of erasing it', async () => {
      mockFiles.set('/mockdir/delete-me.md', { content: 'Delete me', mtime: new Date(), size: 9 });
      const res = await handleDeleteNote({ name: 'delete-me.md' });
      expect(res.content[0].text).toMatch(/^Note moved to trash: delete-me\.md \(kept for 30 days\)\. Restore it with restore_note/);
      expect(mockFiles.has('/mockdir/delete-me.md')).toBe(false);
      expect(trashed()).toHaveLength(1);
      expect(mockFiles.get(trashed()[0])!.content).toBe('Delete me'); // content survives
    });

    it('throws if note not found', async () => {
      await expect(handleDeleteNote({ name: 'nonexistent.md' })).rejects.toThrow('Note not found');
    });

    it('lists the trash and restores a note with restore_note', async () => {
      mockFiles.set('/mockdir/back.md', { content: 'Bring me back', mtime: new Date(), size: 13 });
      await handleDeleteNote({ name: 'back.md' });
      const listed = await handleListTrash();
      expect(listed.content[0].text).toMatch(/1 note\(s\) in the trash[\s\S]*back\.md — deleted .* — id \d{4}-/);
      const res = await handleRestoreNote({ name: 'back.md' });
      expect(res.content[0].text).toMatch(/^Note restored: back\.md/);
      expect(mockFiles.get('/mockdir/back.md')!.content).toBe('Bring me back');
      expect(trashed()).toHaveLength(0);
    });

    it('refuses to restore over an existing note, and reports a missing one', async () => {
      mockFiles.set('/mockdir/dup.md', { content: 'v1', mtime: new Date(), size: 2 });
      await handleDeleteNote({ name: 'dup.md' });
      mockFiles.set('/mockdir/dup.md', { content: 'v2 written since', mtime: new Date(), size: 16 });
      await expect(handleRestoreNote({ name: 'dup.md' })).rejects.toThrow(/already exists/);
      expect(mockFiles.get('/mockdir/dup.md')!.content).toBe('v2 written since');
      await expect(handleRestoreNote({ name: 'never-existed.md' })).rejects.toThrow(/not in the trash/);
    });

    it('validates the restore arguments like every other note path', async () => {
      await expect(handleRestoreNote({ name: '../etc/passwd.md' })).rejects.toThrow();
      await expect(handleRestoreNote({ name: 'a.md', id: 5 })).rejects.toThrow('id must be a string');
    });

    it('reads the retention window from the vault config the app writes, and 0 means keep forever', async () => {
      mockFiles.set('/mockdir/a.md', { content: 'x', mtime: new Date(), size: 1 });
      mockFiles.set('/mockdir/.noted/config.json', { content: JSON.stringify({ trashRetentionDays: 7 }), mtime: new Date(), size: 30 });
      expect((await handleDeleteNote({ name: 'a.md' })).content[0].text).toContain('kept for 7 days');
      mockFiles.set('/mockdir/b.md', { content: 'x', mtime: new Date(), size: 1 });
      mockFiles.set('/mockdir/.noted/config.json', { content: JSON.stringify({ trashRetentionDays: 0 }), mtime: new Date(), size: 30 });
      expect((await handleDeleteNote({ name: 'b.md' })).content[0].text).toContain('kept until removed by hand');
    });

    it('ignores a corrupt vault config and falls back to 30 days', async () => {
      mockFiles.set('/mockdir/c.md', { content: 'x', mtime: new Date(), size: 1 });
      mockFiles.set('/mockdir/.noted/config.json', { content: '{oops', mtime: new Date(), size: 5 });
      expect((await handleDeleteNote({ name: 'c.md' })).content[0].text).toContain('kept for 30 days');
    });

    it('says an empty trash is empty', async () => {
      for (const k of trashed()) mockFiles.delete(k);
      const res = await handleListTrash();
      expect(res.content[0].text).toBe('The trash is empty.');
    });
  });

  describe('agent workflow tools', () => {
    it('builds deterministic flat workflow files from tasks', () => {
      const files = buildAgentWorkflowFiles({
        folder: 'noted',
        workflow_id: 'WF001',
        title: 'Agent Runtime',
        goal: 'Create a file-first workflow',
        approval_mode: 'review',
        tasks: [
          { id: 'T001', title: 'Schema' },
          { id: 'T001.1', title: 'Events', parent_id: 'T001', depends_on: ['T001'] },
        ],
      });

      expect(files.map(f => f.name)).toEqual([
        'noted/wf-WF001-agent-runtime.md',
        'noted/task-T001-schema.md',
        'noted/task-T001.1-events.md',
        'noted/runs-WF001.md',
        'noted/reviews-WF001.md',
        'noted/output-WF001.md',
      ]);
      expect(files[0].content).toContain('"approvalMode": "review"');
      expect(files[0].content).toContain('"parentId": "T001"');
    });

    it('creates workflow scaffold notes', async () => {
      const res = await handleCreateAgentWorkflow({
        folder: 'noted',
        workflow_id: 'WF001',
        title: 'Agent Runtime',
        goal: 'Create a file-first workflow',
        tasks: [{ id: 'T001', title: 'Schema' }],
      });

      expect(res.content[0].text).toContain('Agent workflow created with 5 notes');
      expect(mockFiles.has('/mockdir/noted/wf-WF001-agent-runtime.md')).toBe(true);
      expect(mockFiles.has('/mockdir/noted/task-T001-schema.md')).toBe(true);
      expect(mockFiles.get('/mockdir/noted/wf-WF001-agent-runtime.md')?.content).toContain('Agent Metadata');
      expect(mockFiles.get('/mockdir/noted/wf-WF001-agent-runtime.md')?.content).toContain('"type": "workflow"');
    });

    it('does not overwrite existing workflow scaffold notes', async () => {
      mockFiles.set('/mockdir/noted/wf-WF001-agent-runtime.md', {
        content: '<p>Existing</p>',
        mtime: new Date(),
        size: 15,
      });

      await expect(handleCreateAgentWorkflow({
        folder: 'noted',
        workflow_id: 'WF001',
        title: 'Agent Runtime',
        goal: 'Create a file-first workflow',
      })).rejects.toThrow('Agent workflow scaffold already exists');
    });

    it('appends structured agent events', async () => {
      mockFiles.set('/mockdir/noted/task-T001-schema.md', {
        content: '<h1>T001 Schema</h1>',
        mtime: new Date(),
        size: 20,
      });

      const res = await handleAppendAgentEvent({
        name: 'noted/task-T001-schema.md',
        event_type: 'TaskStatusChanged',
        actor: 'codex',
        node_id: 'T001',
        status: 'review',
        summary: 'Implementation ready for review',
        details: { tests: 'passed' },
      });

      expect(res.content[0].text).toContain('TaskStatusChanged');
      const content = mockFiles.get('/mockdir/noted/task-T001-schema.md')?.content ?? '';
      expect(content).toContain('<h2>Event TaskStatusChanged</h2>');
      expect(content).toContain('"status": "review"');
      expect(content).toContain('"tests": "passed"');
    });
  });

  describe('agent state-machine tools', () => {
    const WF_PATH = '/mockdir/noted/wf-WF001-agent-runtime.md';
    const T1_PATH = '/mockdir/noted/task-T001-schema.md';

    async function scaffold(approvalMode = 'autonomous', tasks: unknown[] = [{ id: 'T001', title: 'Schema' }]) {
      await handleCreateAgentWorkflow({
        folder: 'noted',
        workflow_id: 'WF001',
        title: 'Agent Runtime',
        goal: 'Create a file-first workflow',
        approval_mode: approvalMode,
        tasks,
      });
    }

    const wfMeta = () => readAgentMetadata(mockFiles.get(WF_PATH)!.content);

    it('advances a workflow through the state machine and persists each step', async () => {
      await scaffold('autonomous');
      const r1 = await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'ready' });
      expect(r1.content[0].text).toContain('-> ready');
      // Persistence proven transitively: an unpersisted 'ready' would make the
      // next transition illegal.
      const r2 = await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'running' });
      expect(r2.content[0].text).toContain('-> running');
      expect(wfMeta()?.status).toBe('running');
    });

    it('enforces the plan gate: plan mode cannot jump draft -> ready', async () => {
      await scaffold('plan');
      await expect(
        handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'ready' }),
      ).rejects.toThrow(/plan approval/);
    });

    it('leaves a gate the approval mode requires to the user: an agent cannot approve it, whatever it calls itself', async () => {
      await scaffold('plan');
      await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'awaiting_plan_approval' });
      await expect(handleApproveAgentGate({ name: 'noted/wf-WF001-agent-runtime.md', actor: 'user' }))
        .rejects.toThrow(/plan approval of noted\/wf-WF001-agent-runtime\.md is the user's to give/);
      expect(wfMeta()?.status).toBe('awaiting_plan_approval');
      expect(mockFiles.get(WF_PATH)?.content).not.toContain('GateApproved');
    });

    it('approves a gate an autonomous workflow asked for on its own', async () => {
      await scaffold('autonomous');
      await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'awaiting_plan_approval' });
      const res = await handleApproveAgentGate({ name: 'noted/wf-WF001-agent-runtime.md' });
      expect(res.content[0].text).toContain('-> ready');
      expect(wfMeta()?.status).toBe('ready');
    });

    it('records the MCP client as the actor, never the name the caller claims', async () => {
      await scaffold('plan');
      await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'awaiting_plan_approval', actor: 'user' });
      const events = mockFiles.get(WF_PATH)!.content;
      expect(events).toMatch(/"actor": "mcp:[^"]+ \(user\)"/);
      expect(events).not.toMatch(/"actor": "user"/);
    });

    it('rejects a gate to blocked with a GateRejected event', async () => {
      await scaffold('plan');
      await handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'awaiting_plan_approval' });
      const res = await handleRejectAgentGate({
        name: 'noted/wf-WF001-agent-runtime.md',
        actor: 'user',
        reason: 'plan too broad',
      });
      expect(res.content[0].text).toContain('-> blocked');
      expect(wfMeta()?.status).toBe('blocked');
      expect(mockFiles.get(WF_PATH)?.content).toContain('GateRejected');
    });

    it('mirrors a task status change back into the workflow tasks[]', async () => {
      await scaffold('autonomous');
      await handleAdvanceAgentState({ name: 'noted/task-T001-schema.md', to: 'ready' });
      expect(readAgentMetadata(mockFiles.get(T1_PATH)!.content)?.status).toBe('ready');
      expect(wfMeta()?.tasks?.find(t => t.id === 'T001')?.status).toBe('ready');
    });

    it('blocks a task whose dependencies are unfinished', async () => {
      await scaffold('autonomous', [
        { id: 'T001', title: 'Schema' },
        { id: 'T002', title: 'Events', depends_on: ['T001'] },
      ]);
      await expect(
        handleAdvanceAgentState({ name: 'noted/task-T002-events.md', to: 'ready' }),
      ).rejects.toThrow(/unfinished tasks/);
    });

    it('honours the optimistic concurrency guard', async () => {
      await scaffold('autonomous');
      const staleAt = wfMeta()?.updatedAt;
      await expect(
        handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'ready', expected_updated_at: 'STALE' }),
      ).rejects.toThrow(/changed since it was read/);
      // The correct token is accepted.
      const ok = await handleAdvanceAgentState({
        name: 'noted/wf-WF001-agent-runtime.md',
        to: 'ready',
        expected_updated_at: staleAt,
      });
      expect(ok.content[0].text).toContain('-> ready');
    });

    it('refuses non-agent notes and illegal transitions', async () => {
      mockFiles.set('/mockdir/plain.md', { content: '<p>hi</p>', mtime: new Date(), size: 9 });
      await expect(handleAdvanceAgentState({ name: 'plain.md', to: 'ready' })).rejects.toThrow(/Not an agent note/);
      await scaffold('autonomous');
      await expect(
        handleAdvanceAgentState({ name: 'noted/wf-WF001-agent-runtime.md', to: 'done' }),
      ).rejects.toThrow(/cannot move/);
    });

    // Build an agent-note HTML (marked-escaped metadata block) directly.
    const agentNoteHtml = (m: Record<string, unknown>) => {
      const json = JSON.stringify(m, null, 2)
        .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
      return `<h1>node</h1><h2>Agent Metadata</h2><pre><code class="language-json">${json}</code></pre>`;
    };

    it('locates the workflow by id even when its file was renamed, and mirrors to it', async () => {
      // Workflow note under a non-conventional name (as after a title-driven rename).
      mockFiles.set('/mockdir/noted/WF001 Renamed.md', {
        content: agentNoteHtml({
          notedAgent: true, schemaVersion: 1, type: 'workflow', id: 'WF001', approvalMode: 'autonomous',
          status: 'running', tasks: [{ id: 'T001', title: 'a', parentId: null, dependsOn: [], status: 'running' }],
        }),
        mtime: new Date(), size: 100,
      });
      mockFiles.set('/mockdir/noted/task-T001-x.md', {
        content: agentNoteHtml({
          notedAgent: true, schemaVersion: 1, type: 'task', id: 'T001', workflowId: 'WF001', dependsOn: [], status: 'running',
        }),
        mtime: new Date(), size: 100,
      });
      // autonomous workflow (found by id) → review gate not enforced → allowed.
      const res = await handleAdvanceAgentState({ name: 'noted/task-T001-x.md', to: 'verified' });
      expect(res.content[0].text).toContain('-> verified');
      const wf = readAgentMetadata(mockFiles.get('/mockdir/noted/WF001 Renamed.md')!.content);
      expect(wf?.tasks?.find(t => t.id === 'T001')?.status).toBe('verified');
    });

    it('fails safe to manual mode when a task\'s workflow is missing (gate not skipped)', async () => {
      mockFiles.set('/mockdir/noted/task-orphan.md', {
        content: agentNoteHtml({
          notedAgent: true, schemaVersion: 1, type: 'task', id: 'T001', workflowId: 'WF999', dependsOn: [], status: 'running',
        }),
        mtime: new Date(), size: 100,
      });
      // running -> verified bypasses the review gate; with no workflow found the
      // mode falls back to manual, so it must be blocked, not silently allowed.
      await expect(
        handleAdvanceAgentState({ name: 'noted/task-orphan.md', to: 'verified' }),
      ).rejects.toThrow(/review approval/);
    });
  });

  describe('getArgValue', () => {
    it('parses space-separated and equals-separated flags', () => {
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js', '--test-flag=val1', '--other-flag', 'val2'];
      expect(getArgValue('--test-flag')).toBe('val1');
      expect(getArgValue('--other-flag')).toBe('val2');
      expect(getArgValue('--nonexistent')).toBeUndefined();
      process.argv = originalArgv;
    });
  });

  describe('main entry point', () => {
    it('starts stdio transport by default', async () => {
      const connectSpy = vi.spyOn(Server.prototype, 'connect').mockResolvedValue(undefined as any);
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js', '--notes-dir=/mockdir'];
      await main();
      expect(connectSpy).toHaveBeenCalled();
      connectSpy.mockRestore();
      process.argv = originalArgv;
    });

    it('starts sse transport and handles HTTP requests', async () => {
      const http = await import('node:http');
      const connectSpy = vi.spyOn(Server.prototype, 'connect').mockResolvedValue(undefined as any);
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js', '--notes-dir=/mockdir', '--transport=sse', '--port=8080'];
      
      await main();
      
      expect(http.createServer).toHaveBeenCalled();
      expect(mockHttpServer.listen).toHaveBeenCalledWith(8080, '127.0.0.1', expect.any(Function));
      
      expect(httpHandler).not.toBeNull();

      // Test Token Auth block when token is missing but configured
      process.argv = ['node', 'index.js', '--notes-dir=/mockdir', '--transport=sse', '--port=8080', '--auth-token=supersecret'];
      // re-trigger main to re-parse argv and re-create http server
      await main();

      const mockReqGetNoToken = { method: 'GET', url: '/sse', headers: {} } as any;
      const mockResGetNoToken = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() } as any;
      await httpHandler(mockReqGetNoToken, mockResGetNoToken);
      expect(mockResGetNoToken.writeHead).toHaveBeenCalledWith(401);

      // Test Token Auth passes when token is provided in query
      const mockReqGetWithQueryToken = { method: 'GET', url: '/sse?token=supersecret', headers: {} } as any;
      const mockResGetWithQueryToken = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() } as any;
      await httpHandler(mockReqGetWithQueryToken, mockResGetWithQueryToken);
      expect(mockResGetWithQueryToken.writeHead).not.toHaveBeenCalledWith(401);

      // Two-factor: /messages also requires the token. Without it, a leaked
      // sessionId alone is rejected (401) — never routed to a transport.
      const mockReqMsgNoToken = { method: 'POST', url: '/messages?sessionId=nope', headers: { host: 'localhost:8080' } } as any;
      const mockResMsgNoToken = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() } as any;
      await httpHandler(mockReqMsgNoToken, mockResMsgNoToken);
      expect(mockResMsgNoToken.writeHead).toHaveBeenCalledWith(401);

      // With the token (here via the X-MCP-Token header) it passes auth and is
      // routed by sessionId — an unknown session is 404, not 401.
      const mockReqMsgToken = { method: 'POST', url: '/messages?sessionId=nope', headers: { host: 'localhost:8080', 'x-mcp-token': 'supersecret' } } as any;
      const mockResMsgToken = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() } as any;
      await httpHandler(mockReqMsgToken, mockResMsgToken);
      expect(mockResMsgToken.writeHead).not.toHaveBeenCalledWith(401);
      expect(mockResMsgToken.writeHead).toHaveBeenCalledWith(404);

      // Started with no token at all, the server makes one and requires it: nothing gets through without it.
      process.argv = ['node', 'index.js', '--notes-dir=/mockdir', '--transport=sse', '--port=8080'];
      await main();
      const madeToken = mockFiles.get('/mockdir/.noted/mcp-http-token')?.content.trim() ?? '';
      expect(madeToken).toMatch(/^[0-9a-f]{48}$/);
      const resNoToken = { writeHead: vi.fn(), end: vi.fn(), setHeader: vi.fn() } as any;
      await httpHandler({ method: 'GET', url: '/sse', headers: {} } as any, resNoToken);
      expect(resNoToken.writeHead).toHaveBeenCalledWith(401);
      // The routing checks below present that token.
      const serve = httpHandler;
      httpHandler = (req: any, res: any) => serve({ ...req, headers: { 'x-mcp-token': madeToken, ...req.headers } }, res);
      
      // 1. OPTIONS request — a local-origin CORS preflight is reflected, never '*'
      const mockReqOptions = { method: 'OPTIONS', url: '/sse', headers: { origin: 'http://localhost:8080', host: 'localhost:8080' } } as any;
      const mockResOptions = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqOptions, mockResOptions);
      expect(mockResOptions.setHeader).toHaveBeenCalledWith('Access-Control-Allow-Origin', 'http://localhost:8080');
      expect(mockResOptions.setHeader).not.toHaveBeenCalledWith('Access-Control-Allow-Origin', '*');
      expect(mockResOptions.writeHead).toHaveBeenCalledWith(200);
      expect(mockResOptions.end).toHaveBeenCalled();

      // 1b. DNS-rebinding defense: a non-local Host is rejected with 403
      const mockReqRebind = { method: 'GET', url: '/sse', headers: { host: 'evil.example.com' } } as any;
      const mockResRebind = { setHeader: vi.fn(), writeHead: vi.fn(), end: vi.fn() } as any;
      await httpHandler(mockReqRebind, mockResRebind);
      expect(mockResRebind.writeHead).toHaveBeenCalledWith(403);

      // 1c. A cross-origin browser request is rejected with 403 even from a local Host
      const mockReqXOrigin = { method: 'GET', url: '/sse', headers: { origin: 'https://evil.example.com', host: 'localhost:8080' } } as any;
      const mockResXOrigin = { setHeader: vi.fn(), writeHead: vi.fn(), end: vi.fn() } as any;
      await httpHandler(mockReqXOrigin, mockResXOrigin);
      expect(mockResXOrigin.writeHead).toHaveBeenCalledWith(403);

      // 2. GET /sse request
      sseTransportInstances = [];
      const mockReqGet = { method: 'GET', url: '/sse', headers: {} } as any;
      const mockResGet = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqGet, mockResGet);
      expect(connectSpy).toHaveBeenCalled();

      // 3. Trigger transport close on the GET session
      if (sseTransportInstances[0]?.onclose) {
        sseTransportInstances[0].onclose();
      }

      // 4. POST /messages request (missing sessionId)
      const mockReqPostNoSession = { method: 'POST', url: '/messages', headers: {} } as any;
      const mockResPostNoSession = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqPostNoSession, mockResPostNoSession);
      expect(mockResPostNoSession.writeHead).toHaveBeenCalledWith(400);

      // 5. POST /messages request (session not found)
      const mockReqPostSessionNotFound = { method: 'POST', url: '/messages?sessionId=abc', headers: {} } as any;
      const mockResPostSessionNotFound = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqPostSessionNotFound, mockResPostSessionNotFound);
      expect(mockResPostSessionNotFound.writeHead).toHaveBeenCalledWith(404);

      // Re-create GET /sse session to test valid POST
      sseTransportInstances = [];
      await httpHandler(mockReqGet, mockResGet);

      // 6. POST /messages request (success)
      const mockReqPostSuccess = { method: 'POST', url: '/messages?sessionId=mock-session-id', headers: {} } as any;
      const mockResPostSuccess = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqPostSuccess, mockResPostSuccess);
      expect(sseTransportInstances[0].handlePostMessage).toHaveBeenCalled();

      // 7. POST /messages request (error handling)
      sseTransportInstances[0].handlePostMessage.mockRejectedValueOnce(new Error('Post error'));
      const mockReqPostError = { method: 'POST', url: '/messages?sessionId=mock-session-id', headers: {} } as any;
      const mockResPostError = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReqPostError, mockResPostError);

      // 8. 404 handler
      const mockReq404 = { method: 'GET', url: '/invalid', headers: {} } as any;
      const mockRes404 = {
        setHeader: vi.fn(),
        writeHead: vi.fn(),
        end: vi.fn(),
      } as any;
      await httpHandler(mockReq404, mockRes404);
      expect(mockRes404.writeHead).toHaveBeenCalledWith(404);

      connectSpy.mockRestore();
      process.argv = originalArgv;
    });
  });
});

describe('MCP server additional coverage', () => {
  beforeEach(() => {
    mockFiles.clear();
    __resetSearchIndex();
  });

  it('wraps unexpected errors in CallToolRequestSchema handler', async () => {
    const { CallToolRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
    vi.resetModules();
    const setRequestHandlerSpy = vi.spyOn(Server.prototype, 'setRequestHandler');
    // Import again using cachebust to trigger setRequestHandler calls
    await import('./index?cachebust=1');
    
    // Find the call for CallToolRequestSchema
    const callToolCall = setRequestHandlerSpy.mock.calls.find(
      (call) => call[0] === CallToolRequestSchema
    );
    expect(callToolCall).toBeDefined();
    const handler = callToolCall![1];

    const fsModule = await import('node:fs');
    const readSpy = vi.spyOn(fsModule, 'readFileSync').mockImplementationOnce(() => {
      throw new Error('Unexpected Disk Crash');
    });

    // Make safeNotePath succeed
    mockFiles.set('/mockdir/crash.md', { content: 'test', mtime: new Date(), size: 4 });

    const mockRequest = {
      method: 'tools/call',
      params: {
        name: 'read_note',
        arguments: { name: 'crash.md' }
      }
    };

    await expect(handler(mockRequest)).rejects.toThrow('Unexpected Disk Crash');

    readSpy.mockRestore();
    setRequestHandlerSpy.mockRestore();
  });

  it('prints a warning if NOTES_DIR does not exist', async () => {
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/nonexistent-path-12345'];
    
    const writeSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const connectSpy = vi.spyOn(Server.prototype, 'connect').mockResolvedValue(undefined as any);
    
    const { main: localMain } = await import('./index?cachebust=2');
    await localMain();
    
    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringContaining('WARNING: notes directory does not exist yet')
    );
    
    writeSpy.mockRestore();
    connectSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('handles fatal main errors and exits gracefully', async () => {
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/mockdir'];
    
    const connectSpy = vi.spyOn(Server.prototype, 'connect').mockRejectedValue(new Error('Fatal Bootstrap Error'));
    const writeSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((_code?: string | number | null | undefined) => {
      return undefined as never;
    });
    
    await import('./entry?cachebust=3');
    
    // Wait a tick for the microtask queue to process the catch block
    await new Promise(resolve => setTimeout(resolve, 10));
    
    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringContaining('[noted-mcp] fatal: Fatal Bootstrap Error')
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
    
    connectSpy.mockRestore();
    writeSpy.mockRestore();
    exitSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('ignores unreadable directories in listAllNotes', async () => {
    const fsModule = await import('node:fs');
    const readdirSpy = vi.spyOn(fsModule, 'readdirSync').mockImplementationOnce(() => {
      throw new Error('Unreadable directory');
    });
    const result = handleListNotes({});
    await expect(result).resolves.toBeDefined();
    readdirSpy.mockRestore();
  });

  it('preserves YAML frontmatter from markdown content in an HTML comment', () => {
    const md = '---\ntitle: Test Note\ntags: [test]\n---\n# Actual Content';
    const html = toHtml(md);
    expect(html).toContain('<!--noted-frontmatter:');
    expect(decodeURIComponent(html.match(/<!--noted-frontmatter:([\s\S]*?)-->/)?.[1] ?? '')).toContain('title: Test Note');
    expect(html).toContain('<h1>Actual Content</h1>');
  });

  it('returns excerpt start when query is not found', () => {
    const text = 'This is some text content for the note';
    const snip = excerpt(text, 'missing');
    expect(snip).toBe('This is some text content for the note…');
  });

  it('resolves notes directory using --notes-dir=path syntax', async () => {
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/custom-equals-dir'];
    
    const { safeNotePath: localSafeNotePath } = await import('./index?cachebust=4');
    expect(localSafeNotePath('note.md')).toBe('/custom-equals-dir/note.md');
    
    process.argv = originalArgv;
  });

  it('auto-detects the platform default vault path if --notes-dir is omitted', async () => {
    const path = await import('node:path');
    const os = await import('node:os');
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js'];

    // The default is per-OS (macOS Application Support, Windows APPDATA, Linux
    // .config), so derive the expected first candidate rather than hardcoding
    // the macOS layout — otherwise this fails on the Linux CI runner.
    const home = os.homedir();
    const firstCandidate = defaultNotesDirCandidates(home, process.platform, process.env.APPDATA)[0];

    const fsModule = await import('node:fs');
    const existsSpy = vi.spyOn(fsModule, 'existsSync').mockImplementation((p) => {
      if (String(p) === firstCandidate) return true;
      return false;
    });

    const { safeNotePath: localSafeNotePath } = await import('./index?cachebust=5');
    expect(localSafeNotePath('note.md')).toBe(path.join(firstCandidate, 'note.md'));

    existsSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('falls back to Documents path if Library path does not exist', async () => {
    const path = await import('node:path');
    const os = await import('node:os');
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js'];
    
    const home = os.homedir();
    const secondCandidate = path.join(home, 'Documents', 'Noted');
    
    const fsModule = await import('node:fs');
    const existsSpy = vi.spyOn(fsModule, 'existsSync').mockImplementation((p) => {
      if (String(p) === secondCandidate) return true;
      return false;
    });
    
    const { safeNotePath: localSafeNotePath } = await import('./index?cachebust=6');
    expect(localSafeNotePath('note.md')).toBe(path.join(secondCandidate, 'note.md'));
    
    existsSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('rejects empty segments in validateNoteName', () => {
    expect(() => validateNoteName('.md')).toThrow('segment cannot be empty');
    expect(() => validateNoteName('folder/.md')).toThrow('segment cannot be empty');
  });

  it('handles safeNotePath when parent directory does not exist', () => {
    const pathResult = safeNotePath('nonexistentfolder/note.md');
    expect(pathResult).toBe('/mockdir/nonexistentfolder/note.md');
  });

  it('returns undefined if space-separated flag has no value in getArgValue', () => {
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir'];
    expect(getArgValue('--notes-dir')).toBeUndefined();
    process.argv = originalArgv;
  });

  it('returns empty array in listAllNotes if NOTES_DIR does not exist', async () => {
    const fsModule = await import('node:fs');
    const existsSpy = vi.spyOn(fsModule, 'existsSync').mockImplementation((p) => {
      if (String(p) === '/mockdir') return false;
      return true;
    });
    const result = await handleListNotes({});
    expect(result.content[0].text).toContain('No notes found.');
    existsSpy.mockRestore();
  });

  it('covers all tool switch cases in the CallToolRequestSchema handler', async () => {
    const { CallToolRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
    vi.resetModules();
    const setRequestHandlerSpy = vi.spyOn(Server.prototype, 'setRequestHandler');
    await import('./index?cachebust=7');
    
    const callToolCall = setRequestHandlerSpy.mock.calls.find(
      (call) => call[0] === CallToolRequestSchema
    );
    expect(callToolCall).toBeDefined();
    const handler = callToolCall![1];

    // mock list_notes
    const listRes = await handler({
      method: 'tools/call',
      params: { name: 'list_notes', arguments: {} }
    });
    expect(listRes).toBeDefined();

    // mock create_note
    mockFiles.clear();
    __resetSearchIndex();
    const createRes = await handler({
      method: 'tools/call',
      params: { name: 'create_note', arguments: { name: 'new.md', content: 'hello' } }
    });
    expect(createRes).toBeDefined();

    // mock update_note
    const updateRes = await handler({
      method: 'tools/call',
      params: { name: 'update_note', arguments: { name: 'new.md', content: 'updated' } }
    });
    expect(updateRes).toBeDefined();

    // mock search_notes
    const searchRes = await handler({
      method: 'tools/call',
      params: { name: 'search_notes', arguments: { query: 'updated' } }
    });
    expect(searchRes).toBeDefined();

    // mock delete_note
    const deleteRes = await handler({
      method: 'tools/call',
      params: { name: 'delete_note', arguments: { name: 'new.md' } }
    });
    expect(deleteRes).toBeDefined();

    // mock default unknown tool
    await expect(handler({
      method: 'tools/call',
      params: { name: 'unknown_tool', arguments: {} }
    })).rejects.toThrow('Unknown tool: unknown_tool');

    setRequestHandlerSpy.mockRestore();
  });

  it('wraps string errors in CallToolRequestSchema handler', async () => {
    const { CallToolRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
    vi.resetModules();
    // Pin the vault to /mockdir so crash.md resolves into it regardless of the
    // host platform's default — otherwise on Linux CI the note resolves under
    // ~/.config and the read hits "not found" before the mocked throw.
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/mockdir'];
    const setRequestHandlerSpy = vi.spyOn(Server.prototype, 'setRequestHandler');
    await import('./index?cachebust=8');
    
    const callToolCall = setRequestHandlerSpy.mock.calls.find(
      (call) => call[0] === CallToolRequestSchema
    );
    expect(callToolCall).toBeDefined();
    const handler = callToolCall![1];

    const fsModule = await import('node:fs');
    // The note's read fails with a string; the vault has no policy file (reading it says "not found").
    const readSpy = vi.spyOn(fsModule, 'readFileSync').mockImplementation((p: unknown) => {
      if (String(p).endsWith('crash.md')) throw 'string-based-error';
      throw Object.assign(new Error('ENOENT'), { code: 'ENOENT' });
    });

    mockFiles.set('/mockdir/crash.md', { content: 'test', mtime: new Date(), size: 4 });

    const mockRequest = {
      method: 'tools/call',
      params: {
        name: 'read_note',
        arguments: { name: 'crash.md' }
      }
    };

    await expect(handler(mockRequest)).rejects.toThrow('string-based-error');

    readSpy.mockRestore();
    setRequestHandlerSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('starts sse transport defaulting to port 3000 if --port is omitted', async () => {
    const connectSpy = vi.spyOn(Server.prototype, 'connect').mockResolvedValue(undefined as any);
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/mockdir', '--transport=sse'];
    
    const { main: localMain } = await import('./index?cachebust=9');
    await localMain();
    
    expect(mockHttpServer.listen).toHaveBeenCalledWith(3000, '127.0.0.1', expect.any(Function));
    
    connectSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('handles SSE request with undefined url or host', async () => {
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/mockdir', '--transport=sse', '--auth-token=supersecret'];
    const connectSpy = vi.spyOn(Server.prototype, 'connect').mockResolvedValue(undefined as any);
    
    await main();
    
    const mockReq = { method: 'GET', url: undefined, headers: { host: undefined, 'x-mcp-token': 'supersecret' } } as any;
    const mockRes = {
      setHeader: vi.fn(),
      writeHead: vi.fn(),
      end: vi.fn(),
    } as any;
    
    await httpHandler(mockReq, mockRes);
    expect(mockRes.writeHead).toHaveBeenCalledWith(404);
    
    connectSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('handles fatal main string errors and exits gracefully', async () => {
    vi.resetModules();
    const originalArgv = [...process.argv];
    process.argv = ['node', 'index.js', '--notes-dir=/mockdir'];
    
    const connectSpy = vi.spyOn(Server.prototype, 'connect').mockRejectedValue('Fatal String Error');
    const writeSpy = vi.spyOn(process.stderr, 'write').mockImplementation(() => true);
    const exitSpy = vi.spyOn(process, 'exit').mockImplementation((_code?: string | number | null | undefined) => {
      return undefined as never;
    });
    
    await import('./entry?cachebust=10');
    
    await new Promise(resolve => setTimeout(resolve, 10));
    
    expect(writeSpy).toHaveBeenCalledWith(
      expect.stringContaining('[noted-mcp] fatal: Fatal String Error')
    );
    expect(exitSpy).toHaveBeenCalledWith(1);
    
    connectSpy.mockRestore();
    writeSpy.mockRestore();
    exitSpy.mockRestore();
    process.argv = originalArgv;
  });

  it('creates a note in a new subfolder triggering directory creation (mkdirSync)', async () => {
    const res = await handleCreateNote({ name: 'Nuovo/note.md', content: 'new content' });
    expect(res.content[0].text).toContain('Note created: Nuovo/note.md');
    expect(mockFiles.has('/mockdir/Nuovo/note.md')).toBe(true);
  });

  it('lists notes at any depth in listAllNotes, and ignores hidden folders', async () => {
    mockFiles.set('/mockdir/.hidden/note.md', { content: 'hidden', mtime: new Date(), size: 6 });
    mockFiles.set('/mockdir/Lavoro/nested/note.md', { content: 'nested', mtime: new Date(), size: 6 });
    mockFiles.set('/mockdir/Lavoro/note.md', { content: 'lavoro', mtime: new Date(), size: 6 });

    const res = await handleListNotes({});
    expect(res.content[0].text).toContain('Lavoro/note.md');
    expect(res.content[0].text).toContain('Lavoro/nested/note.md');
    expect(res.content[0].text).not.toContain('.hidden/note.md');
  });

  describe('excerpt formatting', () => {
    it('formats excerpt with prefix and suffix ellipsis when query is in the middle of long text', () => {
      const longText = 'a'.repeat(50) + 'keyword' + 'b'.repeat(100);
      const snip = excerpt(longText, 'keyword');
      expect(snip).toBe('…' + 'a'.repeat(40) + 'keyword' + 'b'.repeat(80) + '…');
    });

    it('formats excerpt with prefix ellipsis but no suffix ellipsis when query is near the end', () => {
      const longText = 'a'.repeat(100) + 'keyword';
      const snip = excerpt(longText, 'keyword');
      expect(snip).toBe('…' + 'a'.repeat(40) + 'keyword');
    });

    it('formats excerpt with no prefix ellipsis but with suffix ellipsis when query is near the start', () => {
      const longText = 'keyword' + 'b'.repeat(100);
      const snip = excerpt(longText, 'keyword');
      expect(snip).toBe('keyword' + 'b'.repeat(80) + '…');
    });
  });

  describe('resolveNotesDir function direct tests', () => {
    it('resolves using space-separated argument', () => {
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js', '--notes-dir', '/space-dir'];
      expect(resolveNotesDir()).toBe(path.resolve('/space-dir'));
      process.argv = originalArgv;
    });

    it('resolves using the auto-detected platform default path', () => {
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js'];
      const home = os.homedir();
      const firstCandidate = defaultNotesDirCandidates(home, process.platform, process.env.APPDATA)[0];
      const existsSpy = vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
        if (String(p) === firstCandidate) return true;
        return false;
      });
      expect(resolveNotesDir()).toBe(firstCandidate);
      existsSpy.mockRestore();
      process.argv = originalArgv;
    });

    it('resolves using auto-detect macOS Documents path fallback', () => {
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js'];
      const home = os.homedir();
      const secondCandidate = path.join(home, 'Documents', 'Noted');
      const existsSpy = vi.spyOn(fs, 'existsSync').mockImplementation((p) => {
        if (String(p) === secondCandidate) return true;
        return false;
      });
      expect(resolveNotesDir()).toBe(secondCandidate);
      existsSpy.mockRestore();
      process.argv = originalArgv;
    });

    it('falls back to the platform default path if neither candidate exists', () => {
      const originalArgv = [...process.argv];
      process.argv = ['node', 'index.js'];
      const home = os.homedir();
      const firstCandidate = defaultNotesDirCandidates(home, process.platform, process.env.APPDATA)[0];
      const existsSpy = vi.spyOn(fs, 'existsSync').mockReturnValue(false);
      expect(resolveNotesDir()).toBe(firstCandidate);
      existsSpy.mockRestore();
      process.argv = originalArgv;
    });
  });

  it('calls the ListToolsRequestSchema handler', async () => {
    const { ListToolsRequestSchema } = await import('@modelcontextprotocol/sdk/types.js');
    vi.resetModules();
    const setRequestHandlerSpy = vi.spyOn(Server.prototype, 'setRequestHandler');
    await import('./index?cachebust=11');
    
    const listToolsCall = setRequestHandlerSpy.mock.calls.find(
      (call) => call[0] === ListToolsRequestSchema
    );
    expect(listToolsCall).toBeDefined();
    const handler = listToolsCall![1];
    const res = await handler({});
    expect(res).toEqual({ tools: expect.any(Array) });
    
    setRequestHandlerSpy.mockRestore();
  });
});

describe('defaultNotesDirCandidates', () => {
  // The MCP server has to find the same vault Electron writes to, on a machine
  // where Electron is not running to tell it where that is.
  it('mirrors the Electron userData location per platform', async () => {
    const { defaultNotesDirCandidates } = await import('./index');
    expect(defaultNotesDirCandidates('/Users/x', 'darwin')[0])
      .toBe(path.join('/Users/x', 'Library', 'Application Support', 'Noted', 'notes'));
    expect(defaultNotesDirCandidates('C:\\Users\\x', 'win32', 'C:\\Users\\x\\AppData\\Roaming')[0])
      .toBe(path.join('C:\\Users\\x\\AppData\\Roaming', 'Noted', 'notes'));
    expect(defaultNotesDirCandidates('/home/x', 'linux')[0])
      .toBe(path.join('/home/x', '.config', 'Noted', 'notes'));
  });

  it('falls back to ~/Documents/Noted everywhere', async () => {
    const { defaultNotesDirCandidates } = await import('./index');
    for (const platform of ['darwin', 'win32', 'linux'] as NodeJS.Platform[]) {
      expect(defaultNotesDirCandidates('/home/x', platform)[1])
        .toBe(path.join('/home/x', 'Documents', 'Noted'));
    }
  });

  it('derives the Windows path from the profile when APPDATA is unset', async () => {
    const { defaultNotesDirCandidates } = await import('./index');
    expect(defaultNotesDirCandidates('C:\\Users\\x', 'win32')[0])
      .toBe(path.join('C:\\Users\\x', 'AppData', 'Roaming', 'Noted', 'notes'));
  });
});
