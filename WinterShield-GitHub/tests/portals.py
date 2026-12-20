"""Three independent sessions. Optional local capture against an isolated demo DB."""

from pathlib import Path
import os, sys, tempfile, threading
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app

capture = os.getenv("CAPTURE_DIR")
with tempfile.TemporaryDirectory() as tmp, sync_playwright() as pw:
    if not capture:
        app.TABLE = app.MODEL = None
        os.environ["DB_FILE"] = tmp + "/demo.db"
    else:
        assert (
            os.getenv("DRILL_LOCAL_ENDPOINT") == "http://127.0.0.1:8000"
            and app.TABLE == "WinterShieldTest"
        )
        Path(capture).mkdir(exist_ok=True)
    app.KEY = ""
    server = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Local)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    url = "http://127.0.0.1:" + str(server.server_port)
    errors = []
    b = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"))

    def snap(p, n):
        if capture:
            p.wait_for_timeout(360)
            p.evaluate(
                "window.scrollTo(0,0);document.getElementById('toast').textContent=''"
            )
            p.screenshot(path=capture + f"/{n:02}.png")
            print("saved", n, flush=True)

    def click(p, v):
        p.locator('[data-do="' + v + '"]:visible').first.click()

    def signin(role, code):
        p = b.new_page(viewport=dict(width=1440, height=810))
        p.set_default_timeout(28000)
        p.on("pageerror", lambda e: errors.append(str(e)))
        p.on("dialog", lambda d: d.accept())
        if not capture:
            p.route("https://api.open-meteo.com/**", lambda r: r.abort())
            p.route(
                "https://router.project-osrm.org/**",
                lambda r: r.fulfill(
                    json={
                        "code": "Ok",
                        "distances": [[4000], [5000], [2000], [8000], [6000]],
                    }
                ),
            )
        p.goto(url)
        p.locator(".role").first.wait_for()
        if role == "citizen":
            snap(p, 1)
        click(p, "login:" + role)
        p.locator("[name=code]").fill(code)
        p.locator("#login button").click()
        p.locator("#live").wait_for()
        return p

    c = signin("citizen", "1428")
    m = signin("ngo", "6139")
    v = signin("volunteer", "2537")
    snap(c, 2)
    click(c, "report")
    click(c, "example")
    c.wait_for_function("document.querySelector('[name=count]').value==='12'")
    snap(c, 3)
    c.locator("#newReport button.primary").click()
    c.locator(".entry").first.wait_for()
    snap(c, 4)
    m.bring_to_front()
    m.locator('[data-do="review:1"]').wait_for()
    snap(m, 5)
    click(m, "review:1")
    if not capture:
        click(m, "compare:1")
        m.get_by_text("Shortest available", exact=False).wait_for()
    snap(m, 6)
    m.locator("#reserve").click()
    m.locator('[data-do="cancel:1"]').wait_for()
    snap(m, 7)
    v.bring_to_front()
    v.locator('[data-do="claim:1"]').wait_for()
    snap(v, 8)
    click(v, "claim:1")
    v.locator('[data-do="depart:1"]').wait_for()
    snap(v, 9)
    click(v, "depart:1")
    v.locator('[data-do="complete:1"]').wait_for()
    snap(v, 10)
    c.bring_to_front()
    c.locator(".entry .pill").first.get_by_text("En route").wait_for()
    snap(c, 11)
    click(v, "complete:1")
    v.locator(".entry .pill").first.get_by_text("Delivered").wait_for()
    snap(v, 12)
    c.reload()
    c.locator(".entry .pill").first.get_by_text("Delivered").wait_for()
    snap(c, 13)
    m.bring_to_front()
    m.locator(".entry .pill").first.get_by_text("Delivered").wait_for()
    snap(m, 14)
    click(m, "analytics")
    snap(m, 15)
    click(m, "close")
    click(m, "activity")
    snap(m, 16)
    click(m, "close")
    for p in [v, m, c]:
        p.set_viewport_size(dict(width=390, height=844))
        assert p.evaluate("document.documentElement.scrollWidth<=innerWidth"), p.title()
    assert not errors, errors
    b.close()
    server.shutdown()
    server.server_close()
    print("Three-portal workflow passed")
