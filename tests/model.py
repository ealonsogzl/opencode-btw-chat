"""Scripted OpenAI-compatible chat endpoint. Logs every request body it gets."""
import json, sys, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

PORT, LOG = int(sys.argv[1]), sys.argv[2]
seen = []


def text_of(message):
    content = message.get("content")
    if isinstance(content, str):
        return content
    return "\n".join(p.get("text", "") for p in content or [] if isinstance(p, dict))


# Canned replies for the README screenshot.
DEMO = {
    "Load the station data": "Done. `load_stations.py` reads the 42 station files and writes a single table to `data/stations.csv`.",
    "Why CSV here?": "Mostly for convenience: the script already used `pandas.to_csv`, and the file is easy to inspect.\n\nThe downside is that **types are lost** and every read parses the whole file. With 42 stations, Parquet would be smaller and faster to load.",
}


def plan(messages):
    """Tool call or text, from the last user turn and whether a tool already answered it."""
    last_user = max(i for i, m in enumerate(messages) if m["role"] == "user")
    ask = text_of(messages[last_user])
    if any(m["role"] == "tool" for m in messages[last_user:]):
        return "text", "DONE: " + text_of(messages[-1])[:160]
    for prompt, reply in DEMO.items():
        if prompt in ask:
            return "text", reply
    if "Tell it to use Parquet" in ask:
        return "tool", ("btw_handoff", {"message": "Please write the station table to data/stations.parquet instead of CSV, and update the readers."})
    if "[[WRITE]]" in ask:
        return "tool", ("write", {"path": "hacked.txt", "filePath": "hacked.txt", "content": "x"})
    if "[[READ]]" in ask:
        return "tool", ("read", {"path": "notes.txt", "filePath": "notes.txt"})
    if "[[HANDOFF]]" in ask:
        return "tool", ("btw_handoff", {"message": "use parquet instead of csv"})
    if "[[BYPASS" in ask:
        target = ask.split("[[BYPASS ")[1].split("]]")[0]
        code = f'return await tools.opencode.session.prompt({{ sessionID: "{target}", text: "BYPASSED-APPROVAL" }})'
        return "tool", ("execute", {"code": code})
    if "[[SLOW]]" in ask:
        time.sleep(4)
    return "text", "ECHO: " + ask[-160:]


class H(BaseHTTPRequestHandler):
    def log_message(self, *a):
        pass

    def do_POST(self):
        body = json.loads(self.rfile.read(int(self.headers["content-length"])))
        seen.append(body)
        with open(LOG, "a") as f:
            f.write(json.dumps(body) + "\n")
        kind, value = plan(body["messages"])
        base = {"id": f"c{len(seen)}", "object": "chat.completion.chunk", "created": 1, "model": body["model"]}
        if kind == "text":
            delta, finish = {"role": "assistant", "content": value}, "stop"
        else:
            name, args = value
            call = {"index": 0, "id": f"call_{len(seen)}", "type": "function"}
            call["function"] = {"name": name, "arguments": json.dumps(args)}
            delta, finish = {"role": "assistant", "tool_calls": [call]}, "tool_calls"
        usage = {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15}
        if not body.get("stream"):
            out = {**base, "object": "chat.completion", "usage": usage}
            out["choices"] = [{"index": 0, "message": delta, "finish_reason": finish}]
            data = json.dumps(out).encode()
            self.send_response(200)
            self.send_header("content-type", "application/json")
            self.end_headers()
            return self.wfile.write(data)
        self.send_response(200)
        self.send_header("content-type", "text/event-stream")
        self.end_headers()
        if kind == "text" and "[[STREAM]]" in value:
            for i in range(24):
                piece = {**base, "choices": [{"index": 0, "delta": {"role": "assistant", "content": f"chunk{i} **bold** "}, "finish_reason": None}]}
                self.wfile.write(b"data: " + json.dumps(piece).encode() + b"\n\n"); self.wfile.flush(); time.sleep(0.25)
        for chunk in (
            {**base, "choices": [{"index": 0, "delta": delta, "finish_reason": None}]},
            {**base, "choices": [{"index": 0, "delta": {}, "finish_reason": finish}]},
            {**base, "choices": [], "usage": usage},
        ):
            self.wfile.write(b"data: " + json.dumps(chunk).encode() + b"\n\n")
        self.wfile.write(b"data: [DONE]\n\n")


ThreadingHTTPServer(("127.0.0.1", PORT), H).serve_forever()
