"""Seeds a main session, then keeps the server up while $R/hold exists."""
import os
src = open(os.path.join(os.path.dirname(os.path.abspath(__file__)), "checks.py")).read()
exec(src[: src.index('M = api("POST"')])
M = api("POST", "/api/session", {"location": {"directory": PROJ}, "title": "Main session"})["id"]
ask(M, "hello MAIN1")
open(f"{ROOT}/main", "w").write(M)
open(f"{ROOT}/hold", "w").close()
while os.path.exists(f"{ROOT}/hold"):
    time.sleep(0.5)
