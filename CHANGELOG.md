# Changelog

This project follows [Semantic Versioning](https://semver.org).

## [2.1.1] - 2026-12-31

- The model menu lists only the models shown in OpenCode's own picker, plus the one in use.

## [2.1.0] - 2026-12-31

- Each side chat can switch its model and effort.
- A dot marks a chat's tab when an answer or an approval request arrives while it is not on screen.

## [2.0.0] - 2026-12-31

Tested with OpenCode Desktop 2.7.0.

- Side chats are now temporary: closing a chat deletes its conversation from OpenCode's database.
- Deleting a session while OpenCode is open also deletes its side chats.
- Removed the list of closed chats, which can no longer be reopened.

## [1.0.1] - 2026-12-27

- Fixed side chats of very large sessions, which stayed on "Loading" with a "body length exceeds" error.
- A notice shows while the side chat opens, which takes a few seconds in long sessions.

## [1.0.0] - 2026-12-24

First release, tested with OpenCode Desktop 2.6.7.

- `/btw` opens a side chat in the side panel, with follow-ups, streamed answers and a stop button.
- Messages to the main agent, each approved by the user first.
- News from the main session with the next question.
- Read-only access: edits, shell commands and subagents are refused.
- Closed chats can be reopened from the side panel.
- English and Spanish interface.
- Install script and automated server checks.

[2.1.1]: https://github.com/ealonsogzl/opencode-btw-chat/compare/v2.1.0...v2.1.1
[2.1.0]: https://github.com/ealonsogzl/opencode-btw-chat/compare/v2.0.0...v2.1.0
[2.0.0]: https://github.com/ealonsogzl/opencode-btw-chat/compare/v1.0.1...v2.0.0
[1.0.1]: https://github.com/ealonsogzl/opencode-btw-chat/compare/v1.0.0...v1.0.1
[1.0.0]: https://github.com/ealonsogzl/opencode-btw-chat/releases/tag/v1.0.0
