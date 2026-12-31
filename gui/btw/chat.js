// The side chats' state in this window: each fork's own messages, the answer being written, its
// pending approvals, and the requests that change them.

// How many of the main session's messages a read may bring along. They can be megabytes each, and every
// event reads again, so a read asks for little more than the chat's own messages.
const SPARE = 6;
const LIMIT_MAX = 200;

// `visible(entry)` tells whether the user has that chat's tab on screen.
exports.create = function (ctx, Server, visible) {
    const changed = ctx.CreateSignal();
    const states = Object.create(null);

    async function request(method, path, body, server) {
        const res = await Server.RequestAsync(method, path, body, { server });
        if (!res.ok) {
            throw new Error(res.error || `${method} ${path}: ${res.status}`);
        }
        return res.json ? res.json.data : undefined;
    }

    function refresh(state) {
        state.version += 1;
        changed.Fire();
    }

    function fail(state, error) {
        state.error = String((error && error.message) || error);
        refresh(state);
    }

    // The chat's own messages, oldest first. Those copied from the main session keep their times, from
    // before the fork, so the first of them marks where the chat starts.
    async function own(id, server, created, limit) {
        for (;;) {
            const page = await request("GET", `/api/session/${id}/message?order=desc&limit=${limit}`, undefined, server);
            const mine = page.filter((m) => new Date(m.time.created).getTime() >= created);
            if (mine.length < page.length || page.length < limit || limit === LIMIT_MAX) {
                return mine.reverse();
            }
            limit = Math.min(limit * 2, LIMIT_MAX);
        }
    }

    // The model the chat runs on, and the ones it can switch to.
    async function loadModel(state) {
        const { id, server } = state.entry;
        try {
            const info = await request("GET", `/api/session/${id}`, undefined, server);
            state.model = info.model || null;
            refresh(state);
            if (!state.models.length) {
                const directory = info.location && info.location.directory;
                const res = await Server.RequestAsync("GET", "/api/model", undefined, { server, directory });
                state.models = ((res.ok && res.json && res.json.data) || []).filter((model) => model.enabled !== false);
                refresh(state);
            }
        } catch (error) {
            // The chat works without its picker; the next reconnection reads it again.
        }
    }

    async function setModel(state, model) {
        try {
            await request("POST", `/api/session/${state.entry.id}/model`, { model }, state.entry.server);
            state.model = model;
            refresh(state);
        } catch (error) {
            fail(state, error);
        }
    }

    // One read at a time; news during a read asks for one more after it.
    async function load(state) {
        if (state.loading) {
            state.again = true;
            return;
        }
        state.loading = true;
        const { id, server, created } = state.entry;
        try {
            do {
                state.again = false;
                const [messages, permissions] = await Promise.all([
                    own(id, server, created, Math.min(state.messages.length + SPARE, LIMIT_MAX)),
                    request("GET", `/api/session/${id}/permission`, undefined, server),
                ]);
                state.messages = messages;
                state.permissions = permissions;
                const last = state.messages.findLast((m) => m.type === "user" || m.type === "idle");
                state.busy = last !== undefined && last.type === "user";
                if (state.sending && state.messages.some((m) => m.type === "user" && m.id === state.sending.id)) {
                    state.sending = null;
                }
                state.loaded = true;
                refresh(state);
            } while (state.again);
        } catch (error) {
            fail(state, error);
        } finally {
            state.loading = false;
        }
    }

    // Whether the chat is gone from the server. False when it could not be reached.
    async function remove(id, server) {
        try {
            const res = await Server.RequestAsync("DELETE", `/api/session/${id}`, undefined, { server });
            return res.ok || res.status === 404;
        } catch (error) {
            return false;
        }
    }

    function ensure(entry) {
        const known = states[entry.id];
        if (known) {
            return known;
        }
        const state = {
            entry,
            editor: ctx.CreateEditor(""),
            messages: [],
            permissions: [],
            live: Object.create(null),
            sending: null,
            model: null,
            models: [],
            unread: false,
            busy: false,
            loaded: false,
            loading: false,
            again: false,
            error: "",
            version: 0,
        };
        states[entry.id] = state;
        state.editor.KeyPressed.Connect((key) => {
            if (key === "Enter") {
                submit(state);
            }
        });
        task.defer(() => {
            load(state);
            loadModel(state);
        });
        return state;
    }

    async function send(state, text) {
        state.error = "";
        state.sending = { id: "", text };
        refresh(state);
        try {
            const sent = await request("POST", `/api/session/${state.entry.id}/prompt`, { text }, state.entry.server);
            state.sending = { id: (sent && sent.id) || "", text };
            await load(state);
        } catch (error) {
            state.sending = null;
            // What was typed comes back rather than being lost.
            if (state.editor.Text() === "") {
                state.editor.SetText(text);
            }
            fail(state, error);
        }
    }

    function submit(state) {
        const text = state.editor.Text().trim();
        if (text === "" || state.sending) {
            return;
        }
        state.editor.SetText("");
        task.spawn(() => send(state, text));
    }

    function act(state, path, body) {
        task.spawn(async () => {
            try {
                await request("POST", `/api/session/${state.entry.id}/${path}`, body, state.entry.server);
                await load(state);
            } catch (error) {
                fail(state, error);
            }
        });
    }

    function heard(event) {
        const data = event.data || {};
        const state = states[data.sessionID];
        if (!state) {
            return;
        }
        if (event.type === "session.text.delta") {
            const texts = (state.live[data.assistantMessageID] = state.live[data.assistantMessageID] || []);
            texts[data.ordinal] = (texts[data.ordinal] || "") + data.delta;
            refresh(state);
            return;
        }
        if (/\.delta$|^session\.usage/.test(event.type)) {
            return;
        }
        if (event.type === "session.execution.succeeded") {
            state.live = Object.create(null);
        }
        if (/^session\.execution\.(succeeded|failed)$|^permission\.asked$/.test(event.type) && !visible(state.entry)) {
            state.unread = true;
            refresh(state);
        }
        if (event.type.startsWith("session.model.")) {
            loadModel(state);
        }
        load(state);
    }
    Server.OnEvent("session.", { server: "*" }).Connect(heard);
    Server.OnEvent("permission.", { server: "*" }).Connect(heard);
    Server.Connected.Connect((up) => {
        if (up) {
            Object.values(states).forEach((state) => {
                load(state);
                loadModel(state);
            });
        }
    });

    return {
        request,
        ensure,
        send,
        submit,
        remove,
        setModel,
        read: (state) => {
            state.unread = false;
            refresh(state);
        },
        forget: (id) => {
            delete states[id];
        },
        peek: (id) => states[id],
        version: () => changed.Version(),
        stop: (state) => act(state, "interrupt", {}),
        reply: (state, id, decision) => {
            state.permissions = state.permissions.filter((item) => item.id !== id);
            refresh(state);
            act(state, `permission/${id}/reply`, { decision });
        },
    };
};
