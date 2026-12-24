// Draws one side chat: its messages, the approvals it waits for, and its text field.

const ui = require("@opencode/ui");

const WEAK = Object.freeze({ size: 13, lineHeight: 20, color: "text-weak", wrap: true });
const SMALL = Object.freeze({ size: 12, lineHeight: 18, color: "text-faint", truncate: true, shrink: true, minW: 0 });

function toolLine(part) {
    const input = part.state.input;
    const of = input && typeof input === "object" ? input : {};
    const target = of.path || of.filePath || of.pattern || of.query || of.url || of.message || "";
    const mark = part.state.status === "error" ? " · rechazada o con error" : "";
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

function answer(message, live) {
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
            nodes.push(ui.text(toolLine(part), { ...SMALL, key: `${message.id}-${i}` }));
        }
    });
    // Text whose start this window has not read yet.
    if (!done && live && live.length > nth && live[nth]) {
        nodes.push(ui.markdown({ key: `${message.id}-live`, source: live[nth], streaming: true, lineHeight: 22, w: "full" }));
    }
    if (message.error && message.error.type === "aborted") {
        nodes.push(ui.text("Detenido", { ...SMALL, key: `${message.id}-error` }));
    } else if (message.error) {
        nodes.push(
            ui.text(message.error.message || "El modelo devolvió un error", { ...WEAK, key: `${message.id}-error`, color: "status-danger" }),
        );
    }
    return nodes.length ? ui.col({ key: message.id, w: "full", gap: 8 }, nodes) : null;
}

function approval(chats, state, item) {
    const handoff = item.action === "btw_handoff";
    return ui.col({ key: item.id, w: "full", px: 12, py: 12, gap: 10, radius: 10, fill: "surface-2" }, [
        ui.text(item.message || `¿Permitir ${item.action}?`, { size: 13, lineHeight: 20, weight: "medium", wrap: true }),
        // The whole text, however long: it is what gets approved.
        ui.col({ key: `${item.id}-text`, w: "full", maxH: 240, scrollY: true }, [
            ui.text(item.resources.join("\n"), { ...WEAK, color: "text-chrome", selectable: true, w: "full" }),
        ]),
        ui.row({ w: "full", gap: 8, justify: "end" }, [
            ui.button({
                key: "btw-deny",
                text: handoff ? "No enviar" : "Denegar",
                variant: "outline",
                size: "small",
                onPress: () => chats.reply(state, item.id, "reject"),
            }),
            ui.button({
                key: "btw-allow",
                text: handoff ? "Enviar a la principal" : "Permitir una vez",
                variant: "contrast",
                size: "small",
                onPress: () => chats.reply(state, item.id, "once"),
            }),
        ]),
    ]);
}

exports.render = function (view, chats, entry) {
    chats.version();
    const state = chats.peek(entry.id);
    if (!state) {
        // Restored with the window: its first read starts outside the render.
        task.defer(() => chats.ensure(entry));
        return ui.col({ w: "full", h: "full", fill: "bg-base", px: 16, py: 16 }, [ui.shimmer("Cargando", { size: 13 })]);
    }
    const body = view.Memo(`btw-body-${entry.id}`, state.version, () => {
        const nodes = [];
        for (const message of state.messages) {
            if (message.type === "user") {
                nodes.push(question(message.id, message.text));
            } else if (message.type === "assistant") {
                nodes.push(answer(message, state.live[message.id]));
            } else if (message.type === "synthetic" && message.metadata && message.metadata.btw && message.metadata.btw.seen) {
                nodes.push(ui.text("Recibidas las novedades de la principal", { ...SMALL, key: message.id }));
            }
        }
        if (state.sending) {
            nodes.push(question("btw-sending", state.sending.text));
        }
        if (!state.loaded) {
            nodes.push(ui.shimmer("Cargando", { key: "btw-loading", size: 13 }));
        } else if (state.permissions.length) {
            state.permissions.forEach((item) => nodes.push(approval(chats, state, item)));
        } else if (state.busy || state.sending) {
            nodes.push(ui.shimmer("Trabajando", { key: "btw-working", size: 13 }));
        } else if (!state.messages.some((m) => m.type === "user")) {
            nodes.push(
                ui.text("Pregunta lo que quieras sobre esta sesión. Para pasarle algo a la principal, di «dile que…».", {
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
        ui.row({ w: "full", px: 12, pb: 12, pt: 8, gap: 8, align: "end" }, [
            ui.field({
                key: "btw-field",
                editor: state.editor,
                placeholder: "Pregunta en el chat lateral…",
                multiline: true,
                keys: ["Enter"],
                grow: 1,
                minW: 0,
                maxH: 160,
            }),
            state.busy
                ? ui.iconButton({ key: "btw-stop", icon: "stop", label: "Detener", variant: "contrast", onPress: () => chats.stop(state) })
                : ui.iconButton({ key: "btw-send", icon: "arrow-up", label: "Enviar", variant: "contrast", onPress: () => chats.submit(state) }),
        ]),
    ]);
};

exports.closed = function (entries, reopen) {
    return ui.col({ key: "btw-closed", w: "full", gap: 4 }, [
        ui.text("Chats laterales", { ...SMALL, key: "btw-closed-title" }),
        ...entries.slice(0, 10).map((entry, i) =>
            ui.row(
                {
                    key: `btw-closed-${i}`,
                    role: "button",
                    label: `Reabrir ${entry.title}`,
                    w: "full",
                    h: 32,
                    px: 8,
                    gap: 8,
                    align: "center",
                    radius: 6,
                    hover: "surface-hover",
                    press: "surface-press",
                    onPress: () => reopen(entry.id),
                },
                [
                    ui.icon("comment", { size: 16, color: "icon-weak" }),
                    ui.text(entry.title, { size: 13, lineHeight: 20, truncate: true, shrink: true, minW: 0 }),
                ],
            ),
        ),
    ]);
};
