from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    browser = p.chromium.launch()
    page = browser.new_page()
    page.on("pageerror", lambda e: print(e))
    page.on("console", lambda m: print(m.text[:150]))
    page.add_init_script("""
        window.Audio = class extends Audio {
            constructor() { super(); window.testAudio = this }
        }
    """)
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
    from pathlib import Path
    audio = Path(".voice/es_MX-claude-high.onnx").exists()
    def narrate(route):
        data = route.request.post_data_json
        if "last" not in data:
            san = "d4" if " w " in data["fen"] else "cxd4"
            expected = "Nf6" if san == "d4" else "Nxd4"
            route.fulfill(json={"san": san, "texto": "Plan del jugador.", "linea":[{"san":expected, "texto":"Espero "+expected}]})
            return
        assert data["effort"] == "high"
        assert data["style"] == "Familiar"
        assert data["history"][-1] == data["last"]
        assert len(data["memory"]["motor"]["despues"]) == 3
        assert isinstance(data["memory"]["motor"]["antes"], (int, float))
        if data["last"] == "d4":
            assert data["memory"]["recent"] == []
            route.fulfill(json={"texto": "El centro cambia. Ataca el peón.", "tema":"Centro",
                "flechas":[{"frase":1,"desde":"c5","hasta":"d4"},{"frase":2,"desde":"d4","hasta":"c5"}],
                "linea":[{"san":"cxd4","texto":"Paso 1"},{"san":"Nxd4","texto":"Paso 2"}]})
        else:
            assert {"source":"Blancas · Codex","expected":"Nf6","match":False} in data["memory"]["comparacion"]
            assert [p["vigente"] for p in data["memory"]["planes"]] == [False, True]
            assert data["memory"]["planes"][1]["linea"][0]["idea"] == "Espero Nxd4"
            assert data["memory"]["predicted"]["text"] == "Paso 1"
            assert data["memory"]["themes"][0]["theme"] == "Centro"
            route.fulfill(json={"texto":"Como se esperaba.","linea":[
                {"san":"Nxd4","texto":"Ya explicado"},{"san":"Nf6","texto":"Paso nuevo"}]})

    page.route("**/ask", narrate)
    page.click("#setup")
    page.select_option("#variant", "standard")
    page.fill("#resume", "e4 c5 Nf3 d6")
    for role in ["Blancas","Negras","Narrador"]:
        page.select_option(f'[aria-label="Motor {role}"]', "codex")
    page.select_option('[aria-label="Motor Negras"]', "claude")
    page.select_option('[aria-label="Motor Narrador"]', "claude")
    page.fill('[aria-label="Modelo Narrador"]', "claude-opus-5-6")
    page.select_option('[aria-label="Esfuerzo Narrador"]', "high")
    page.select_option('[aria-label="Perfil del narrador"]', "Familiar")
    page.click(".primary")
    page.wait_for_selector("#feed article")
    assert "Plan del jugador" in page.inner_text("#playerPlan")
    assert page.locator("#phrases button").count() == 2
    page.locator("#phrases button").nth(1).click()
    assert page.inner_text("#phrases [aria-pressed=true]") == "d4→c5"
    if audio:
        page.route("**/voice", lambda route: route.abort(), times=1)
        page.click("#voice")
        page.wait_for_selector("#voice:text('Reconectando')")
        page.wait_for_selector(".spoken:text('El centro cambia')")
        assert page.inner_text("#voice") == "Voz activa"
        assert page.locator(".hypothesis").count() == 1
        path = page.locator(".hypothesis path").get_attribute("transform")
        page.wait_for_selector(".spoken:text('Ataca el peón')")
        assert path != page.locator(".hypothesis path").get_attribute("transform")
        page.wait_for_selector("#idea .spoken:text('Paso 1')")
        page.click("#voice")
        assert page.locator(".spoken").count() == 0
    page.wait_for_selector("#idea:has-text('Paso 1')", timeout=12000)
    assert "Nf3" in page.inner_text("#moves")
    original = page.get_attribute("#pgn", "href")
    page.wait_for_selector("#idea:has-text('Paso 2')")
    assert page.get_attribute("#pgn", "href") == original
    page.wait_for_selector("#status:text('Volvemos')")
    assert page.get_attribute("#diagram", "aria-label") == page.get_attribute("#board", "aria-label")
    page.wait_for_selector("#idea:has-text('Paso nuevo')")
    assert page.locator("#line .reviewed").count() == 1
    assert "Ya visto" in page.inner_text("#feed")
    page.click("#pause")
    assert "Opus 5.6" in page.inner_text("#source")
    assert "Esperaba Nf6" in page.inner_text("#comparison")
    assert "✓ cxd4" in page.inner_text("#comparison")
    live = page.get_attribute("#board","aria-label")
    for label, expected in [("Blancas · Codex","Nf6"),("Negras · Claude","Nxd4")]:
        page.locator("#views button",has_text=label).click()
        page.click("#reply")
        assert page.inner_text("#idea") == "Espero "+expected
        assert live == page.get_attribute("#board","aria-label")
    page.locator("#views button",has_text="Stockfish").click()
    assert "Stockfish" in page.inner_text("#source")
    assert page.locator("#line button").count()
    page.locator("#views button",has_text="Narrador").click()
    assert page.inner_text("#idea") == "Como se esperaba."
    page.click("#reply")
    assert "Claude Code (negras)" in page.inner_text("#attribution")
    page.click("#plan")
    assert live == page.get_attribute("#board","aria-label")
    page.screenshot(path="/tmp/batalla-views.png")
    page.reload()
    page.click("#setup")
    assert page.get_by_label("Perfil del narrador").input_value() == "Familiar"
    page.unroute("**/ask")
    page.route("**/ask", lambda r: r.fulfill(json={"enfoque":"silencio","texto":"","linea":[]}))
    page.select_option('[aria-label="Motor Narrador"]', "claude")
    page.click(".primary")
    page.wait_for_selector("article strong:text('silencio')")
    assert "Sin comentario" in page.inner_text("#idea")
    page.locator("article").nth(1).wait_for(timeout=5500)
    assert not page.locator(".spoken").count()
    browser.close()
