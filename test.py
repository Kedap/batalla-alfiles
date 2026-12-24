from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.on("pageerror", lambda e: print(e))
    page.on("console", lambda m: print(m.text[:150]))
    page.goto("http://127.0.0.1:3030")
    page.select_option("#delay", "1")
    page.locator("article").nth(1).wait_for(timeout=15000)
    print(page.inner_text("body"))
    page.screenshot(path="/tmp/batalla.png")
    assert page.locator("article").count() >= 2
    page.click("#pause")
    assert "Continuar" in page.inner_text("#pause")
    live = page.get_attribute("#board", "aria-label")
    assert page.get_attribute("#diagram", "aria-label") == live
    assert page.locator("#diagram > svg").count() >= 1
    for step in ["before", "reply", "plan"]:
        page.click("#" + step)
        assert (page.get_attribute("#diagram", "aria-label") == live) == (step == "plan")
        assert page.get_attribute("#board", "aria-label") == live
    assert page.locator("#line button").count() >= 2
    page.locator("#line button").nth(1).click()
    assert page.get_attribute("#board", "aria-label") == live
    assert page.get_attribute("#diagram", "aria-label") != live
    for width in [390, 800, 1150, 1440]:
        page.set_viewport_size({"width": width, "height": 850})
        assert page.evaluate("document.body.scrollWidth <= innerWidth")
    from urllib.parse import unquote
    assert '[White "Stockfish"]' in unquote(page.get_attribute("#pgn", "href"))
    page.click("#setup")
    page.select_option("#variant", "three")
    page.click(".primary")
    page.wait_for_selector("article")
    assert "Jaques" in page.inner_text("#checks")
    def narrate(route):
        data = route.request.post_data_json
        assert data["history"][-1] == data["last"]
        route.fulfill(json={"texto": "Veamos dos pasos.", "linea": [
            {"san": move, "texto": "Paso " + str(i)}
            for i, move in enumerate(data["pv"][:2], 1)
        ]})

    page.route("**/ask", narrate)
    page.click("#setup")
    page.select_option("#variant", "standard")
    page.select_option('[aria-label="Motor Narrador"]', "codex")
    page.click(".primary")
    page.wait_for_selector("#idea:text('Paso 1')", timeout=12000)
    original = page.get_attribute("#pgn", "href")
    page.wait_for_selector("#idea:text('Paso 2')")
    assert page.get_attribute("#pgn", "href") == original
    page.wait_for_selector("#status:text('Volvemos')")
    assert page.get_attribute("#diagram", "aria-label") == page.get_attribute("#board", "aria-label")
    browser.close()
