// Desktop half of the /btw side chat, in place of the built-in one-shot /btw. `/btw <question>`
// forks the session, stamps and archives the fork, and shows it as a chat in the side panel.
// The server half (~/.config/opencode/plugins/btw-chat) does the rest from the stamp.

const plugin = require("@opencode/plugin");
const chat = require("./chat");
const panel = require("./panel");

const TITLE_MAX = 60;
const MAX_PARENT_HOPS = 32;
const WIDTH = 460;

module.exports = plugin.defineWindow((ctx) => {
    const Sessions = ctx.GetService("Sessions");
    const Server = ctx.GetService("Server");
    const Layout = ctx.GetService("Layout");
    const Toast = ctx.GetService("Toast");
    const I18n = ctx.GetService("I18n");
    // By the session whose side panel holds the tab: [{ id, title, main, server, created }].
    // Closed chats stay listed, so Recently closed can bring them back.
    const saved = ctx.GetService("Store").SessionValue("chats", { chats: [] });
    const chats = chat.create(ctx, Server);

    const list = (session) => {
        const value = saved.Get(session);
        return value && Array.isArray(value.chats) ? value.chats : [];
    };

    // The side panel belongs to a tab's root session, also while one of its subagents shows.
    function rootOf(session) {
        let current = session;
        for (let i = 0; i < MAX_PARENT_HOPS && current.parentId; i++) {
            const parent = Sessions.Get(current.parentId, current.serverId);
            if (!parent) {
                break;
            }
            current = parent;
        }
        return current.id;
    }

    async function open(session, question, shown) {
        const server = session.serverId;
        const strip = rootOf(session);
        const info = await chats.request("GET", `/api/session/${session.id}`, undefined, server);
        const main = (info.metadata && info.metadata.btw && info.metadata.btw.main) || session.id;
        const fork = await chats.request("POST", `/api/session/${main}/fork`, {}, server);
        const line = question.replace(/\s+/g, " ");
        const title = line.length > TITLE_MAX ? `${line.slice(0, TITLE_MAX)}…` : line || "btw";
        await chats.request(
            "PATCH",
            `/api/session/${fork.id}`,
            {
                title: line ? `btw · ${title}` : "btw",
                metadata: { ...(fork.metadata || {}), btw: { main } },
                archived: true,
            },
            server,
        );
        const entry = { id: fork.id, title, main, server, created: new Date(fork.time.created).getTime() };
        saved.Set(strip, { chats: [...list(strip), entry] });
        const state = chats.ensure(entry);
        const beside = Layout.RegionOpen(strip);
        Layout.OpenPanel("chat", { sessionId: strip, instance: fork.id });
        shown();
        // Narrower than the region's default, unless the user already had it open at a width of their own.
        if (!beside) {
            task.delay(0.05, () => Layout.ResizeSide(WIDTH));
        }
        if (question) {
            await chats.send(state, question);
        }
        state.editor.Focus();
    }

    function reopen(session, id) {
        Layout.OpenPanel("chat", { sessionId: session, instance: id });
    }

    ctx.AddCommand({
        id: "ask",
        title: I18n.T("command.title"),
        description: I18n.T("command.description"),
        group: I18n.T("command.group"),
        section: "session",
        slash: { name: "btw", arguments: true },
        requiresSession: true,
        run: (input) => {
            const session = Sessions.Routed();
            if (!session) {
                return;
            }
            const question = (input || "").trim();
            // Forking a long session takes seconds.
            const opening = Toast.Show({ title: I18n.T("open.progress"), variant: "loading", persistent: true });
            task.spawn(async () => {
                try {
                    await open(session, question, () => opening.Dismiss());
                } catch (error) {
                    opening.Dismiss();
                    Toast.Error(I18n.T("open.failed"), String((error && error.message) || error));
                }
            });
        },
    });

    ctx.AddPanel({
        id: "chat",
        title: I18n.T("panel.title"),
        icon: "comment",
        launcher: false,
        list: (session, open) =>
            list(session)
                .filter((entry) => open.includes(entry.id))
                .map((entry) => ({ instance: entry.id, title: entry.title })),
        render: (view, props) => {
            const entry = list(props.sessionId).find((item) => item.id === props.instance);
            return entry ? panel.render(view, I18n, chats, entry) : null;
        },
        closedTab: (props) => {
            const entry = list(props.sessionId).find((item) => item.id === props.instance);
            return entry ? { title: entry.title, icon: "comment" } : null;
        },
    });

    // The side panel's New tab view lists this session's closed side chats, newest first.
    ctx.AddSlot({
        id: "closed",
        at: "session.panel.new.list",
        render: (view, props) => {
            const session = props.sessionId;
            const closed = session
                ? list(session).filter((entry) => Layout.PanelState(entry.id, session) === "closed")
                : [];
            return closed.length ? panel.closed(I18n, closed.reverse(), (id) => reopen(session, id)) : null;
        },
    });
});
