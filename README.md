# BTW Chat for OpenCode

[![Version](https://img.shields.io/badge/version-2.1.1-blue)](CHANGELOG.md)
[![OpenCode Desktop](https://img.shields.io/badge/OpenCode%20Desktop-2.7.0-black)](https://opencode.ai)
[![License: MIT](https://img.shields.io/badge/license-MIT-green)](LICENSE)

Turns OpenCode Desktop's one-shot `/btw` into a **side chat** that knows your session, answers follow-ups, and can hand messages to the main agent once you approve them.

![A side chat open beside the main session, asking to approve a message](docs/screenshot.png)

<sub>Sample conversation with scripted replies.</sub>

## Features

- **Ask without interrupting.** `/btw Why CSV here?` opens a chat in the side panel. The main agent keeps working and does not see the conversation.
- **Follow up.** Keep asking in the same chat. Answers stream in, and you can stop them.
- **Hand work over.** Say "tell it to use Parquet" and the chat drafts a message for the main agent. You see the exact text, and nothing is sent until you approve it.
- **Pick the model.** Each chat can run on its own model and effort, without touching the main session's.
- **See new answers.** A dot marks the tab when an answer arrives while you look elsewhere.
- **Stay current.** If the main session moves on, the chat gets the news with your next question.
- **Read-only.** The chat can read files and search. Edits, shell commands and subagents are refused.
- **Temporary.** Closing a chat deletes its conversation from OpenCode's database. An open one survives a restart.

The interface is available in English and Spanish and follows OpenCode's language.

## Requirements

- Linux
- OpenCode Desktop, stable channel. Tested with **2.7.0**; versions before 2.6 use a different plugin format and are not supported.

## Installation

```bash
git clone https://github.com/ealonsogzl/opencode-btw-chat.git
cd opencode-btw-chat
./install.sh
```

Restart OpenCode and accept the **BTW Chat** prompt. OpenCode asks again whenever the plugin's files change.

To update, run `git pull && ./install.sh`. To bring back the built-in `/btw`, run `./install.sh --remove`.

## Usage

| To | Do this |
|---|---|
| Open a chat with a question | `/btw <question>` in a session that already has messages |
| Open an empty chat | `/btw` |
| Send, or add a line | `Enter`, or `Shift+Enter` |
| Message the main agent | Ask the chat to tell it something, then choose **Send to main** |
| Correct work in progress | Say that it is urgent, so the message arrives at the agent's next step instead of when it finishes |
| Change the model or effort | Use the menus under the chat's text field. They apply from the next message |
| Delete the chat | Close its tab. This cannot be undone |

## How it works

The plugin has two halves that OpenCode loads separately:

| Half | Source | Installed to | Role |
|---|---|---|---|
| Desktop | [`gui/btw`](gui/btw) | `~/.config/rune-opencode.stable/plugins-override/btw` | Replaces the built-in `/btw`, forks the session and draws the chat |
| Server | [`server`](server) | `~/.config/opencode/plugins/btw-chat` | Enforces read-only access, delivers news and provides `btw_handoff` |

Each chat is an archived fork of the session, marked with `metadata.btw.main`. The server half acts only on sessions with that mark.

- **Forks, not child sessions.** Every reply of a child session is inserted into its parent and wakes it.
- **Tools are refused, not hidden.** The fork keeps the main session's tool list, so it can reuse its prompt cache.
- **Closing deletes.** The fork is deleted when its tab closes, or with its main session while OpenCode is open. If the server cannot be reached, the deletion is retried on the next connection.
- **News is appended.** The history already sent stays unchanged, for the same reason.

### Permissions and safety

- The desktop half requests `server-write`, which it needs to create chats, send prompts and answer approvals.
- Handoffs always need your approval, even with auto-accept turned on.
- The main agent receives a handoff as a suggestion, together with your own words, because the chat may have read untrusted files or pages.

## Limitations

- No attachments.
- The model menu follows OpenCode's Manage models by reading a temporary copy of the desktop's local database. With a server on another machine, or if a future version stores it differently, it shows OpenCode's default selection instead.
- The main conversation shows no visible notice when a handoff arrives.
- The plugin relies on experimental OpenCode APIs, so an update may break it.
- OpenCode 2.7.0 includes side threads of its own, which are kept until you delete them. This plugin replaces them with temporary chats.

## Development

The tests use an isolated server and a scripted model. They need Python 3 and do not touch your sessions.

```bash
tests/run.sh /usr/share/opencode/opencode-cli server 47267 47367
```

To exercise the real desktop app offscreen, keep a test server running and play a case against it. The screenshot is saved in `.runs/`.

```bash
DRIVE=hold.py tests/run.sh /usr/share/opencode/opencode-cli gui 47268 47368 &
sleep 11
tests/case.sh ask 13 '{"events":[{"t":5,"type":"tap","key":"prompt"},{"t":5.5,"type":"type","text":"/btw hello","every":0.03},{"t":8,"type":"key","name":"Enter"}]}'
rm .runs/gui/hold   # stops the server
```

To add a language, copy [`gui/btw/locales/en.json`](gui/btw/locales/en.json) to `<language>.json` and translate the values.

## License

[MIT](LICENSE). This is an independent project, not affiliated with OpenCode.
