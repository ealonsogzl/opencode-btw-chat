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
    const Menu = ctx.GetService("Menu");
    const Models = ctx.GetService("Models");
    // By the session whose side panel holds the tab: [{ id, title, main, server, created }].
    const Store = ctx.GetService("Store");
    const saved = Store.SessionValue("chats", { chats: [] });
    // Every open chat, by the sessions it goes away with: [{ id, server, owners }]. A deleted session's own
    // stored value can no longer be read.
    const index = Store.Value("open", []);
    // Closed chats whose deletion the server has not confirmed: [{ id, server }].
    const trash = Store.Value("trash", []);
    // This plugin's folder is <data>/plugin-data/btw.
    const dataDir = ctx.GetService("App").PluginDataDir().replace(/[\\/]plugin-data[\\/].*$/, "");
    const chats = chat.create(ctx, Server, dataDir, (entry) => {
        const item = index.Get().find((other) => other.id === entry.id);
        return Boolean(item) && item.owners.some((id) => Layout.PanelState(entry.id, id) === "visible");
    });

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
        try {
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
        } catch (error) {
            erase(fork.id, server);
            throw error;
        }
        const entry = { id: fork.id, title, main, server, created: new Date(fork.time.created).getTime() };
        saved.Set(strip, { chats: [...list(strip), entry] });
        index.Set([...index.Get(), { id: entry.id, server, owners: [main, strip] }]);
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

    // A chat lasts as long as its tab: closing it deletes the fork, and with it all the server stored of it.
    // It waits in `trash` until the server confirms, so one closed while offline goes on the next connection.
    function discard(strip, entry) {
        saved.Set(strip, { chats: list(strip).filter((item) => item.id !== entry.id) });
        erase(entry.id, entry.server);
    }

    function erase(id, server) {
        chats.forget(id);
        index.Set(index.Get().filter((item) => item.id !== id));
        trash.Set([...trash.Get().filter((item) => item.id !== id), { id, server }]);
        task.spawn(empty);
    }

    async function empty() {
        for (const item of trash.Get()) {
            if (await chats.remove(item.id, item.server)) {
                trash.Set(trash.Get().filter((other) => other.id !== item.id));
            }
        }
    }

    Server.Connected.Connect((up) => {
        if (up) {
            task.spawn(empty);
        }
    });
    task.defer(() => task.spawn(empty));

    // Deleting a session takes its side chats along.
    Server.OnEvent("session.deleted", { server: "*" }).Connect((event) => {
        const id = event.data && event.data.sessionID;
        index.Get()
            .filter((item) => item.owners.includes(id))
            .forEach((item) => erase(item.id, item.server));
    });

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
            return entry ? panel.render(view, I18n, Menu, Models, chats, entry) : null;
        },
        label: (view, props) => {
            const entry = list(props.sessionId).find((item) => item.id === props.instance);
            return entry ? panel.label(view, I18n, chats, entry) : null;
        },
        // Nothing for Recently closed: the chat is gone.
        closedTab: () => null,
        onClose: (props) => {
            const entry = list(props.sessionId).find((item) => item.id === props.instance);
            // Once the strip settles, so that a tab that only moved keeps its chat.
            task.defer(() => {
                if (entry && Layout.PanelState(entry.id, props.sessionId) === "closed") {
                    discard(props.sessionId, entry);
                }
            });
        },
    });
});
