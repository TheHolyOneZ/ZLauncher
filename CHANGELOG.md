# Changelog

Every ZLauncher release, newest first. The first paragraph of each version becomes the update notice inside the launcher; the whole section becomes the release notes.

## [0.5.1] - 2027-01-01

The launcher is calmer to look at: flat signs drawn like the Z replace the 3D objects, and only the Z itself stays 3D. A finished install or update now shows Open right away instead of jumping back to Update for a few seconds.

### New

- **Flat signs.** Every category and empty page has its own sign, cut from the same shapes as the Z: two greys and one blue part. On Discover, one small part moves when you point at a category, for example the lock closes.
- **Open from the message.** The notice about a finished install or update has an Open button and names the new version. If something failed, it has Try again.
- **Try again and Resume in Downloads.** Failed and stopped entries can be started again from the list.
- **Stop while waiting.** An install that waits for another one can be stopped on its card, in the right-click menu and in the assistant too.

### Changed

- The category row on Discover is smaller, so more tools fit on the first screen.
- Tools without a promo picture have a flat nameplate with the sign of their category.
- Settings and the Library have no large picture at the top any more. The section list in Settings has small icons instead.
- While an update installs, the launcher says Updating instead of Installing.

### Fixed

- **Finished updates looked unfinished.** After an update or install was done, the button went back to Update or Install until the launcher had looked through the whole system, which took a few seconds. The new version now shows in the same moment as the message.
- Removing a tool had the same gap: the message said Removed while the tool was still listed as installed.
- An older answer about the installed tools could replace a newer one.
- While many websites were being checked, the progress at the bottom could stand still.
- Downloads offered to stop a removal that was waiting its turn, which did nothing.
- After a plain download, the message claimed the tool can't be installed here.
- If a tool's picture couldn't be loaded, its card showed an empty frame. Now it shows the nameplate.
- Discover could be pushed sideways a little and showed a scrollbar at the bottom.

### Under the hood

- `Sign.tsx` draws the signs as inline SVG in the theme's colours. It replaces `Obj.tsx` and 32 rendered images, which makes the app about 2.5 MB smaller.
- The interface loads the library first and then shows a job as done, both in one step. Removing a tool also drops it from the list of tools found on the system right away.
- Jobs carry the file's address, the version and whether they replace an older one.
- The release workflow always ends in a fresh draft with the notes from this file, a list of which file is for which system, and `SHA256SUMS.txt`.

## [0.5.0] - 2026-12-24

ZLauncher has a new look: graphite, one accent colour, and real 3D objects made for it. Ctrl K now finds any tool or command, large windows run smoothly, and a few long-standing annoyances are gone.

### New

- **A new design.** Every page is redrawn in neutral graphite with a single ice-blue accent, in dark and light. The posters bring the colour, the launcher stays out of the way.
- **3D objects.** Each category, page and empty state has its own object, modelled and path-traced for ZLauncher in the same dark titanium. They turn towards the pointer.
- **The Z, live.** The ZLauncher mark is a real-time 3D model on Discover, Downloads and About. While something downloads, its parts close in and its ring fills up with the progress. On About you can turn it by dragging.
- **Command palette.** Ctrl K (Cmd K on a Mac) finds any tool or command. Enter shows it, Ctrl Enter installs, opens or updates it right away.
- **List view.** Show the tools as cards or as a compact list, on Discover or in Settings.
- **Status bar.** When the websites were last checked, waiting updates and the running download are always in view at the bottom.
- **Nameplates.** Tools without a promo picture have their own artwork now instead of a single letter.
- **What an update changes.** Updates in the Library open their release notes in place. With seven or more tools you can filter the list.
- **More in this category.** A tool's page ends with related tools.
- **Keyboard.** `/` searches, Ctrl 1, 2 and 3 switch pages, Ctrl and comma opens Settings, and the arrow keys move between tools.
- Settings has a section list on the side.
- **Pictures without a connection.** The launcher keeps a small copy of every tool picture, so Discover fills up faster and still shows them offline.

### Changed

- The Effects setting covers the live 3D scene, the turning objects and the transitions. The particle background, click sparks and letter waves are gone.
- Favorites use a star instead of a heart.

### Fixed

- **Freezing in large windows.** Scrolling Discover, moving the pointer over the cards, opening a tool and going back could drop to a few frames a second. The pictures are up to 1920x1080 and were redrawn at full size over and over; every page change also made the window work through all of Discover again. In a 2560x1440 window these now run at 50 to 60 frames a second.
- **Flickering on Linux.** With current WebKitGTK (2.54), outlines, text or the title bar could jump back and forth between an old and a new picture, for example after switching the theme or while a video was playing. The launcher now has the window redrawn as a whole instead of in patches.
- Switching the theme changes everything at once instead of fading each part at its own speed.
- Opening the assistant or Talk to TheZ in a smaller window darkened the page for a moment first.
- Typing `/` in the assistant or in a Talk to TheZ message jumped to the search field instead of writing a slash.
- Pressing Enter on a card's Install button also opened the tool's page.
- The number next to a category left out tools that belong to it as a second category, so it was lower than what the category showed.
- Clicks in the first half second after starting were lost to the fading start screen.
- If an update couldn't be started from a card or with Update all, nothing said so. Now a message does.
- A right-click menu near the edge could run out of the window.
- The notice about a new reply from TheHolyOneZ could cover the one about a finished install.
- With a theme picked in Settings, the start screen still used the system's theme.
- The Library counted tools that were removed outside the launcher.

### Under the hood

- `pictures.rs` serves tool pictures over a `picture:` address: fetched once from zsync.eu or zlogic.eu, scaled to 640 or 1280 pixels, kept in the cache folder and renewed after a week. If that fails, the original is shown. "Look up again" in Settings clears them.
- Discover is skipped by layout and painting while another page is open, cards have their own layer, and nothing measures the page on pointer moves any more. The live Z rests after 12 seconds without input.
- The new setting `view` keeps the layout. The `motion` package and four unused fonts are gone.
- The flicker came from WebKitGTK's damage tracking. It is switched off when the window's settings are created (`webview.rs`), which needs `webkit2gtk` and `libc` as direct dependencies on Linux. Checked by recording the real window on a GPU at 60 frames a second, before and after.
- The behaviour fixes are covered by browser tests.

## [0.4.5] - 2026-12-10

On macOS, updating tools like ZCashflow and ZSortMail works again, and the launcher tells you when it has to be moved to Applications before it can update itself.

### Fixed

- **Tool updates on macOS.** Some tools ship a disk image with a licence agreement (ZCashflow, ZSortMail, ZIssueSweep, ZFileTimeMachine). The launcher couldn't answer it, so installing or updating them stopped with "hdiutil: attach canceled". It now opens a plain copy of the disk image instead. (#6)
- **Updating ZLauncher on macOS.** If ZLauncher was opened straight from the download instead of from Applications, macOS runs it from a read-only folder, and the update failed with "Read-only file system (os error 30)". About now says to drag ZLauncher into Applications and open it from there, instead of trying and failing. (#6)
- When ZLauncher's own update fails while installing, About now says "couldn't be installed" instead of "couldn't be downloaded", shows the error once instead of twice, and shows the warning in red. (#6)

### Under the hood

- Covered by unit tests (`dmg.rs`, `self_update.rs`). Not tested on a Mac: both parts were checked by compiling them for macOS.

## [0.4.4] - 2026-12-06

ZLauncher's own card shows the right version after the launcher updated itself as an AppImage.

### Fixed

- **ZLauncher's card after an AppImage update.** The update keeps the AppImage's file name, and the Library read the version from that name, so after updating itself ZLauncher's card still offered the update it had just installed. The card now shows the version that is running.

### Under the hood

- Covered by a unit test (`app.rs`). Found by updating a test copy from 0.4.2 to the real 0.4.3 from zsync.eu.

## [0.4.3] - 2026-12-06

Updating ZLauncher itself now works the same from About, the title bar and its own card in the Library, on Arch too. Tools installed from the AUR count as installed, and Arch users can install the launcher as a pacman package.

### New

- **A pacman package for Arch.** The repository has a PKGBUILD in `packaging/aur` that installs ZLauncher as `zlauncher-bin`, made from the release `.deb`. The README has the three commands. If ZLauncher installed itself before as `z-launcher`, pacman offers to swap that package out. An AUR package is planned.

### Fixed

- **One way to update ZLauncher.** The Update button on ZLauncher's own card in the Library and Discover now does what About does: it updates the launcher and restarts it into the new version. Before, it installed the new version like any other tool and left the restart to you, and on Windows it ran the launcher's own setup while the launcher was still open. If other installs are running, the update waits for them and then restarts. Update all includes it the same way.
- **Updates on Arch.** On Arch, About and the title bar said a new version was out but only offered the homepage, and "Update ZLauncher automatically" did nothing. The launcher now downloads the signed update itself, installs it as a pacman package the same way it installs tools, and restarts. A `zlauncher-bin` copy from the AUR or the PKGBUILD says to update it with your AUR helper or the new PKGBUILD instead.
- **The right version on ZLauncher's card.** After an update from About, ZLauncher's card in the Library still showed the old version and offered the same update again. It now shows the version that is running.
- **AUR packages count as installed.** A tool installed from the AUR as `name-bin`, `name-git` or `name-appimage` showed as not installed, and its Install button would have made a second package that clashes with it. It now shows as installed, with "installed outside the launcher (AUR)" on its page, and Open starts it. Your AUR helper keeps it up to date, so the launcher doesn't offer its own Update for it.
- **Installed another way.** If you removed a tool the launcher had installed and then installed it some other way, its page kept saying "Removed outside the launcher". It now shows the copy you have, and Open starts that one.

### Under the hood

- The fixes are covered by unit tests (`detect.rs`, `app.rs`, `self_update.rs`).

## [0.4.2] - 2026-12-04

Esc takes you back from a tool's page, and the Back button now shows it. Closing a right-click menu with Esc no longer leaves the page too.

### Changed

- **Esc on the Back button.** Esc has always taken you back from a tool's page, but nothing said so. The Back button now shows an Esc key, like Ctrl K in the search box. (#4)

### Fixed

- Pressing Esc to close a right-click menu on a tool's page also closed the page. Now the first Esc closes only the menu, and the next one goes back. (#4)

### Under the hood

- The Esc behaviour is checked by a browser test (`pnpm e2e`).

## [0.4.1] - 2026-11-26

Installs and updates now wait for each other, so updating several tools at once works on Arch, and desktop shortcuts stay off on Windows when you switch them off.

### Fixed

- **One install at a time.** Starting several installs or updates close together, or pressing Update all, could make the second one fail on Linux because the package manager was still busy with the first. Downloads still run side by side, but the install steps now take turns, in the order you started them. A waiting tool says "Waiting for the other install to finish" and can still be cancelled. Uninstalls wait their turn too.
- **pacman and apt busy with something else.** If another program is using pacman (a terminal update, pamac), the launcher now waits up to five minutes for it instead of failing, and explains a leftover lock file if it never clears. apt waits the same way.
- **No desktop shortcut when it's off (Windows).** Some tools' setups put a shortcut on the desktop by themselves on every install and update, even with "Desktop shortcut" switched off. The launcher now removes the shortcut the setup just made when the setting is off, and uses it instead of adding a second one when the setting is on. Shortcuts you already had are left alone. Reported in [#2](https://github.com/TheHolyOneZ/ZLauncher/issues/2).

## [0.4.0] - 2026-11-07

A new look that matches zsync.eu, with the Z logo as a living field of light behind the pages, a sidebar you can arrange yourself, and a faster, smoother start.

### New

- **The zsync.eu look.** The launcher now uses the same design as the website: the Mona Sans typeface, large light headings, the Z logo's cyan and violet, and one bright colour reserved for the main action on every page, like Install.
- **The Z as a field of light.** Behind the pages, thousands of points form the Z logo, the same one as on zsync.eu. They part around your pointer and tilt with it. The field pauses while you scroll and stops when the window is hidden.
- **Arrange your sidebar.** Settings → Sidebar lists every block (Discover, Favorites, Assistant, Talk to TheZ, Library, Downloads, Settings, About). Drag a block by its grip, or use the arrow keys on it, to change the order, and switch off the ones you don't use. Settings always stays, so you can always get back.
- **Effects: Full, Calm or Off.** Settings → Appearance. Calm keeps the look but holds everything still; Off is the plain launcher. If your system asks for reduced motion, Full becomes Calm by itself.
- **Motion that explains itself.** Filtering or sorting slides the tools to their new places, the highlight in the sidebar glides to where you are, tool cards light up where your pointer is, and titles and numbers animate in.

### Changed

- **Faster start.** The first tools show up right away and the rest follow without holding up the window. The loading screen no longer stutters while the launcher gets ready.
- The assistant and Talk to TheZ have the new look too.
- The sidebar and the pages now share one background.

## [0.3.0] - 2026-11-04

Talk to TheZ, inside the launcher: start an end-to-end encrypted chat with the developer, anonymously or with your TalkToZ account, send files, and get notified when he replies. Downloads that stall or crawl now continue from the tool's GitHub release.

### New: Talk to TheZ

- **A direct line.** Help, requests, feedback, collabs or just hi, straight to TheHolyOneZ through TalkToZ (zsync.eu/ttz). Encrypted on your computer with the same NaCl boxes as the website, so only he can read it.
- **Anonymous that stays reliable.** An anonymous chat needs no account, and nothing in a browser can lose it: its key and access token live in the launcher. Every anonymous chat has keys of its own, so two of them can't be linked.
- **A name if you want one.** Set a name for anonymous chats (Settings or the new-chat form); TheHolyOneZ sees it instead of "Anonymous". It is encrypted too.
- **Your account, signed in through the browser.** Sign in with Discord or Google on the website and confirm; the launcher is connected. Chats of your account show up, and new ones can be linked to it. Signing out revokes the connection.
- **Replies come to you.** While a chat is open, the launcher checks every minute (every few minutes from the tray). With the launcher in front you get a notice inside it; otherwise a system notification that never shows the subject or the message (Settings → Talk to TheZ).
- **Send files.** Pictures, videos, zips, PDFs and text or code files up to 100 MB, five per message: pick them or drop them on the window. Each file is encrypted on your computer with its own key, so the server only stores bytes it can't read. Folders go in a zip; programs and installers are refused.
- **Files stay inert.** Nothing received is ever opened, unpacked or run. Every file is judged again on arrival, and its real content has to match its type. Pictures are decoded in memory-safe Rust and shown as a fresh copy, code is shown as plain text, zips and videos can only be saved. Saved files are marked as downloaded, so the system warns before anything in them runs.
- **Photos leave their location behind.** Location and device data is removed from JPEG and PNG photos before they are sent. Formats that can keep it (videos, for example) say so before you send.
- **Full formatting.** Bold, italic, underline, strikethrough, spoilers, headings, lists, checklists, quotes, tables, links and code blocks with a copy button, for your own messages too, exactly as on the website. A formatting bar, a preview and the same shortcuts are in the composer.
- **Edit and delete your messages.** Changes reach the other side by themselves. A deleted message is really gone from the server, with its files.
- **The assistant can help with your chats, if you let it.** Turn on "Let the assistant use my chats" in Settings and it can read and search them, and draft a new chat, a reply, an edit or a delete. Everything it writes waits on a card you can change, and nothing goes out until you press the button. What it reads goes to your AI provider, so this is off by default. It never sees file contents.

### Changed

- Downloads no longer hang: no data for 20 seconds resumes the download, and a download crawling below about 128 KB/s continues from the same byte on the tool's GitHub release. The SHA-256 check at the end covers the whole file. Reported in [#1](https://github.com/TheHolyOneZ/ZLauncher/issues/1).
- The Downloads page says where a download continues from when it switches.

## [0.2.0] - 2026-10-26

ZLauncher now has an AI assistant: describe what you need and it finds the right tool, explains it, reads its README and installs, downloads, builds or updates it for you. It works with a local model through Ollama, or with your own OpenAI, Anthropic, Gemini or OpenAI-compatible key.

### New: the assistant

- **Ask in your own words.** "Something to test how fast I type", "are there updates for my tools?", "encrypt files before uploading". It searches the whole catalogue, typos and all, and answers with cards for the tools it means.
- **Does the work.** Install, download (to `Downloads/ZLauncher`), build from source, update one tool or all of them, open a tool, or uninstall it after you confirm. It asks for the Linux admin unlock only when a step needs it.
- **Reads the source.** It can open a tool's GitHub README (outline first, then the section it needs), search it with regular expressions, and look up the repository: stars, license, recent releases, open issues.
- **Knows your system.** It sees your OS, processor and Linux install format, what you have installed and what has updates, and points you to what runs on your computer.
- **Knows ZSync.** Ask who makes all this, how to report a bug or how to support the work; it knows the developer and the links.
- **Real thinking.** With models that reason (Claude, Gemini, Qwen 3, DeepSeek R1 and others) you can watch it think, live. Every tool call is shown as a step you can open. Thinking can be turned off in Settings.
- **Streams as it writes.** Answers appear word by word, a reply can be stopped at any time, and it keeps going in the background if you close the panel.
- **Chats are kept.** Earlier chats stay in a list, get a title automatically, and can be deleted (with undo). `Ctrl N` (`⌘ N` on macOS) starts a new one.
- **Your choice of model.** Ollama (local, the default: no account, and your chats never leave your computer), OpenAI, Anthropic, Gemini, or any OpenAI-compatible server such as LM Studio or llama.cpp. Settings has "Test connection" and lists the models your provider offers. API keys stay on your computer.

### Changed

- Dropdowns scroll when they have many options, and long option names are cut off cleanly instead of stretching the menu.
- The window can be resized from its edges even while a dialog is open.

### Under the hood

- Each provider's streaming format (Anthropic, OpenAI-compatible, Gemini, Ollama) is tested against a local mock server that speaks that API, including thinking, tool calls split across chunks, errors and retries.
- Local model servers are reached without the system proxy, so a proxy on Windows or macOS can't block Ollama.

## [0.1.0] - 2026-10-20

The first release.

- Browse every tool on zsync.eu: search, categories, favorites and promo videos.
- Finds each tool's installers on its website, release manifests, checksum lists and GitHub releases, and picks the right one for your system and processor.
- Installs the way your system expects: silent setup or `.msi` on Windows, the app in Applications on macOS, `.deb` or `.rpm` through the package manager, a real pacman package on Arch, or an AppImage.
- Updates with release notes, one tool or all at once, with notifications.
- Resumable downloads, checked against SHA-256 before anything is installed.
- Finds tools you installed before by hand.
- Builds Tauri tools from their GitHub source, with a check of what your system needs first.
- Updates itself with signed updates.

[0.4.2]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.4.2
[0.4.1]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.4.1
[0.4.0]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.4.0
[0.3.0]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.3.0
[0.2.0]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.2.0
[0.1.0]: https://github.com/TheHolyOneZ/ZLauncher/releases/tag/v0.1.0
