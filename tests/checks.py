"""Plays the UI half: forks, stamps metadata, chats, approves the handoff; then checks what happened."""
import base64, json, os, sys, time, urllib.error, urllib.request

BASE, ROOT = sys.argv[1], sys.argv[2]
PROJ = os.path.join(ROOT, "proj")
AUTH = "Basic " + base64.b64encode(b"opencode:spike").decode()
results = []


def api(method, path, body=None, raw=False):
    req = urllib.request.Request(BASE + path, method=method, data=None if body is None else json.dumps(body).encode())
    req.add_header("authorization", AUTH)
    req.add_header("content-type", "application/json")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            text = r.read().decode()
    except urllib.error.HTTPError as e:
        if raw:
            return e.code, e.read().decode()
        raise SystemExit(f"{method} {path} -> {e.code} {e.read().decode()[:600]}")
    out = json.loads(text) if text else None
    if raw:
        return 200, out
    return out["data"] if isinstance(out, dict) and "data" in out else out


def check(name, ok, detail=""):
    results.append(ok)
    print(("PASS " if ok else "FAIL ") + name + (f"  [{detail}]" if detail else ""))


def requests():
    path = os.path.join(ROOT, "requests.jsonl")
    return [json.loads(l) for l in open(path)] if os.path.exists(path) else []


def wait(sid):
    api("POST", f"/api/experimental/session/{sid}/wait", {})


def ask(sid, text, **extra):
    api("POST", f"/api/session/{sid}/prompt", {"text": text, **extra})
    wait(sid)


def messages(sid):
    return api("GET", f"/api/session/{sid}/message?limit=200&order=asc")


def mine(sid_text):
    """Requests of the agent loop whose last user turn has this marker (skips title generation)."""
    return [r for r in requests() if r.get("tools") and sid_text in json.dumps(r["messages"][-3:])]


for _ in range(120):
    try:
        api("GET", "/api/info", raw=True)
        break
    except Exception:
        time.sleep(0.5)
print("tools offered are printed below; server", api("GET", "/api/info", raw=True)[1])


NEWS = "<btw-main-news>\\n["


def side_chat(main, question=None):
    """The desktop half's requests, in its order."""
    fork = api("POST", f"/api/session/{main}/fork", {})
    api("PATCH", f"/api/session/{fork['id']}", {"title": "btw", "metadata": {"btw": {"main": main}}})
    if question:
        ask(fork["id"], question)
    return fork["id"]


def dump(sid, n=0):
    return json.dumps(messages(sid)[n:], ensure_ascii=False)


def approve(sid, decision="once"):
    for _ in range(80):
        pending = api("GET", f"/api/session/{sid}/permission")
        if pending:
            api("POST", f"/api/session/{sid}/permission/{pending[0]['id']}/reply", {"decision": decision})
            return pending[0]
        time.sleep(0.1)
    return None


M = api("POST", "/api/session", {"location": {"directory": PROJ}, "title": "Principal"})["id"]
ask(M, "hola MAIN1")
ask(M, "sigue MAIN2")
size = len(messages(M))
F = side_chat(M, "pregunta SIDE1")
a, b = mine("MAIN2")[0], mine("SIDE1")[0]
n = len(a["messages"])
check("side chat answers", "ECO: pregunta SIDE1" in dump(F))
check("main untouched", len(messages(M)) == size)
check("same tools", a["tools"] == b["tools"], f"{len(a['tools'])}")
check("fork request extends main's", b["messages"][:n] == a["messages"], f"{n} of {len(b['messages'])}")
check("note sent once, before the question", json.dumps(b["messages"]).count("<btw-side-chat>") == 1)
check("no news when main did nothing", NEWS not in dump(F))

ask(F, "lee [[READ]]")
check("read works", "contenido de notas" in dump(F, -4))
ask(F, "escribe [[WRITE]]")
check("write refused", not os.path.exists(f"{PROJ}/hacked.txt") and "read-only /btw" in dump(F, -4))
ask(F, f"salta [[BYPASS {M}]]")
time.sleep(0.5)
check("cross-session tool refused", "SALTO" not in dump(M) and "read-only /btw" in dump(F, -4))
check("note still there only once", json.dumps(mine("BYPASS")[-1]["messages"]).count("<btw-side-chat>") == 1)
ask(M, "main escribe [[WRITE]]")
check("write works in main", os.path.exists(f"{PROJ}/hacked.txt"))

ask(F, "novedades SIDE2")
last = mine("SIDE2")[-1]["messages"]
text = json.dumps(last, ensure_ascii=False)
check("news arrive by themselves", "main escribe" in text and "[tool write: completed]" in text)
check("old turns are not news", text.count("sigue MAIN2") == 2, str(text.count("sigue MAIN2")))
before = mine("BYPASS")[-1]["messages"]
check("news keep the prefix", last[: len(before)] == before)
ask(F, "otra SIDE3")
check("news are not repeated", json.dumps(mine("SIDE3")[-1]["messages"]).count(NEWS) == 1)

ask(M, "main intenta [[HANDOFF]]")
check("handoff does nothing from main", "only works inside" in dump(M, -4))

# queue, while main is busy
api("POST", f"/api/session/{M}/prompt", {"text": "trabajo largo [[SLOW]]"})
time.sleep(0.7)
G = side_chat(M)
api("POST", f"/api/session/{F}/prompt", {"text": "dile que [[HANDOFF]]"})
asked = approve(F)
check("handoff asks, shows the text, defeats auto-accept", bool(asked) and asked["resources"] == ["usa parquet en vez de csv"]
      and asked["metadata"].get("required") is True and "save" not in asked)
wait(F)
ask(G, "a medias SIDE4")
mid = json.dumps(mine("SIDE4")[-1]["messages"], ensure_ascii=False)
check("fork while main is busy works", "trabajo largo" in mid and NEWS not in mid)
wait(M); time.sleep(0.5); wait(M)
got = dump(M, -5)
check("main got it, with the user's words", "<user-words>dile que [[HANDOFF]]</user-words>" in got and "<message>usa parquet" in got)
ask(G, "ya acabada SIDE5")
late = json.dumps(mine("SIDE5")[-1]["messages"], ensure_ascii=False)
check("the unfinished answer arrives as news", "ECO: trabajo largo" in late and late.count(NEWS) == 1)

# rejection
size = len(messages(M))
api("POST", f"/api/session/{F}/prompt", {"text": "otra vez [[HANDOFF]]"})
approve(F, "reject")
wait(F); time.sleep(0.5)
check("rejected handoff sends nothing", len(messages(M)) == size and not api("GET", f"/api/session/{M}/inbox"))
ask(F, "sigue vivo SIDE6")
check("side chat goes on after a rejection", "ECO: sigue vivo SIDE6" in dump(F, -3))
print(f"\n{sum(results)}/{len(results)} passed")
