# Changelog

All notable changes to Noted are documented here. The format is based on
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and Noted aims to
follow [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Security

- **No shipped dependency carries a high advisory.** DOCX export's HTML parser now resolves `htmlparser2` 12 with `domutils` 4.1.2 (was `htmlparser2` 3.10.1 with `domutils` 1.7.0, GHSA-42h4-gpjh-8xhf and three medium advisories on deeply nested documents), through an npm override under `html-to-vdom`; the exported `document.xml` is byte-identical on a reference note. `parse5` moves from 8.0.1 to 8.1.1 (GHSA-wp8c-jm64-5g84).

## [1.10.0] - 2026-11-24

### Added

- **Selection BubbleMenu line and text transforms.** Selecting text now offers semantic highlight colors, case cycling (`Aa`), clear formatting (`Mod+\`), Copy as Markdown, live selection word/character/token stats, Callout wrapping, text-to-table conversion, and multi-line transforms (sort, remove blank/duplicate, join, number, reverse, quote, bullet). The menu wraps cleanly inside the viewport instead of overflowing horizontally.
- **Faster keyboard editing and navigation.** Added `Mod+Shift+D` to duplicate the current block, `Alt+Up`/`Alt+Down` to move blocks, `F8` progressive selection (word -> sentence -> block), word-under-caret formatting for `Mod+B`/`Mod+I`/`Mod+\``, a contextual `TableBar` when the cursor is inside a table, regex toggle in Find & Replace, estimated reading time in the status bar, and a quick jump-to-heading menu.

### Changed

- **Electron 45.2.1 and async secret encryption.** Upgraded Electron from 44.10.1 to 45.2.1 and migrated API key / GitHub token encryption to the async `safeStorage` API required for Electron 46 compatibility.

### Fixed

- **Flushing during an in-flight autosave no longer writes twice (#243).** Switching notes, converting vault format, or quitting while a debounced autosave is already in flight now waits for that save to finish before flushing any newer edit, preventing spurious `(other version)` conflict copies.

### Security

- **Toolchain and docs dependency updates.** Updated `minimatch` to 11.0.9 (GHSA-g3hv-75wg-m249), `vite` in the docs site to 6.4.5, and `undici`.

## [1.9.1] - 2026-10-18

### Fixed

- **A title changed over several quick pauses names the file after the last one.** When a pause came while the rename for the previous one was still going on, the second rename was asked for the old file name, failed without a word, and the file kept an in-between name. Renames that follow the title now run one after another.
- **The sidebar shows the notes as they are now.** When two refreshes of the note list overlapped, the older answer could arrive last and replace the newer one, showing a renamed note under its old name until the next refresh.
- **Folder pickers start where you last used them.** Since 1.9.0 (Electron 44) the pickers for choosing a vault, exporting it, and importing a vault or Evernote files opened in Downloads every time. Each now starts in the folder it was last used in; choosing a vault starts beside the vault open now the first time.

## [1.9.0] - 2026-10-17

### Changed

- **Noted needs macOS 13 Ventura or later.** The app moves to Electron 44 (Chromium 152, Node 24.21), which no longer runs on macOS 12 Monterey. The documentation said macOS 11, which had not been true since Electron 42 (macOS 12). A Mac on Monterey keeps the version it has: the macOS update feed now states the oldest system each release opens on, so it is not offered an update it cannot open.

### Security

- **KaTeX 0.18.11.** Math in notes is drawn with KaTeX, and 0.16.47 has an advisory (GHSA-238p-pmpm-9mq7, low: a prototype pollution elsewhere in the page could get past its `trust` setting). 0.18.11 is the newest release the editor's math extension accepts. The editor's TipTap packages move together to 3.32.0.

### Fixed

- **Renaming a note through its title always moves the links to it.** The links are rewritten a few seconds after you stop typing, once the app has checked that no new note took the old name, and that check used the list of notes in the sidebar. When the window lost focus or another note was opened before that list caught up with the rename, or an older refresh of the list arrived late, the old name still looked taken and the links were left pointing at it, without a word. The check now asks the disk.
- **Text typed just before converting a vault is saved in the vault's new format.** A save prepared before a conversion and arriving after it was written as it was, so a note in a Markdown vault could end up holding HTML (or the reverse). Each save now says which format it was prepared for; one that no longer matches is refused and prepared again for the format the vault has now. An answer about the vault's format that comes back after a conversion is no longer remembered either.

## [1.8.0] - 2026-10-17

### Added

- **Help → Show Logs.** The app's background process now keeps a log file (`~/Library/Logs/Noted` on macOS, `%APPDATA%\Noted\logs` on Windows, `~/.config/Noted/logs` on Linux; two files of at most 5 MB). In an installed app its messages went nowhere, so a bug report had nothing to attach.

### Changed

- **An agent can no longer approve its own checkpoints.** `approve_agent_gate` refuses a gate that the workflow's approval mode requires (plan, action, review, release; all of them in manual) and says to approve it in Noted, from the Agent panel or the Workflows page. Before, an agent could approve its own plan or release and record the approval as coming from "user". It can still reject such a gate, and approve one that an autonomous workflow asked for on its own. Clients that relied on approving through MCP need the user to approve in the app.
- **Agent events name the MCP client that wrote them.** Events, transitions and decisions made through MCP are recorded as `mcp:<client name>`; an `actor` given by the caller is kept beside it as a label and no longer replaces it. `actor` is now optional in `append_agent_event`.
- **The MCP server's HTTP transport always requires a token.** Started by hand without `NOTED_MCP_AUTH_TOKEN` or `--auth-token`, it accepted every local connection, including from other users of the same computer. It now makes a token, keeps it in the vault's `.noted/mcp-http-token` (owner-only, not synced) for the next start, and prints where it is. When Noted starts the server nothing changes.

### Security

- **Dependency updates for known advisories.** The editor's TipTap packages move together to 3.31.4 (the core was held at 3.23.4 behind extensions at 3.28.0, and 3.23.4 has two advisories: GHSA-cp6q-959q-f8rh and GHSA-j95f-988m-3j2f); simple-git to 4.0.2 (three bypasses of its unsafe-command guard, GHSA-858h-whjf-mvg5, GHSA-g4wm-2vf7-vfgr, GHSA-x6jw-m9v5-85vh); the MCP SDK to 1.31.0. Your `GIT_*` settings (an SSH command, an askpass helper) still reach Git.
- **Word export only embeds images it can read safely.** The Word exporter carries its own copy of an image reader that loops for ever on crafted ICNS and HEIF images; only embedded PNG, JPEG and GIF images, recognised by their content, are passed to it now, and any other image is replaced by its description.
- **What ships is what was reviewed.** The MCP server's run-time dependency is installed from a committed lockfile instead of the newest matching version at build time; the release workflows run their actions by commit and the SBOM tool by exact version; the macOS release script builds only from a clean checkout of the release tag, after `npm ci`. Dependabot proposes updates, and CI fails on a dependency with a high advisory or a dependency tree that does not fit together.

### Fixed

- **A save never overwrites a version written meanwhile by something else.** If an assistant (MCP), a sync client or Git changed the open note after Noted read it, and your autosave came before Noted noticed, your text replaced theirs without a trace. Now the save notices: the other version is kept beside the note as "Note (other version)", as when a change is noticed while you type, and then your text is saved. If the other version cannot be kept, nothing is overwritten.
- **A note written by an assistant survives a power cut.** The MCP server wrote notes to a temporary file and renamed it, but without flushing it to the disk first, as the app's own saves do; Apple Notes imports were written in place. Both are now flushed and renamed.
- **An assistant can no longer stall the MCP server with one note.** Converting the checklists of a note sent through MCP took time growing with the square of its unclosed lists: a few megabytes kept the server busy for minutes. It is now one pass over the text, with the same result.
- **Preparing a pull request waits for a sync in progress.** Committing a single note, preparing a pull-request branch (which switches branches in your folder) and pushing it ran beside the background sync instead of after it.
- **Noted says when it cannot notice changes made outside it.** On some network and FUSE folders, and on Linux past the system's limit of watched folders, changes by another app, a sync client or Git were not noticed, with nothing saying so. The sidebar now says so, and the log records why.
- **A crashed window reloads instead of staying blank.** If the window's renderer crashed (a huge note, a GPU failure) it stayed blank until the app was quit; it is reloaded once (at most once a minute), and the reason goes to the log.
- **The MCP server is started again if it stops by itself.** When the server for HTTP clients stopped on its own (a port already taken, an error), connected assistants lost it until it was turned off and on; it is restarted up to three times in five minutes, later each time.
- **A note is never saved into another vault.** When the vault folder you chose was not there (a drive not connected, a cloud folder not synced yet) or was no longer allowed, every read and save went to the default vault instead and reported success, so an autosave could overwrite a note of the same name there while your vault never got the edit. Now nothing is written, the editor keeps your text and says the save failed, and the sidebar says which folder is not available. The list of allowed vault folders is also written so that an interruption cannot damage it.
- **Connect to Claude Desktop no longer replaces Claude Desktop's settings.** If its configuration file could not be read as JSON (a trailing comma, a comment), Noted replaced it with only its own entry, removing your other MCP servers. Now that file is left as it is and Noted says what to fix; when it does write, the previous version is kept as `claude_desktop_config.json.bak`, and the file is never left half-written.
- **An assistant connected from Settings works on the vault you have open.** The Claude Desktop entry and the snippets for Claude Code, VS Code and Codex started the server without naming the vault, so with a vault in a folder of your own the assistant read and wrote the default vault, which the app does not show. They now pass `--notes-dir`.
- **A Git command that stops answering no longer blocks every later commit and sync.** Commands from the Git panel and auto-commit had no time limit (a push to a remote that stopped answering waited for ever); they now stop after two minutes without output, like the background sync, and creating a pull request gives up after 30 seconds.

## [1.7.1] - 2026-10-17

### Fixed

- **The formatting bar stays on one row in a narrow window.** At 720 pixels it wrapped onto three rows and took about 100 pixels from the note. The buttons that do not fit now go, from the end, into a **⋯** menu.
- **The formatting bar, the share menu and the `/`, `[[` and `#` menus work with a screen reader and the keyboard.** The bar is a toolbar: Tab reaches it at one place, the arrow keys move between its buttons, and each format says whether it is on. The share menu is a menu: it opens with the focus on its first action, the arrow keys move, and Escape returns to the button. The suggestion menus are lists that the editor points at, so the highlighted choice is announced while you keep typing.
- **Closing the file picker of an import is not an error.** Cancelling Import vault showed a red "Cancelled".
- **Messages from the app's background process are in your language.** About 35 messages came only in English whatever the language of the app: a rename onto a name already taken, a folder that does not exist, Git (a missing or too long commit message, nothing staged, a note too large to compare), an export too large, an AI answer that stopped coming, an AI address that is not allowed, a vault conversion already running. They now follow the language chosen in Settings. Checks that only a bug could trigger stay in English, for whoever investigates it.

## [1.7.0] - 2026-10-17

### Added

- **A right-click menu.** Right-click did nothing anywhere in the app. In a note it now offers Cut, Copy, Paste, Paste as Plain Text and Select All; on a misspelled word, the spelling suggestions (picking one replaces the word) and Add to Dictionary; on a web link, Open Link and Copy Link. The quick-capture window has it too.
- **Zoom:** View → Zoom In, Zoom Out and Actual Size, with ⌘+ (or ⌘=), ⌘− and ⌘0.
- **Back and Forward** through the notes you opened: View → Back / Forward, ⌘[ and ⌘], and the mouse's side buttons. A note deleted since is skipped, and a renamed or moved note is followed.
- **Coming back to a note lands where you left it:** the caret and the scroll are put back (for the notes opened since the app started), instead of the top of the note every time.
- **The window reopens as you left it:** its size and place, maximized or full screen. A place on a screen that is no longer connected is not used; the window is centred instead.
- **Find and replace:** ⌘⌥F on macOS, Ctrl+H on Windows and Linux, or the arrow in the find bar. Replace changes the current match and moves to the next; Replace all (or ⌘↩) changes every match as one step to undo; each replaced word keeps its formatting. **Aa** matches upper and lower case.
- **⌘K links the selected text.** With nothing selected it is still Quick Open.

### Changed

- **A web link in a note opens with ⌘-click (Ctrl+click on Windows and Linux).** A plain click puts the caret in the link, to edit it, as in other editors; before, any click left the note for the browser. The pointer shows over a link while ⌘ or Ctrl is held. Links to your own notes (`[[…]]`) still open with a click.

### Fixed

- **No more "Object has been destroyed" error on macOS after closing the window.** The app stays open without a window there; when a note then changed on disk (a Git pull, a sync, an MCP client), the main process reported it to the closed window and stopped with an error dialog, which also kept the app from quitting.
- **The auto-commit no longer adds an empty commit every few minutes.** It committed at every interval even when no note had changed; it now commits only when something did (a deleted or renamed note included). When it fails, the app says so once, instead of only writing to its log.
- **Menus stay inside the window.** The share menu opened past the right edge of the window; the `/`, `[[` and `#` menus ran off the bottom on the last lines of a note (they now open above the line when there is no room below, and scroll); a tooltip at the edge of the window moves back inside it; Settings fits a window at its smallest height, with its title and Done visible.
- **The side panel's tabs are icons with their names as tooltips.** Their labels were cut ("AI Ass…", "Analyti…") in a panel that can be a fifth of the window.
- **Failures are said.** Tasks, global search and agent activity say when something could not be read, instead of an empty page, a spinner that never stops, or "no activity". Global search asks for two characters instead of showing nothing, and a note deep in folders keeps its title readable.
- **Git panel errors stay until you close them.** They vanished after six seconds, and an earlier timer could take away a newer error.
- **Escape no longer throws work away.** On a note prepared from a web page, or on AI changes under review, Escape now asks first; Cancel and Discard still close at once.
- **Approve all and Reject all ask first,** saying how many notes approving would delete, show their progress, and report failures in one message instead of one per change. Deleting a template of your own asks first too.
- **The sidebar works from the keyboard:** F2 renames the selected note or folder, and a folder's actions show when the keyboard is on it.
- **Readable colours.** In the dark theme, secondary text, the editor's placeholder and links were below the WCAG AA contrast of 4.5:1 (as low as 2.2:1); so were the light placeholder, sepia's secondary text and the success toast. Links now read at 5.2:1 or more with every accent colour in Settings, in both themes. Wikilinks, callouts and embeds follow the accent colour instead of a fixed purple.
- **Toasts no longer pile up:** at most three at once, the same message is not repeated, and they sit above the save status instead of covering it.

## [1.6.3] - 2026-10-16

### Fixed

- **Find in note shows what it found.** Every match is now marked in the note, and the one the find bar is on is marked more strongly. Before, only the current match was selected, and the selection is not drawn while typing in the find field, so "1/5" pointed at nothing visible. A phrase that is partly bold or partly a link is now found, and the matches follow edits made while the bar is open.
- **Creating a note or a folder keeps the sort you chose.** It used to switch the note list to the custom order, and that choice was saved.
- **The keyboard shortcuts window fits the window.** It was taller than an 800-pixel window, so its title, its close button and its last rows could not be reached. It now scrolls.
- **The word count and save status stay in the editor.** They were placed against the window, so with the side panel open they sat over the chat's input and its Stop button and caught their clicks. They now sit in the corner of the editor, and are hidden on Tasks, Vault health and the other pages.
- **History never restores a version other than the one selected.** Picking a version cleared nothing, so a version that could not be read, or was read slowly, left the previous one on screen under the new selection, and Restore wrote that. The preview now belongs to the selected version, a read error is said, and the confirmation names the version's time. The preview also has the editor's formatting (lists, headings, callouts), which it had lost.
- **Escape closes the dialog on top.** With a confirmation open over Settings or History, a refresh of the app could put Settings or History back on top, and Escape then closed it and left the confirmation alone.
- **Closing the Save dialog of an export is not an error.** It showed a red "Export cancelled" for ten seconds; now nothing is said. Markdown and PDF exports suggest the note's title as the file name instead of `Note`, and an HTML export writes the title into the page as text.
- **Callouts keep their colour in the dark theme.** Warning, danger and tip callouts were all purple.
- The AI settings explanation said the provider is "above"; it is below.
- **Quick Capture opens when asked again right after closing it.** Asked for while its window was still closing (Escape, then the shortcut again), it only focused the window that was going away, and nothing opened.

## [1.6.2] - 2026-10-16

### Fixed

- **Undo no longer reaches into another note.** One editor shows every note, and its undo history went on across a note switch: Cmd+Z in the note just opened brought back the previous note's text (or an empty page), autosave wrote it to the open note's file, and the title sync renamed that file after the other note, so the open note's own text was lost. The same happened after a note was reloaded because it changed on disk (a Git pull, an MCP client): undo put the replaced version back and saved it over the new one. The undo history now starts over when a note is opened or reloaded, and a test covers both.

## [1.6.1] - 2026-10-07

### Added

- **Import from Evernote** (#91): **Settings → Import → Import from Evernote** reads one or more `.enex` exports. Each file becomes a folder `Evernote/<notebook>/` of Markdown notes (or HTML, in an HTML vault) with their dates, tags, source address and author as properties, check boxes as a task list, images stored once in the attachments folder, and other files kept there and linked. What did not come across whole is said: encrypted text, an attachment missing from the export, a file over the size limit, dropped styling. The dialog counts them and a report note `reports/Evernote import <date>.md` lists them. The export is read as a stream, so a very large notebook is not held in memory. Logseq follows in its own change.
- **More AI providers, and no model names written into the app** (#188): Settings → AI lists the cloud services (OpenAI, Anthropic, Google Gemini, OpenRouter, Groq, Mistral AI, DeepSeek, xAI, Together AI, Fireworks AI, Cerebras, Hugging Face, Perplexity) and the ones on your own computer (LM Studio, Ollama, Unsloth Studio, llama.cpp server, vLLM, Jan); choosing one fills in its address, and your own address stays available. The labels no longer carry a model version, and the app no longer falls back to a model that may have been retired (`gpt-4o`, `claude-3-5-sonnet`, `gemini-1.5-pro`): **Detect models** now works for every provider and lists what the service offers today, and a cloud service with no model chosen says so. An OpenAI-compatible server on this computer is listed as soon as you choose it, is sent your text as written, and does not need a key unless it was set up with one.
- **Quick capture can go to the daily note or an Inbox** (#94): the capture window has a **Save to** choice: a new note (as before), today's daily note (a time-stamped line at the end of its first section, creating the note with its usual sections if there is none), or an `Inbox.md` note. The last choice is remembered. A note that is open in the editor picks the line up instead of keeping a stale copy, and the version before a capture is kept in the note's history. The window now speaks the language of the app.
- **Notes from a source** (#79): **File → Note from a web page or text…** (and a button above the note list) turns a web address or pasted text into a note in `sources/`: a summary and key points from your model, the address, the hash of the text, the time and the model as properties, and suggested links to your own notes (found by the retrieval from #75, earned by sharing a real word or being close in meaning) that you keep or drop one by one before anything is written. **Only with a model on this computer** refuses a cloud model before anything is fetched or sent. The page is fetched by the main process behind an SSRF guard that checks the address at connect time and at every redirect (nothing on this machine or in a private network, cloud-metadata included), with size and time limits, and read without running a script. PDFs are not read yet: they need a PDF library that the viewer (#92) will need too. See [Notes from a source](https://fabriziosalmi.github.io/noted/guide/sources).
- **Prompts as notes** (#77): a note in `prompts/` is a reusable instruction, with `name`, `scope` (`selection`, `note` or `any`), `mode` (`replace`, `insert`, `append`) and `description` as properties and `{{selection}}`, `{{note}}` and `{{date}}` in the text (filled in once, so a selection that contains `{{note}}` stays as typed; a backslash writes one literally). They are in the **AI bar** (a Prompts menu with **New prompt**; a rewrite goes through the review from #76, and a prompt that does not use the selection never replaces it), after a **`/`** in the editor (those that work without a selection), and for agents as **MCP prompts** (`prompts/list`, `prompts/get`, under the access policy). Edits apply at once: the note is read when the prompt is used. See [Prompts](https://fabriziosalmi.github.io/noted/guide/prompts).
- **Vault health** (#78): a page in the sidebar (and a report note in `reports/`) that checks the whole vault, with no model involved: links to notes or headings that do not exist (with a "did you mean" when one note is clearly the one), isolated notes, identical and near-duplicate notes, notes with the same name in different folders, notes untouched for a year (90 days to 2 years), empty notes, and long notes without a `summary`. Each finding has the fixes that fit it: point the links at the note that was meant (the rewrite a rename uses), create the missing note, archive a stale one (links are kept), trash copies or an empty note (after asking, to the system trash). A summary can be suggested by the model for a note that lacks one: it is shown to be edited, and only then written to the `summary` property. **Save as a note** writes `reports/Vault health <date>.md`; reports are left out of the next check, so they neither connect the notes they list nor count as broken links. Notes in `Archive/` and daily notes are not reported as stale or isolated. 5,000 notes are checked in a fraction of a second after the first scan. See [Vault health](https://fabriziosalmi.github.io/noted/guide/vault-health).
- **Read an AI rewrite before it replaces anything, and approve part of an agent's change** (#76): **Expand**, **Shorten**, **Refine**, **Translate**, **Tone**, **Bullets** and a custom instruction on a selection now open a review of the proposal against your selection, line by line, with the changed words marked. Each change is kept or dropped on its own (Keep all / Drop all), Apply puts in your text with the kept changes made, Discard changes nothing, and if the selected text changed while the model worked nothing is replaced. Settings → AI → *Review AI edits before applying* turns it off. The same review is now in the agent inbox: a change to an existing note is a list of changes, **Approve 2 of 3** writes the note with only those made (a dropped one stays as it was; the journal records what was written), and a new note or a deletion stays all-or-nothing. The text sent to the model for a rewrite now keeps paragraphs apart (blank line), as the review compares them.
- **Citations in the chat, and a vault-only mode** (#74): the open note and the sections found for a question are numbered in what the model is shown, and it is asked to cite them as `[n]`. The markers become links and the cited sources are listed under the answer (`Note › Heading`); following one opens the note at that section and marks the passage for a few seconds (a marker, not a selection: typing cannot replace it). Numbers the model invents are removed. **Vault only** (book button in the chat header, and Settings → AI) tells the model to answer from the sources alone, offers only sections that share the question's words or are close in meaning, does not ask the model at all when nothing in the notes bears on the question, and marks an answer that cites nothing. Earlier answers are sent back without their markers.
- **Retrieval by section, with embeddings that are kept** (#75): the chat now gets the sections (text under a heading, with its place: `Note › Heading`)
  that best answer a question, from the whole vault, instead of the first 1,500 characters of whole notes. Words (BM25) and meaning (embeddings) are
  merged by reciprocal rank fusion; without vectors it is the words alone. Vectors live in `.noted/embeddings/` (one append-only file per model, not
  synced by Git), keyed by the hash of each section's text: editing a paragraph re-embeds that paragraph, moving a note re-embeds nothing, and nothing
  is embedded again after a restart. Sections go to the provider in batches (before: one request per note, every session), in the background, with a
  status line and **Rebuild index** in Settings. A model swapped under the same name (vectors of another size) is detected and starts over. **Candidate notes per question** now sets how many notes the word ranking looks into; the renderer's own per-note TF-IDF re-ranking is gone.
- **Answers stream in, with a Stop that stops the provider** (#73): the chat shows the answer as the model writes it, for OpenAI, Anthropic,
  Gemini, OpenRouter, LM Studio, Ollama and OpenAI-compatible servers (Server-Sent Events, or JSON lines for Ollama). **Stop** closes the request at
  the provider, not only the waiting, and keeps what had been written; an answer that fails half way keeps its part. The request is made by the
  main process as before, with a 60 s limit on silence instead of on the whole answer.

### Fixed

- **The quick-capture window works in the installed app.** Its script was inline, which the production content-security policy refuses, so the Save button, the close button and <kbd>⌘↩</kbd> did nothing outside a development run. The script is now a file and the buttons are wired in it. Escape is also answered by the app itself, so the frameless window can never be left without a way to close it, and a test now opens it and closes it both ways.
- **The API key field kept only the last character you typed.** Every keystroke stored the key and then emptied it from the field, so the field rejected typing and the main process held a single character; a pasted key showed an empty field and was not used until the next start. The key now stays in the field and in memory as typed (it is still stored encrypted by the main process and never written to the settings file), and the OpenAI-compatible provider, which needs one, has the field.
- **The quick-capture window works in the installed app.** Its script was inline, which the production content-security policy refuses, so the Save button, the close button and <kbd>⌘↩</kbd> did nothing outside a development run. The script is now a file and the buttons are wired in it.
- **Masked values are restored in the answer.** Until now the model's reply could contain `[EMAIL_1]` and it stayed that way, in the chat and in
  the text written into your note by the AI actions and slash commands (a rewrite of a selection with an address in it left the placeholder in the
  note). One masker now serves a whole conversation (a placeholder means one value, and counts across messages: before, `[EMAIL_1]` in two messages
  could be two addresses) and the answer is restored locally, also when a placeholder is cut in two by the stream.

## [1.6.0] - 2026-10-07

### Added

- **A board for agent workflows** (#88): **Workflows** in the sidebar shows a workflow's tasks by state, which task waits for which (and for what that is missing, or looped), and the gates that wait for you, with Approve and Reject (the reason is recorded). It uses the same engine and notes as the Agent panel and the MCP tools, and refuses a decision made on a board that is out of date. See [Agent workflows](https://fabriziosalmi.github.io/noted/reference/agent-workflows#the-workflows-board).
- **A command line** (#87): `noted list | read | search | create | append | daily | tasks | tags | backlinks | properties`, with `--json` and clear exit codes. It runs the MCP tools' own handlers, so the access policy, the agent journal and staged changes apply to it as to an agent. Built by `npm run build:mcp` as `dist-mcp/noted-cli.cjs` (also the package `bin`); Settings → MCP shows a shell alias. It needs Node.js 20+: a single self-contained binary is not shipped (the app's `runAsNode` fuse stays off, and a Node single-executable build that was tried failed when creating a note). See [Command line](https://fabriziosalmi.github.io/noted/reference/cli).
- **MCP over Streamable HTTP** (#83): the remote transport is now Streamable HTTP at `/mcp` (the 2025-03-26 specification), with one session per
  connection, the same bearer token (now also as `Authorization: Bearer`), loopback binding and Host/Origin checks. The older `/sse`
  endpoint is off by default and kept for one release behind **Settings → MCP → Also serve the older SSE endpoint** (or `--legacy-sse`;
  `--transport sse` still works, with a deprecation warning). Fixes found on the way: concurrent SSE clients no longer take the server from
  each other, and `[::1]` is recognised as a local host.
- **MCP graph tools and resources** (#82): `get_backlinks`, `get_outgoing_links`, `list_tags`, `list_by_tag`, `get_properties` and `query_notes`
  (frontmatter queries with the same filters and sort as a table view), and every readable note as a resource at `noted://note/<path>`
  (list, template, read). They follow the app's link rules (aliases, bare names) and the agent access policy: a hidden note is neither
  linked from nor linked to, as far as an agent can tell.
- **Agent journal and Agent activity** (#84): every change an assistant makes through MCP (create, update, edit, delete, restore, the workflow
  tools, and the approval of a staged change) is recorded in `.noted/journal/` with who, when, which tool and note, and the hash and text of
  the note before and after; a write that cannot be recorded is not made. A new **Agent activity** page lists the changes by session,
  filterable by assistant, kind and note, with each difference, and can **undo** one change or a whole session (refused, with the note left
  alone, if the note has changed since the assistant left it; the version replaced is kept in history, and the undo is recorded too). Entries
  are hash-chained, so an edited, removed or forged entry is shown.
- **Staged writes: approve what an agent changes** (#85): a folder can be set to *staged* (Settings → MCP → Agent access). There an
  assistant can read, but `create_note`, `update_note`, `edit_note` and `delete_note` are held instead of made, and the agent is told
  they are staged, not applied. A badge in the title bar counts what waits; the review shows each change as a difference with Approve /
  Reject (and all at once). Approving makes the change (version before kept in history, deletion to the trash); a note changed since
  the agent saw it refuses the approval, so nothing is overwritten.
- **Per-folder MCP access** (#86): Settings → MCP → Agent access (and `.noted/mcp-policy.yaml`) gives assistants *hidden*, *read-only* or
  *read-write* access to the vault and to each folder, the most specific winning. Every MCP tool enforces it: hidden notes are not
  listed, searched (nor excerpted), counted among tasks or trash, and read or change as "not found", like a note that is not there;
  read-only notes cannot be written, deleted or restored over. It follows symbolic links to the real location, ignores case and
  Unicode form, applies to the next request, and an unreadable policy closes everything with a clear message instead of guessing.
- **Tasks across the vault** (#71): a **Tasks** page (top of the sidebar's Views section) lists every `- [ ]` / `- [x]` item of your
  Markdown notes, soonest due first (`📅 2026-10-10`, `due:: 2026-10-10`). Filter by status, due date (overdue, today, next 7 days,
  none), folder, tag and text; the list follows the notes live. Tick a task and it is ticked in its note (one character, the rest of
  the file untouched, version kept in history; refused if the line is no longer that task). The MCP server gets `list_tasks` with the
  same filters, returning each task's note and line.
- **MCP `edit_note` and optimistic concurrency** (#81): agents can change part of a note without overwriting it. `read_note` now returns an
  `etag` (a fingerprint of the stored text); `edit_note` needs it back (or the modified time) and, when the note has changed since,
  writes nothing and returns the current note with its new etag so the edit can be redone on it. Operations: replace exact text (unique
  match, or `replace_all`), replace the text under a heading (sub-sections kept unless asked), append to a section. The rest of the note
  stays byte for byte, and an edit that would break the frontmatter is refused. `update_note` accepts `expected_etag` as well; `create_note`
  and `update_note` return the new etag.
- **Views, documented** (#27): the Views page now says how views compare with Notion databases and what they deliberately do not do
  (relations, rollups, formulas, real-time collaboration, declared schemas, other layouts).
- **Properties panel** (#66): a **Properties** tab in the right panel for the open note: each frontmatter property in the editor for
  its type (text, number, date, checkbox, list, link), add (name suggested from the vault, with a type), edit and remove, written with
  the same byte-preserving writer as the views. A new **link** type for `"[[Note]]"` values: shown as the note's name, opens it, counts
  as a backlink, and follows when the note is renamed (Markdown vaults); views show links the same way. What is typed in the editor
  is saved before a property is written.
- **New notes from a view** (#25, Views): **New note** on a view, and **Add card** on a board column, make a note and open it for
  writing. It starts inside the view: in the view's folder, with its tag, with the property of every "is" filter and, on a board, the
  column's value, so it shows in the view straight away.
- **Board view** (#24 and the layout switch of #26, Views): the Table / Board buttons on a view. A board is a column for each value
  of a property (most used first, "No value" last; the columns you keep come first in your order, can be added, moved and removed when
  empty) and a card per note; a card opens its note. Dragging a card to another column, or picking the column from the card's menu
  (keyboard-friendly), rewrites that property in the note, and only that. Moving a card keeps the columns that were showing. Lists
  (tags) put a note in several columns, so their cards are not movable.
- **Edit a property in a view's table** (#23, Views): double-click a cell (or press Enter on it) and the property changes in the
  note's file; a checkbox toggles with a click; empty removes the property; numbers and lists are read as such. Only that one
  property is rewritten, in the note's own text: comments, quoting, order, spacing and every other byte stay exactly as they were
  (a property test over thousands of random edits pins it), and the version before is kept in the note's history. If the file has
  another value than the one shown, nothing is written and the cell shows the current value. Broken YAML or a property it cannot
  edit faithfully (an anchor, a nested mapping) is refused, never rewritten. Works in Markdown and HTML vaults.
- **Filter and sort for views** (#22, Views): a Filter & sort panel on every view. Filters offer the tests that fit the property's type
  (text, number, date, choice, checkbox, list) with the property's own values to pick from; a filter with no value yet hides nothing;
  several sort keys, each ascending or descending. The count on the view follows as you edit, and everything is saved in the view.
- **A Views section in the sidebar** (#26, Views): make a view, open it in place of the note (the note stays loaded behind it),
  rename, duplicate or delete it (deleting never touches a note), choose its source (all notes, a folder, a tag) and its columns, sort
  by clicking a header. Views are saved in `.noted-views.json`. The board layout and the filter builder follow. New docs page: Views.
- **The table view and the query behind it** (#21, Views): a view's rows are the notes of its source (all notes, a folder at any depth,
  or a tag), kept if they pass every filter (equals, contains, empty, greater/less, before/after a date, checked, list contains; a note
  with no value fails a positive test and passes a negative one; an unfinished filter lets everything through), ordered by any number
  of keys (numbers by size, text without caring about case, `item 9` before `item 10`, notes with no value always last). Shown as a
  table: the note's name first (it opens the note), then the chosen fields, typed cells (numbers aligned right, checkboxes, list items
  as chips), a click on a header sorts. Not reachable from the sidebar yet; the Views section comes next.
- **Field types for views** (#20, Views): from the frontmatter alone the app works out which fields exist and what each is: text,
  number, date (`2026-10-06`, with a real month and day), true/false, a list, or a choice (a few different words, or many that repeat),
  with the values in use and how many notes use each, most used first. Notes that disagree about a field (numbers and words, a date
  and "next week") make it text and are marked mixed, never an error. These drive the column pickers, cell editors, filters and
  board columns that come next.
- **Saved views: the model and where they live** (#19, Views): a view is a saved query over the notes' frontmatter (where its
  rows come from: all notes, a folder or a tag; filters; sort; a board's grouping field; table columns; table or board). Views are
  kept in `.noted-views.json` at the top of the vault, so they travel with the notes and sync through Git (the file is plain,
  stably ordered JSON, a small diff per change); a file edited by hand or damaged is read defensively and never stops the app.
  Create, rename, change, duplicate and delete are in place, saved in order; the screens come next.
- **Frontmatter field index** (#18, foundation of Views): the vault index now keeps each note's frontmatter as typed fields
  (text, number, true/false, empty, lists; a date stays the text it was written as) and the app holds them for the whole vault,
  kept current as notes are saved, renamed, deleted or changed on disk. Nothing to see yet: the table and board views build on it.
  Plain `key: value` blocks are read directly (indexing 10,000 notes with properties costs no measurable time), anything else by the
  YAML library, and a property test pins that both give the same answer.

## [1.5.0] - 2026-10-06

### Added

- **Renaming a heading updates the links to it** (#67, part 3): when a heading is renamed and the caret moves on, the
  `[[Note#Old heading]]` links in other notes (by name or alias, alias text kept) follow to the new text, under the same Always /
  Ask / Never setting as a note rename, each changed note with a history snapshot. Together with parts 1 and 2 this closes #67.
- **Embeds** (#67, part 2): `![[Note]]`, `![[Note#Heading]]`, `![[Note#^block-id]]` and `![[image.png|300]]` show what they point at,
  in place under the line, read-only (never saved into the note); a click opens the source at that place. A missing target says
  so. The embedded HTML is sanitized, and an embed inside an embedded note is not expanded, so a note that embeds itself cannot loop.
- **Heading and block links** (#67, part 1): after `[[Note#` the autocomplete lists the note's headings, and following
  `[[Note#Heading]]` or `[[Note#^block-id]]` opens the note with the caret on that heading or block, scrolled into view (also
  within the same note). Headings match whatever the case or spacing, `[[Note#Part#Detail]]` finds the heading under its parent.
- **Search that scales** (#72): measured on a 10,000-note vault (25 MB) the vault index builds in about 0.3 s, the full-text index in
  about 0.6 s, a search answers in under 10 ms, and the index takes about 75 MB; at 20,000 notes it is still under 1.5 s. The MCP
  server's search index had a far lower ceiling (1,500 notes, 50 MB), which left the oldest notes of a big vault unsearchable by an
  agent; it now has the app's own bounds (20,000 notes, 200 MB, 20 MB a note) and, after the first build, reads again only the notes
  whose modification time moved. `npm run bench:index` runs the benchmark; a CI check runs it on every change to the indexes, fails over
  the budgets (2 s cold start, 50 ms search p95) and fails when a measure is more than 20% slower than the code the change started from.
- **Unlinked mentions** (#69): the Connections panel lists notes that write this note's title or an alias as plain text without
  linking to it, with the line they appear in, and **Link** turns the mention into a `[[link]]` in one click (the note's earlier text goes
  to its history). Code, links, URLs, tags, math and front matter are never mentions. Found through the search index, so no note is read
  unless it is a candidate.
- **Outline panel** (#70): the right panel's new **Outline** tab lists the open note's headings, indented by level; click one to jump
  to it. The heading you are in is highlighted, following the cursor and the scroll.
- **Aliases** (#68): a note's frontmatter `aliases:` (Obsidian's) are other names it answers to. `[[Start]]` opens the note that has
  that alias and counts as one of its backlinks, and Quick Open matches aliases and shows the one that matched. A note's own name
  always wins over an alias.
- **Nested folders** (#65): folders to any depth (16 levels), shown as a tree in the sidebar: indented under their parent, collapsing hides
  everything under a folder, a search keeps the folders above a match. **New folder inside** a folder, and **drag a folder onto another**
  (or onto the empty list) to move it with everything in it; the links to the notes in it follow. Notes in deep folders of an Obsidian
  vault now show up. Deleting a folder keeps what is in it, moving it up one level.
- **Compare a changed note with its last version, and stage notes one by one** (Git panel → Changed notes). The comparison reads as text:
  changed lines with context, and the words that changed highlighted inside a rewritten line; notes stored as HTML are shown as Markdown so only
  the text differs. **Stage** / **Unstage** per note, and **Commit staged** commits exactly those.
- **Open an Obsidian vault where it is.** Point Noted at the folder (Settings → Sync → Choose custom folder): it is read as Markdown,
  `.obsidian/` and `.trash/` are ignored, nothing is rewritten, renamed or added by opening notes, and only a note you edit is written.
  Links resolve the way Obsidian resolves them (`[[Plan]]` finds `Work/Plan.md`, case does not matter), for backlinks, following a link and
  renames alike, and pasted images go to Obsidian's attachment folder when it names one. Notes in folders more than one level deep are not
  shown yet.
- **Convert your vault to Markdown** (Settings → Editor → Note format). Notes made by earlier versions are HTML inside `.md`
  files; this turns each into ordinary Markdown that Obsidian, VS Code and Git diffs read well. It shows a report first and
  changes nothing until you confirm, makes a zip copy of every note and keeps each note's old text in its history, rewrites the
  notes one by one (any failure puts everything back), and can be undone with **Convert back to HTML**. Nothing converts by itself.
- **The MCP server and the importers follow the vault's format.** In a Markdown vault an assistant's notes are stored as
  Markdown (HTML it sends is converted), appending leaves the existing text untouched, agent workflows keep their metadata in
  a `json` code block, and writes wait while the app is converting.

- **`read_note` returns structured content** (MCP): the parsed YAML frontmatter, the raw frontmatter block, and the body, with a
  `schemaVersion` (2). In a Markdown vault the note is returned once, as Markdown, instead of as plain text plus HTML, which is
  far fewer tokens for an agent. HTML vaults keep the previous text layout; the new fields are additive.

### Fixed

- **The update dialogs, the menu bar and the file dialogs now speak the app's language** (English, Italian, German, Spanish, French,
  Portuguese). They were English whatever the setting. The menu changes as soon as you change the language, and the next start shows
  it in that language straight away.
- **"Reveal in Finder" and the Claude Desktop hint are right on Windows and Linux**: "Show in Explorer" / "Show in file manager", and the
  configuration path of that OS.
- **Initializing a Git repository failed on a computer with no Git identity** (a fresh machine, or a new user). The fallback identity was never
  set because its check could not tell "not set" from "set". It is now set when missing, and an identity you already have is left alone.
- **Opening a note no longer saves it.** The editor used to write back the text it had just loaded, which changed the file's modification
  time and added a history snapshot for a note you had only looked at.
- **A link by bare name finds the note in a folder** (`[[Plan]]` for `Work/Plan.md`) instead of offering to create a new, empty `Plan`.

### Changed

- **Folders at any depth, and folder operations that keep what is in them** (#65, second part). The sidebar lists every folder by its path,
  empty ones too. Renaming a folder moves the notes under it at any depth and the links to them follow, and a folder can be moved under
  another. **Deleting a folder now moves everything in it up one level** (into the folder above, the top level for a top-level folder)
  instead of flattening it to the top; files that are not notes are moved too instead of being destroyed; a folder holding a hidden item
  that is not system litter is refused; and if a move fails half way, what already moved is put back. Imported folders keep their structure.
- **Internal: notes can sit in folders at any depth** (#65, first part: the foundations). One path rule now covers the app, the MCP server and Git
  (`.md`, up to 16 levels, nothing hidden, no traversal), one vault walk lists notes for the index, the search and the MCP server, and the
  MCP `list_notes`, `create_note`, trash and restore work at any depth. The sidebar still shows one level until the next parts land.
  Closes a hole that lifting the old depth limit would have opened: a symbolic link in a folder above a new deep note could have carried an
  MCP write out of the vault.
- **Internal: converting a vault between HTML and Markdown** (#60, second part): a dry-run report per note, a verified zip
  backup plus each note's old text in its history, notes written and read back one by one (any failure restores everything),
  the format marker changed last, resumable, and reversible. Typed `[[links]]` are now kept as links through the Markdown
  codec. Handlers and tests only: there is no button yet, so no vault is converted until the last part lands.
- **Internal: the app can read and write a vault stored as Markdown** (#60, first part). A vault carries its note format
  in `.noted-vault.json`; for one marked `markdown` the app opens notes as rich text, saves them back as Markdown
  (frontmatter untouched), indexes, searches and previews them, and writes quick captures in that format. No vault is
  marked yet, so nothing changes for anyone until the migration lands. The editor is now built from the same document model as
  the codec, so callouts, raw Markdown blocks, loose lists, table alignment and a code fence's full info string are part of it.
- **Internal: the Markdown codec** (`shared/markdown/`, #59), the converter between Markdown text and the editor's
  document chosen in ADR 0001. Not connected to the app yet, so notes are still stored as before. It covers
  CommonMark, GFM tables and task lists, fenced code, wikilinks and embeds, highlights, math, callouts, comments and
  raw HTML/footnotes, keeps frontmatter byte for byte, and is checked by 237 golden cases and by generated
  documents (100,000 per run) that must read back identical. A 1 MB note converts in about half a second.

## [1.4.0] - 2026-10-05

### Added

- **Automatic git sync** (off by default): Git panel → Sync. Every few minutes
  or after you stop typing, plus after launch and on window focus, Noted commits,
  pulls and pushes the notes repository. It never force-pushes, never puts
  conflict markers in your notes, and pauses when the same note changed on both
  sides; a three-way merge view (Git → Resolve conflicts…) lets you choose per
  part, or edit by hand. The title-bar Git badge shows the sync state.
- **Renaming a note keeps the links to it working.** Renaming or moving a note,
  and renaming or deleting a folder, now rewrites `[[Old]]`, `[[Old|alias]]` and
  `[[Old#Heading]]` in every other note on disk (atomic writes, and a history
  snapshot of each changed note so it can be undone). Retitling a note rewrites the
  links once, when you move on, not at every pause. New setting: Update links when
  renaming (Always / Ask / Never).
- **Pasted and dropped images are stored as files, not as base64 in the note.**
  They are saved to `attachments/` (configurable) under a content-hash name, and
  the note keeps a relative path, so notes stay small, under the full-text size
  limit, readable in Git diffs and light for MCP clients. The app serves them
  through `app://` under the same vault confinement as everything else. Settings →
  Editor → "Move embedded images out of notes…" migrates existing notes (report
  first, history snapshot per note). Deleting a note offers to remove the images
  only it used. PDF/HTML/Word/Markdown exports, printing and gists embed the images
  again so they stand alone, and "Export vault" now copies attachments too.
- **SBOM and provenance for every release**: publishing a release now attaches a
  CycloneDX SBOM, a cosign-signed `SHA256SUMS`, and GitHub artifact attestations
  for all installers. See "Verify your download" in the installation guide.
- **Electron E2E tests in CI on macOS, Windows and Linux** (Playwright
  `_electron`): open vault, edit, rename, search, quit-flush and the update
  check, with failure screenshots and traces as artifacts. `npm run test:e2e`.

### Changed

- **MCP `delete_note` is no longer permanent**: it moves the note to
  `.noted/trash/`, with new `list_trash` and `restore_note` tools and a retention
  setting (Settings → MCP, default 30 days). `.noted/` is ignored by the watcher
  and by Git sync.
- **The AI chat only saw the 100 most recent notes.** Retrieval now asks the
  main-process search index (BM25 over the whole vault, kept current by the app's
  own writes and the file watcher) for candidate notes when a question is sent,
  and re-ranks only those — lexically or, if enabled, with embeddings. Opening the
  chat panel no longer re-reads notes. The index itself now covers vaults of up to
  20,000 notes (it was 1,500, read all at once), counts text rather than embedded
  image bytes, and reads with bounded concurrency. The "Max notes" setting became
  "Candidate notes per question".
- **Tags, "Same project" and backlinks after a restart or an external edit**:
  links and tags now come from one index of the whole vault in the main process,
  built at startup and kept current by the app's own changes and the file watcher.
  Before, tags were only known for notes saved this session, links only for notes
  opened at least once (so backlinks were incomplete for imported vaults), and the
  link cache was dropped when localStorage filled up. `[[Note|alias]]` and
  `[[Note#Heading]]` now count as links to `Note`, and a link's `#Heading` is no
  longer read as a tag.
- **Internal: the main process is split into modules.** `electron/main.ts` went
  from 1,900 lines to a 130-line bootstrap; IPC handlers now live in
  `electron/ipc/` by area and shared state in `electron/core/`. No behaviour
  change: a new test pins every IPC channel, and the whole `electron/` folder is
  now type-checked in strict mode. The two PDF/print export windows now set
  `sandbox: true` explicitly (it was already the default).
- **Internal: translations are JSON files, loaded on demand.** Each language is
  `src/locales/<lang>.json`; English ships with the app and the other five are
  separate chunks fetched the first time they are needed (the saved language is
  loaded before the first paint). The main renderer bundle shrinks by about 160 KB
  (46 KB gzipped). The locale-parity test now also checks for empty values and
  that every translation keeps the `{placeholders}` of the English text.

### Fixed

- A note changed on disk while it was open (by a sync, an MCP client or another
  device) was only flagged, and the next autosave overwrote it with the stale
  editor text. It now reloads, or — if you were typing — keeps your text and
  saves the other version beside it.
- **The version in the sidebar showed Electron's, not Noted's, when run from source**
  (e.g. `v42.10.0`). It now reads the project's `package.json`
  when the app is not packaged; installed builds were never affected.
- **Linux: the app could freeze while git sync merged.** Node's recursive file
  watcher on Linux watched `.git` too and locked up the whole app when git
  created and removed its temporary worktree there. The vault is now watched
  folder by folder, skipping hidden folders (`.git`, `.noted`, `.noted_history`).
- CHANGELOG link references now exist for every version (they were missing for
  1.3.5 and 1.3.6, and `[Unreleased]` compared from v1.3.4), the missing
  1.3.1–1.3.3 sections were written from the commit history, and the package
  description no longer says macOS-only. `scripts/check-changelog.mjs` runs in CI
  and at the start of `release.sh` so they cannot drift again.

### Security

- The `app://` protocol handler decoded the request path after joining it to the
  bundle directory, so a percent-encoded slash (`..%2F..%2F`) could escape the
  bundle. Paths are now resolved first and must stay inside it.
- **Electron hardening**: `sandbox: true` is now set explicitly on every window,
  and the packaged app ships with the RunAsNode and NODE_OPTIONS fuses off and
  ASAR integrity validation plus load-only-from-ASAR on. The MCP remote-access
  server now runs as an Electron `utilityProcess` instead of a child spawned with
  `ELECTRON_RUN_AS_NODE`, which the RunAsNode fuse disables.

## [1.3.6] - 2026-09-29

### Fixed

- **"A JavaScript error occurred in the main process" (write EPIPE) during the
  update check**: electron-updater logged through bare `console`, and a
  `console.info` to a dead stdout throws EPIPE synchronously, killing the main
  process. Its chatter is now routed through the app logger behind a guard, a
  stdio EPIPE guard is installed first thing in the main process, and an app
  running straight from the mounted DMG (`/Volumes`, read-only) no longer
  attempts to self-update — a manual check explains to move Noted to
  Applications instead.

## [1.3.5] - 2026-09-29

### Fixed

- **Print with `⌘P` / `Ctrl+P` on all platforms**: the shortcut opened Quick
  Open instead of printing, so the system print dialog was unreachable by
  keyboard (notably on macOS, where `⌘P` is the universal Print shortcut).
  `⌘P` / `Ctrl+P` now prints the current note via the **File → Print…** menu
  entry (system dialog in Electron, `window.print()` fallback on web), and
  Quick Open moves to `⌘K` / `Ctrl+K`.

## [1.3.4] - 2026-09-16

### Fixed

- **List numbers and bullet markers visibility**: Restored missing list styles for ordered (`<ol>`) and unordered (`<ul>`) lists in the editor (`.ProseMirror`) and preview containers, resolving an issue where list markers were hidden due to CSS reset.
- **Enhanced list paste handling**: Automatically detect and parse plain-text markdown lists into native list blocks upon pasting.
- **Remote model endpoints** are no longer silently downgraded to plain `http`.
- **History modal** no longer fails when there is no active note.
- **Task list preservation**: Convert GFM task lists into interactive Tiptap checkboxes on note open, paste, and serialization back to Markdown via Turndown.

## [1.3.3] - 2026-08-03

### Fixed

- **Windows and Linux polish**: window controls and the default frame off macOS,
  case- and Windows-safe file names, macOS-only share actions hidden elsewhere,
  and a warning when the Git token cannot be stored encrypted.
- **Accessibility**: Ctrl/Shift shown instead of ⌘/⇧ in shortcut hints off
  macOS; labelled AI-setup fields in Settings, toolbar and inputs.
- **Embedding cache** is capped, and the history modal is sized sensibly.

### Changed

- Autosave no longer rescans the whole vault.

## [1.3.2] - 2026-08-03

### Fixed

- **macOS auto-update**: releases now ship the update `.zip` that Squirrel.Mac
  applies in place; with only the DMG, the in-app update failed.

## [1.3.1] - 2026-08-03

### Fixed

- **Release metadata**: `latest-mac.yml` is regenerated after the DMG is stapled,
  so its hashes match the shipped files; `release.sh --notarize-only` added.
- Pre-release audit fixes: contrast, toast timer, history modal, SSRF hardening
  and accessibility.

### Security

- Documented that Windows and Linux auto-updates are verified by checksum but not
  yet code-signed.

## [1.3.0] - 2026-07-29

The first cross-platform release, and the first that keeps itself up to date.

### Added

- **Windows and Linux builds.** In addition to the signed and notarized macOS
  DMGs, each release now ships a Windows NSIS installer and Linux `AppImage` and
  `.deb` packages (x64 and arm64), built in CI.
- **Automatic updates.** Noted checks for new releases on launch and offers a
  one-click update; downloads are opt-in and never happen silently. A manual
  **Check for Updates…** is available from the app menu (Help menu on Windows and
  Linux). Package-managed installs defer to the package manager.
- **Help menu** with links to the documentation, release notes, and issue
  tracker.
- Repository README now shows the editor, a demo video, and search / quick-open,
  generated from a deterministic, seeded demo harness.

### Changed

- Cloud-folder detection (iCloud, OneDrive, Google Drive, Dropbox), the MCP
  server's default vault location, and the Claude Desktop config path are now
  resolved per platform instead of assuming macOS.
- Documentation and the install guide now cover macOS, Windows, and Linux.

## [1.2.5] - 2026-07-28

- Honour the vault-root allowlist on import and cloud activation.
- Stop delete-folder from overwriting same-named root notes.
- Translate the main process out of Italian; register a single link extension.

## [1.2.3] - 2026-07-24

- Live sidebar refresh, honest embeddings, and editor + AI upgrades.

## [1.2.2] - 2026-07-20

- Stop bundling `jsdom` so the MCP server starts standalone.
- Keep the strict CSP scoped to production builds; add a shared privacy notice.

## [1.2.1] - 2026-07-19

- Notarize and staple the DMG itself, not just the `.app`.
- Native macOS application menu; ⌘P finds notes by content; clicking a wikilink
  to a missing note now creates it.

## [1.2.0] - 2026-07-19

- First public release: local-first Markdown/HTML notes with wikilinks,
  backlinks, full-text search, multi-provider AI, Git integration, export, quick
  capture, and a built-in MCP server.

[Unreleased]: https://github.com/fabriziosalmi/noted/compare/v1.10.0...HEAD
[1.10.0]: https://github.com/fabriziosalmi/noted/compare/v1.9.1...v1.10.0
[1.9.1]: https://github.com/fabriziosalmi/noted/compare/v1.9.0...v1.9.1
[1.9.0]: https://github.com/fabriziosalmi/noted/compare/v1.8.0...v1.9.0
[1.8.0]: https://github.com/fabriziosalmi/noted/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/fabriziosalmi/noted/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/fabriziosalmi/noted/compare/v1.6.3...v1.7.0
[1.6.3]: https://github.com/fabriziosalmi/noted/compare/v1.6.2...v1.6.3
[1.6.2]: https://github.com/fabriziosalmi/noted/compare/v1.6.1...v1.6.2
[1.6.1]: https://github.com/fabriziosalmi/noted/compare/v1.6.0...v1.6.1
[1.6.0]: https://github.com/fabriziosalmi/noted/compare/v1.5.0...v1.6.0
[1.5.0]: https://github.com/fabriziosalmi/noted/compare/v1.4.0...v1.5.0
[1.4.0]: https://github.com/fabriziosalmi/noted/compare/v1.3.6...v1.4.0
[1.3.6]: https://github.com/fabriziosalmi/noted/compare/v1.3.5...v1.3.6
[1.3.5]: https://github.com/fabriziosalmi/noted/compare/v1.3.4...v1.3.5
[1.3.4]: https://github.com/fabriziosalmi/noted/compare/v1.3.3...v1.3.4
[1.3.3]: https://github.com/fabriziosalmi/noted/compare/v1.3.2...v1.3.3
[1.3.2]: https://github.com/fabriziosalmi/noted/compare/v1.3.1...v1.3.2
[1.3.1]: https://github.com/fabriziosalmi/noted/compare/v1.3.0...v1.3.1
[1.3.0]: https://github.com/fabriziosalmi/noted/compare/v1.2.5...v1.3.0
[1.2.5]: https://github.com/fabriziosalmi/noted/compare/v1.2.3...v1.2.5
[1.2.3]: https://github.com/fabriziosalmi/noted/compare/v1.2.2...v1.2.3
[1.2.2]: https://github.com/fabriziosalmi/noted/compare/v1.2.1...v1.2.2
[1.2.1]: https://github.com/fabriziosalmi/noted/compare/v1.2.0...v1.2.1
[1.2.0]: https://github.com/fabriziosalmi/noted/releases/tag/v1.2.0
