// Draws one side chat: its messages, the approvals it waits for, and its text field.

const ui = require("@opencode/ui");

const WEAK = Object.freeze({ size: 13, lineHeight: 20, color: "text-weak", wrap: true });
const SMALL = Object.freeze({ size: 12, lineHeight: 18, color: "text-faint", truncate: true, shrink: true, minW: 0 });

function toolLine(I18n, part) {
    const input = part.state.input;
    const of = input && typeof input === "object" ? input : {};
    const target = of.path || of.filePath || of.pattern || of.query || of.url || of.message || "";
    const mark = part.state.status === "error" ? ` · ${I18n.T("chat.toolFailed")}` : "";
    return `${part.name}${target ? ` · ${target}` : ""}${mark}`;
}

function question(key, text) {
    return ui.row({ key, w: "full", justify: "end" }, [
        ui.row({ w: "88%", justify: "end" }, [
            ui.col({ shrink: true, px: 12, py: 8, radius: 10, fill: "surface-2" }, [
                ui.text(text, { size: 14, lineHeight: 21, color: "text-chrome", wrap: true, selectable: true, dir: "auto" }),
            ]),
        ]),
    ]);
}

function answer(I18n, message, live) {
    const done = message.time.completed !== undefined;
    const nodes = [];
    let nth = 0;
    message.content.forEach((part, i) => {
        if (part.type === "text") {
            const written = (live && live[nth]) || "";
            nth += 1;
            const source = !done && written.length > part.text.length ? written : part.text;
            if (source.trim()) {
                nodes.push(ui.markdown({ key: `${message.id}-${i}`, source, streaming: !done, lineHeight: 22, w: "full" }));
            }
        } else if (part.type === "tool") {
            nodes.push(ui.text(toolLine(I18n, part), { ...SMALL, key: `${message.id}-${i}` }));
        }
    });
    // Text whose start this window has not read yet.
    if (!done && live && live.length > nth && live[nth]) {
        nodes.push(ui.markdown({ key: `${message.id}-live`, source: live[nth], streaming: true, lineHeight: 22, w: "full" }));
    }
    if (message.error && message.error.type === "aborted") {
        nodes.push(ui.text(I18n.T("chat.stopped"), { ...SMALL, key: `${message.id}-error` }));
    } else if (message.error) {
        nodes.push(
            ui.text(message.error.message || I18n.T("chat.error"), { ...WEAK, key: `${message.id}-error`, color: "status-danger" }),
        );
    }
    return nodes.length ? ui.col({ key: message.id, w: "full", gap: 8 }, nodes) : null;
}

function approval(I18n, chats, state, item) {
    const handoff = item.action === "btw_handoff";
    return ui.col({ key: item.id, w: "full", px: 12, py: 12, gap: 10, radius: 10, fill: "surface-2" }, [
        ui.text(handoff ? I18n.T("handoff.title") : item.message || I18n.T("approval.title", { action: item.action }), { size: 13, lineHeight: 20, weight: "medium", wrap: true }),
        // The whole text, however long: it is what gets approved.
        ui.col({ key: `${item.id}-text`, w: "full", maxH: 240, scrollY: true }, [
            ui.text(item.resources.join("\n"), { ...WEAK, color: "text-chrome", selectable: true, w: "full" }),
        ]),
        ui.row({ w: "full", gap: 8, justify: "end" }, [
            ui.button({
                key: "btw-deny",
                text: I18n.T(handoff ? "handoff.deny" : "approval.deny"),
                variant: "outline",
                size: "small",
                onPress: () => chats.reply(state, item.id, "reject"),
            }),
            ui.button({
                key: "btw-allow",
                text: I18n.T(handoff ? "handoff.allow" : "approval.allow"),
                variant: "contrast",
                size: "small",
                onPress: () => chats.reply(state, item.id, "once"),
            }),
        ]),
    ]);
}

// The tab's title, with a dot while it holds something the user has not seen.
exports.label = function (view, I18n, chats, entry) {
    chats.version();
    const state = chats.peek(entry.id);
    const unread = Boolean(state && state.unread);
    return view.Memo(`btw-label-${entry.id}`, `${unread}:${I18n.Locale().id}`, () =>
        ui.row({ shrink: true, minW: 0, gap: 6, align: "center" }, [
            ui.icon("comment", { size: 16 }),
            ui.text(entry.title, { size: 13, lineHeight: 20, noWrap: true, truncate: true, shrink: true, minW: 0, maxW: 160 }),
            unread ? ui.box({ key: "btw-unread", role: "img", label: I18n.T("panel.unread"), w: 6, h: 6, radius: 3, fill: "status-info" }) : null,
        ].filter(Boolean)),
    );
};

const same = (model, ref) => Boolean(ref) && model.id === ref.id && model.providerID === ref.providerID;
const named = (variant) => variant.charAt(0).toUpperCase() + variant.slice(1);

// The model and its effort, each a menu.
function pickers(I18n, Menu, Models, chats, state) {
    const { models } = state;
    // A session on the default model names none; its last answer does.
    const last = state.messages.findLast((message) => message.type === "assistant" && message.model);
    const ref = state.model || (last && last.model);
    if (!models.length) {
        return null;
    }
    const current = models.find((model) => same(model, ref));
    const pick = async (anchorKey, label, items) => {
        const id = await Menu.OpenAsync({ anchorKey, label, side: "top", items });
        return id === null || id === undefined ? undefined : id;
    };
    const chooseModel = async () => {
        const providers = new Map();
        const shown = new Set(await chats.pickable(state));
        models.forEach((model, i) => {
            // The one in use stays, even if hidden.
            if (!shown.has(model) && !same(model, ref)) {
                return;
            }
            const item = { id: String(i), title: model.name || model.id, checked: same(model, ref) };
            providers.set(model.providerID, [...(providers.get(model.providerID) || []), item]);
        });
        const items = [...providers].map(([id, children]) => ({
            title: Models.Get(id, "").providerName || id,
            checked: children.some((item) => item.checked),
            children,
        }));
        const id = await pick("btw-model", I18n.T("model.choose"), items.length === 1 ? items[0].children : items);
        const model = id && models[Number(id)];
        if (model && !same(model, ref)) {
            chats.setModel(state, { providerID: model.providerID, id: model.id });
        }
    };
    const variants = (current && current.variants) || [];
    const chosen = ref && ref.variant !== "default" ? ref.variant : undefined;
    const usual = current && current.experimental && current.experimental.defaultVariant;
    const variant = chosen || usual;
    const chooseVariant = async () => {
        const items = variants.map((item) => ({ id: item.id, title: named(item.id), checked: item.id === variant }));
        if (!usual) {
            items.unshift({ id: "default", title: I18n.T("model.default"), checked: !variant });
        }
        const id = await pick("btw-effort", I18n.T("model.effort"), items);
        if (id && id !== (variant || "default")) {
            chats.setModel(state, { providerID: ref.providerID, id: ref.id, ...(id === "default" ? {} : { variant: id }) });
        }
    };
    const trigger = (key, label, text, onPress) =>
        ui.row(
            { key, role: "button", label, help: label, h: 24, px: 6, gap: 4, align: "center", radius: 6, shrink: true, minW: 0,
                hover: "surface-hover", press: "surface-press", menuTrigger: true, onPress: () => task.spawn(onPress) },
            [ui.text(text, { ...SMALL, color: "text-weak" }), ui.icon("chevron-down", { size: 12, color: "icon-weak" })],
        );
    return ui.row({ key: "btw-pickers", w: "full", px: 10, pb: 8, gap: 2, align: "center" }, [
        trigger("btw-model", I18n.T("model.choose"), current ? current.name || current.id : (ref && ref.id) || I18n.T("model.choose"), chooseModel),
        variants.length ? trigger("btw-effort", I18n.T("model.effort"), variant ? named(variant) : I18n.T("model.default"), chooseVariant) : null,
    ].filter(Boolean));
}

exports.render = function (view, I18n, Menu, Models, chats, entry) {
    chats.version();
    const state = chats.peek(entry.id);
    if (!state) {
        // Restored with the window: its first read starts outside the render.
        task.defer(() => chats.ensure(entry));
        return ui.col({ w: "full", h: "full", fill: "bg-base", px: 16, py: 16 }, [ui.shimmer(I18n.T("chat.loading"), { size: 13 })]);
    }
    if (state.unread) {
        task.defer(() => chats.read(state));
    }
    const body = view.Memo(`btw-body-${entry.id}`, `${state.version}:${I18n.Locale().id}`, () => {
        const nodes = [];
        for (const message of state.messages) {
            if (message.type === "user") {
                nodes.push(question(message.id, message.text));
            } else if (message.type === "assistant") {
                nodes.push(answer(I18n, message, state.live[message.id]));
            } else if (message.type === "synthetic" && message.metadata && message.metadata.btw && message.metadata.btw.seen) {
                nodes.push(ui.text(I18n.T("chat.news"), { ...SMALL, key: message.id }));
            }
        }
        if (state.sending) {
            nodes.push(question("btw-sending", state.sending.text));
        }
        if (!state.loaded) {
            nodes.push(ui.shimmer(I18n.T("chat.loading"), { key: "btw-loading", size: 13 }));
        } else if (state.permissions.length) {
            state.permissions.forEach((item) => nodes.push(approval(I18n, chats, state, item)));
        } else if (state.busy || state.sending) {
            nodes.push(ui.shimmer(I18n.T("chat.working"), { key: "btw-working", size: 13 }));
        } else if (!state.messages.some((m) => m.type === "user")) {
            nodes.push(
                ui.text(I18n.T("chat.empty"), {
                    ...WEAK,
                    key: "btw-empty",
                    w: "full",
                }),
            );
        }
        if (state.error) {
            nodes.push(ui.text(state.error, { ...WEAK, key: "btw-error", role: "alert", color: "status-danger", w: "full" }));
        }
        return ui.col({ w: "full", px: 16, pt: 16, pb: 24, gap: 16 }, nodes.filter(Boolean));
    });
    return ui.col({ key: "btw-chat", w: "full", h: "full", fill: "bg-base" }, [
        ui.col({ key: `btw-scroll-${entry.id}`, w: "full", grow: 1, minH: 0, scrollY: true, stickBottom: true }, [body]),
        ui.row({ w: "full", px: 12, pb: state.models.length ? 4 : 12, pt: 8, gap: 8, align: "end" }, [
            ui.field({
                key: "btw-field",
                editor: state.editor,
                placeholder: I18n.T("field.placeholder"),
                multiline: true,
                keys: ["Enter"],
                grow: 1,
                minW: 0,
                maxH: 160,
            }),
            state.busy
                ? ui.iconButton({ key: "btw-stop", icon: "stop", label: I18n.T("field.stop"), variant: "contrast", onPress: () => chats.stop(state) })
                : ui.iconButton({ key: "btw-send", icon: "arrow-up", label: I18n.T("field.send"), variant: "contrast", onPress: () => chats.submit(state) }),
        ]),
        pickers(I18n, Menu, Models, chats, state),
    ].filter(Boolean));
};
