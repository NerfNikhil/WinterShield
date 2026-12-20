"""Run with Playwright and its Chromium installed. No live AWS calls."""

import os
import sys
import threading
from pathlib import Path
from tempfile import TemporaryDirectory
from playwright.sync_api import sync_playwright

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
import app

with TemporaryDirectory() as folder, sync_playwright() as pw:
    app.TABLE = app.MODEL = None
    app.KEY = ""
    os.environ["DB_FILE"] = str(Path(folder) / "test.db")
    server = app.ThreadingHTTPServer(("127.0.0.1", 0), app.Local)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    browser = pw.chromium.launch(executable_path=os.getenv("CHROME_PATH"))
    page = browser.new_page(viewport=dict(width=1366, height=768))
    page.set_default_timeout(15000)
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.goto("http://127.0.0.1:" + str(server.server_port) + "/simulation")

    def click(name):
        page.locator('[data-action="' + name + '"]:visible').last.click()

    def expect(t):
        page.get_by_text(t, exact=False).first.wait_for()

    expect("100 of 100 assigned")
    page.route("https://tile.openstreetmap.org/**", lambda r: r.abort())
    page.route(
        "https://router.project-osrm.org/**",
        lambda r: r.fulfill(
            json={
                "routes": [
                    {
                        "geometry": {
                            "coordinates": [[77.228, 28.667], [77.225, 28.681]]
                        },
                        "distance": 3000,
                        "duration": 300,
                    }
                ]
            }
        ),
    )
    click("streets")
    expect("3.0 km")
    click("close")
    page.route("https://api.open-meteo.com/**", lambda r: r.abort())
    click("weather")
    expect("Weather service unavailable")
    click("close")
    click("demand")
    expect("4 projected unassigned")
    click("close")
    click("scenario")
    click("storm")
    expect("6 beds, 10 blankets, 2 volunteers")
    page.locator("#scenario button.primary").click()
    expect("80 of 100 assigned")
    click("recover")
    expect("80 → 100")
    click("close")
    click("review")
    expect("Limited by Volunteer capacity")
    click("close")
    click("report")
    click("sample")
    page.wait_for_function("document.querySelector('[name=count]').value==='12'")
    page.locator("#report button.primary").click()
    expect("80 of 112 assigned")
    click("filter")
    click("choose:Gaps")
    click("review")
    click("approve")
    expect("Simulate dispatch")
    click("dispatch")
    expect("Dispatched · Simulation")
    page.reload()
    expect("Dispatched · Simulation")
    page.set_viewport_size(dict(width=390, height=844))
    click("tab:3")
    other = browser.new_page()
    other.goto(page.url)
    other.locator('nav [data-action="tab:3"]').click()
    other.locator("#owner").select_option("2")
    click("claim:0")
    expect("Start trip")
    other.locator('[data-action="claim:0"]').click()
    other.get_by_text("Plan changed elsewhere", exact=False).wait_for()
    assert other.locator('[data-action="claim:0"]').count() == 0
    other.close()
    click("depart:0")
    click("complete:0")
    expect("10 of 80 blankets delivered")
    page.reload()
    click("tab:3")
    expect("10 of 80 blankets delivered")
    for tab in [3, 1, 2, 0]:
        click("tab:" + str(tab))
        assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    click("reset")
    click("confirmReset")
    expect("100 of 100 assigned")
    page.locator('.marker[data-action="site:10"]').click()
    expect("24 of 24 assigned")
    assert not errors, errors
    browser.close()
    server.shutdown()
    server.server_close()
    print("Browser workflow passed")
