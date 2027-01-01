import os
import zipfile

import pytest


def test_case_workflow(tmp_path, monkeypatch):
    playwright = pytest.importorskip("playwright.sync_api")
    monkeypatch.setenv("LINK_GRAPH_HOME", str(tmp_path))
    from app import create_app
    from desktop import local_server

    app = create_app(tmp_path)
    errors = []
    with local_server(app) as url, playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_BIN"))
        page = browser.new_page(viewport={"width": 1380, "height": 810})
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda e: (
                errors.append(e.text)
                if e.type == "error" and "favicon" not in e.text
                else None
            ),
        )
        page.goto(url)

        def click(action):
            page.locator(f'[data-action="{action}"]:visible').first.click()

        def submit():
            page.locator("dialog button[type=submit]").click()
            page.wait_for_selector("dialog", state="hidden")

        def add(text):
            click("add")
            page.fill("input[name=label]", text)
            submit()

        def saved():
            page.wait_for_selector("#state:not(.unsaved)", state="attached")

        def new(name):
            click("new")
            page.fill("input[name=name]", name)
            submit()
            page.wait_for_selector("#work:visible")

        new("Alpha")
        add("Project A")
        saved()
        a = app.state.store.listing()[0]["id"]
        page.reload()
        page.get_by_text("Project A", exact=True).first.wait_for()
        click("home")
        new("Beta")
        b = app.state.store.listing()[0]["id"]
        page.uncheck("#auto")
        add("Project B")
        click("save")
        saved()
        assert len(app.state.store.get(b)["document"]["nodes"]) == 1
        page.select_option("#switch", a)
        page.get_by_text("Project A", exact=True).first.wait_for()
        add("Extra")
        click("undo")
        assert page.locator("#items .entry").count() == 1
        click("redo")
        assert page.locator("#items .entry").count() == 2
        page.check("#auto")
        page.route(
            "**/api/search",
            lambda route: route.fulfill(
                json={
                    "nodes": [
                        {"id": "sample", "type": "domain", "label": "sample.example"}
                    ],
                    "edges": [],
                }
            ),
        )
        page.fill("#query", "sample.example")
        page.press("#query", "Enter")
        page.get_by_text("sample.example", exact=True).first.wait_for()
        saved()
        assert [n["label"] for n in app.state.store.get(a)["document"]["nodes"]] == [
            "Project A",
            "Extra",
            "sample.example",
        ]
        page.locator("#items .entry").first.click()
        click("edit")
        page.fill("textarea[name=note]", "Нотатка")
        page.fill("input[name=confidence]", "86")
        submit()
        click("pin")
        click("attach")
        page.set_input_files(
            "input[name=files]",
            {"name": "proof.txt", "mimeType": "text/plain", "buffer": b"Alpha"},
        )
        submit()
        click("files")
        click("preview")
        click("verify")
        page.wait_for_selector("dialog #toast:visible")
        click("close")
        click("comments")
        page.fill("#comment textarea", "example")
        page.locator("#comment button").click()
        click("analysis")
        click("path")
        assert page.locator("#result").inner_text()
        click("export")
        with page.expect_download() as downloaded:
            page.locator("a[download]", has_text="ZIP").click()
        with zipfile.ZipFile(downloaded.value.path()) as archive:
            assert len(archive.namelist()) == 2
        click("close")
        page.reload()
        page.wait_for_selector("#items .entry")
        doc = app.state.store.get(a)["document"]
        assert doc["nodes"][0]["data"]["pinned"]
        assert doc["nodes"][0]["data"]["confidence"] == 86
        assert doc["comments"][0]["text"] == "example"
        click("timeline")
        click("restore")
        submit()
        assert app.state.store.get(a)["timeline"][0]["action"] == "restore"
        click("home")
        click("example")
        page.locator("#items .entry").first.wait_for()
        page.select_option("#lang", "de")
        page.wait_for_selector("html[lang=de]")
        page.wait_for_selector("#items .entry")
        page.set_viewport_size({"width": 390, "height": 844})
        page.reload()
        page.wait_for_selector("#controls")
        for action in ["full", "left", "right"]:
            pos = page.locator(
                f'#controls button[data-action="{action}"]'
            ).bounding_box()
            assert 0 <= pos["x"] and pos["x"] + pos["width"] <= 390
        assert not errors, errors
        browser.close()


def test_events_map_types_and_case_lock(tmp_path):
    playwright = pytest.importorskip("playwright.sync_api")
    from app import create_app
    from desktop import local_server

    errors = []
    app = create_app(tmp_path)
    with local_server(app) as url, playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_BIN"))
        page = browser.new_page(viewport={"width": 1366, "height": 810})
        page.set_default_timeout(10000)
        page.on("pageerror", lambda error: errors.append(str(error)))
        page.goto(url)

        def click(action):
            page.locator(f'[data-action="{action}"]:visible').first.click()

        def fill(key, value):
            page.fill(f"dialog [name='{key}']", value)

        def submit():
            page.click("dialog button[type=submit]")
            page.wait_for_selector("dialog", state="hidden")

        click("example")
        page.locator("#items .entry").nth(6).wait_for()
        click("chronology")
        assert "8 / 9" in page.inner_text("#stepStats")
        click("prevStep")
        assert "7 / 9" in page.inner_text("#stepStats")
        page.select_option("#lang", "fr")
        page.wait_for_selector("html[lang=fr] header:not([inert])")
        assert "7 / 9" in page.inner_text("#stepStats")
        page.select_option("#lang", "uk")
        page.wait_for_selector("html[lang=uk] header:not([inert])")
        page.press("#position", "Home")
        assert page.input_value("#position") == "0"
        click("play")
        page.wait_for_selector("#eventList .active")
        click("pause")
        page.press("#position", "End")
        click("geoView")
        page.locator(".geoPin").nth(5).wait_for()
        assert "6 / 6" in page.inner_text("#stepStats")
        click("route")
        page.locator("#scene").click(position={"x": 180, "y": 260})
        assert page.input_value("input[name=lat]")
        assert page.input_value("input[name=lon]")
        fill("eventName", "A test visit")
        fill("at", "2026-04-10T09:00")
        page.locator("dialog details summary").last.click()
        page.locator("dialog select[data-edge]").first.select_option("ends")
        submit()
        page.get_by_text("A test visit", exact=True).first.wait_for()
        click("eventEdit")
        fill("place", "Site 1")
        submit()
        page.wait_for_selector("#eventDetails :text('Site 1')")
        click("graphView")
        click("entityTypes")
        for kind, name, key in [
            ("node", "Station", "Code"),
            ("edge", "Railway", "Line"),
        ]:
            page.click("#typeNew")
            page.select_option("select[name=kind]", kind)
            fill("typeName", name)
            page.locator(".symbols label").nth(1).click()
            fill("attrs", key)
            page.click("dialog button[type=submit]")
            page.wait_for_selector("#typeNew")
        click("close")
        click("add")
        fill("label", "Test station")
        page.select_option("select[name=type]", label="Station")
        fill("attr-0", "LE1")
        submit()
        click("protect")
        password = "test passphrase 24"
        fill("password", password)
        fill("confirmPassword", password)
        submit()
        click("lock")
        page.wait_for_selector("#cards [data-action=open]")
        assert "Aurora" not in page.inner_text("#cards")
        click("open")
        fill("password", "incorrect password")
        page.click("dialog button[type=submit]")
        page.wait_for_selector("dialog #toast:visible")
        fill("password", password)
        submit()
        page.get_by_text("Test station", exact=True).first.wait_for()
        click("geoView")
        page.locator(".geoPin").nth(6).wait_for()
        assert "Site 1" in page.inner_text("#eventDetails")
        click("export")
        with page.expect_download() as downloaded:
            page.locator("dialog a[download]", has_text="ZIP").click()
        with zipfile.ZipFile(downloaded.value.path()) as archive:
            manifest = archive.read(archive.namelist()[0])
            assert b"LE1" in manifest and b"Railway" in manifest
        click("close")
        click("eventDelete")
        submit()
        page.wait_for_selector("#stepIndex:text('6 / 6')")
        click("lock")
        page.wait_for_selector("#dashboard:visible")
        click("new")
        fill("name", "Initially encrypted")
        page.check("input[name=secure]")
        fill("password", password)
        fill("confirmPassword", password)
        submit()
        page.wait_for_selector("#work:visible")
        cid = app.state.store.listing()[0]["id"]
        app.state.store.vault.forget(cid, all_sessions=True)
        click("add")
        fill("label", "Pending changes")
        submit()
        click("save")
        page.wait_for_selector("body.suspended")
        fill("password", password)
        submit()
        click("lock")
        page.wait_for_selector("#dashboard:visible")
        assert "Initially encrypted" not in page.inner_text("#cards")
        assert app.state.store.listing()[0]["rev"] == 2
        assert not errors, errors
        browser.close()


def test_investigation_workflow(tmp_path):
    import io

    from PIL import Image

    playwright = pytest.importorskip("playwright.sync_api")
    from app import create_app
    from desktop import local_server

    app = create_app(tmp_path)
    errors = []
    with local_server(app) as url, playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_BIN"))
        page = browser.new_page(viewport={"width": 1366, "height": 810})
        page.set_default_timeout(10000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)

        def click(action):
            page.locator(f'[data-action="{action}"]:visible').first.click()

        def fill(key, value):
            page.fill(f'#dialog [name="{key}"]', value)

        def submit():
            page.click("#dialog button[type=submit]")
            page.wait_for_selector("#dialog", state="hidden")

        password = "demo test passphrase"

        def secret(value):
            fill("password", value)
            fill("confirmPassword", value)

        click("example")
        page.wait_for_selector("#work:not([inert]):visible")
        cid = app.state.store.listing()[0]["id"]
        click("profiles")
        page.click("#profileEdit")
        fill("full_name", "Mira Example")
        fill("aliases", "Mira\nEm")
        fill("contacts", "contact@example.com")
        buf = io.BytesIO()
        Image.new("RGB", (24, 32), "navy").save(buf, "PNG")
        page.set_input_files(
            "#photoFile",
            {"name": "example.png", "mimeType": "image/png", "buffer": buf.getvalue()},
        )
        page.wait_for_selector("#portrait img")
        page.click("#dialog button[type=submit]")
        page.get_by_text("Mira Example", exact=True).first.wait_for()
        assert "contact@example.com" in page.inner_text("#profileBody")
        page.locator("[data-moment]").first.click()
        assert page.input_value("#position") == "2"
        click("insights")
        assert page.input_value("#asOf") == "2026-03-08"
        assert page.input_value("#asTime") == "11:00"
        assert "3" in page.inner_text("#networkCount")
        page.click("#wholeCase")
        page.click('[data-stat="cycles"]')
        assert page.locator("#statRows button").count() == 3
        page.click('[data-stat="routes"]')
        page.fill("#depth", "1")
        page.click("#runPaths")
        assert page.locator("#statRows button").count() == 1
        click("close")
        click("graphView")
        click("hypotheses")
        page.click("#addTheory")
        fill("statement", "Test hypothesis")
        page.select_option("[name=decision]", "confirmed")
        page.click("#addFact")
        fill("factText", "Document 1")
        page.select_option("[name=verdict]", "contradicts")
        page.select_option("[name=evidenceEvent]", index=1)
        page.select_option("[name=evidenceNode]", index=1)
        page.click("#dialog button[type=submit]")
        page.wait_for_selector(".theory .confirmed")
        assert (
            page.locator(".theory").nth(1).locator(".contradicts b").inner_text() == "1"
        )
        click("close")
        click("save")
        page.wait_for_selector("#state:not(.unsaved)", state="attached")
        doc = app.state.store.get(cid)["document"]
        assert doc["nodes"][1]["profile"]["organization_ids"]
        assert (
            len(doc["hypotheses"]) == 2
            and doc["hypotheses"][1]["status"] == "confirmed"
        )
        page.reload()
        click("profiles")
        page.wait_for_selector("#profileBody img")
        click("close")
        click("protect")
        secret(password)
        submit()
        click("changePassword")
        fill("current_password", password)
        secret(password + "2")
        submit()
        page.keyboard.press("Control+l")
        page.wait_for_selector("body.suspended")
        fill("password", password + "2")
        submit()
        click("export")
        page.check("#redact")
        assert page.locator("#formats a").count() == 6
        with page.expect_download() as downloaded:
            page.locator("#formats a", has_text="HTML").click()
        assert b"Mira Example" not in downloaded.value.path().read_bytes()
        page.click("#encryptedExport")
        secret(password + "3")
        with page.expect_download() as downloaded:
            submit()
        archive = tmp_path / "case.lgcase"
        downloaded.value.save_as(archive)
        assert archive.read_bytes().startswith(b"LGCASE")
        click("lock")
        click("import")
        page.set_input_files("#dialog [name=file]", archive)
        fill("password", password + "3")
        submit()
        click("profiles")
        page.get_by_text("Mira Example", exact=True).first.wait_for()
        click("close")
        click("lock")
        click("backup")
        click("backupSecure")
        secret(password + "4")
        with page.expect_download() as downloaded:
            submit()
        assert downloaded.value.path().read_bytes().startswith(b"LGBACKUP")
        page.keyboard.press("Control+l")
        page.fill("#screen [name=password]", password)
        page.fill("#screen [name=confirmPassword]", password)
        page.click("#screen button[type=submit]")
        page.wait_for_selector("#screen [name=confirmPassword]", state="detached")
        page.fill("#screen [name=password]", password)
        page.click("#screen button[type=submit]")
        page.wait_for_selector("#screen", state="hidden")
        assert not errors, errors
        browser.close()


def test_investigation_lab(tmp_path, monkeypatch):
    playwright = pytest.importorskip("playwright.sync_api")
    monkeypatch.setenv("LINK_GRAPH_HOME", str(tmp_path))
    from test_lab import CSV, photo

    from app import create_app
    from backend.evidence import attach
    from desktop import local_server

    app = create_app(tmp_path)
    store = app.state.store
    c = store.create(
        dict(
            name="Review",
            nodes=[
                dict(id=k, type="profile", label=v)
                for k, v in zip(
                    "ABCD",
                    ["Alexander Kovalenko", "Олександр Коваленко", "Index", "Studio"],
                )
            ],
            edges=[],
        )
    )
    attach(
        store,
        c["id"],
        1,
        [("scan.jpg", photo()), ("test.txt", b"alex@example.org\nInvoice ID: 456\n")],
        [],
        "",
        "",
    )
    errors = []
    with local_server(app) as url, playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_BIN"))
        page = browser.new_page(viewport={"width": 1360, "height": 820})
        page.set_default_timeout(6000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on("dialog", lambda d: d.accept())
        page.on("response", lambda r: errors.append(r.url) if r.status >= 400 else None)
        page.goto(url)
        page.locator('[data-action="open"]').first.click()
        page.locator('[data-action="lab"]').click()

        def ready():
            page.wait_for_selector("#lab:not([inert]) #labBody h2")
            assert not errors

        def tab(v):
            page.locator(f'[data-lab=tab][data-ref="{v}"]').click()
            ready()

        def hit(v):
            page.locator(f'[data-lab="{v}"]').first.click()
            ready()

        def doc():
            return store.get(c["id"])["document"]

        ready()
        tab("plugins")
        page.set_input_files(
            "[name=manifest]",
            {
                "name": "invoice.json",
                "mimeType": "application/json",
                "buffer": b'{"name":"Invoice","permission":"document.text","fields":{"ID":"Invoice ID:"}}',
            },
        )
        hit("grant")
        tab("files")
        hit("scan")
        assert len(doc()["events"]) == 1
        assert doc()["events"][0]["lat"] == 52.5
        tab("mentions")
        assert "456" in page.inner_text("#labBody")
        hit("all")
        hit("add")
        assert len(doc()["nodes"]) == 8
        tab("matches")
        hit("merge")
        assert len(doc()["nodes"]) == 7
        tab("finance")
        page.set_input_files(
            "[name=statement]",
            {"name": "bank.csv", "mimeType": "text/csv", "buffer": CSV},
        )
        hit("parse")
        hit("import")
        assert len(doc()["transfers"]) == 4
        hit("draw")
        page.wait_for_selector("#flowEUR canvas")
        tab("corporate")
        page.select_option("[name=owner]", "A")
        page.select_option("[name=company]", "C")
        page.fill("[name=share]", "60")
        page.fill("[name=source]", "Register")
        hit("role")
        assert len(doc()["roles"]) == 1
        page.wait_for_selector("#ownership canvas")
        tab("conflicts")
        for year in ("1990", "2000"):
            page.locator("#lab details summary").first.click()
            page.fill("[name=value]", year)
            page.fill("#lab [name=source]", "Profile " + year)
            hit("claim")
        assert "1990 / 2000" in page.inner_text("#labBody")
        tab("audit")
        assert "Об’єднання карток" in page.inner_text("#labBody")
        assert not errors
        browser.close()


def test_switch_languages_in_encrypted_case(tmp_path):
    playwright = pytest.importorskip("playwright.sync_api")
    from app import create_app
    from backend.locales import messages
    from desktop import local_server

    errors = []
    with local_server(create_app(tmp_path)) as url, playwright.sync_playwright() as pw:
        browser = pw.chromium.launch(executable_path=os.getenv("BROWSER_BIN"))
        page = browser.new_page(viewport={"width": 1280, "height": 780}, locale="en-US")
        page.set_default_timeout(7000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.goto(url)

        def click(action):
            page.locator(f'[data-action="{action}"]:visible').first.click()

        def submit():
            page.click("dialog button[type=submit]")
            page.wait_for_selector("dialog", state="hidden")

        click("new")
        page.fill("dialog [name=name]", "Київ 北京")
        page.check("input[name=secure]")
        for key in ["password", "confirmPassword"]:
            page.fill(f"dialog [name={key}]", "local-test-password")
        submit()
        click("add")
        page.fill("dialog [name=label]", "München")
        submit()
        start = page.evaluate("performance.timeOrigin")
        for code in ["fr", "zh", "de", "ru", "uk", "en"]:
            t = messages(code)
            page.select_option("#lang", code)
            page.wait_for_selector(f"html[lang={code}] #work:not([inert]):visible")
            assert page.evaluate("performance.timeOrigin") == start
            assert (
                page.inner_text("#lang option:checked")
                == {
                    "uk": "Українська",
                    "en": "English",
                    "de": "Deutsch",
                    "zh": "简体中文",
                    "ru": "Русский",
                    "fr": "Français",
                }[code]
            )
            assert page.get_attribute("#lang", "aria-label") == t["language"]
            assert "München" in page.inner_text("#items")
            assert t["lab"] in page.inner_text("#modes")
            click("lab")
            for key in (
                "forensics",
                "findings",
                "resolution",
                "finance",
                "companies",
                "conflicts",
                "audit",
                "plugins",
            ):
                page.locator("#lab nav button", has_text=t[key]).first.click()
                page.wait_for_selector("#lab:not([inert]) #labBody h2")
                assert page.inner_text("#labBody h2") == t[key]
                if key == "audit":
                    assert t["action.add"] in page.inner_text("#labBody")
                if key == "finance":
                    assert t["chooseFile"] in page.inner_text("#labBody")
            click("close")
            click("export")
            assert f"lang={code}" in page.get_attribute(
                "#formats a[href*='/export/html']", "href"
            )
            click("close")
        click("undo")
        page.locator("#items .entry").wait_for(state="hidden")
        click("redo")
        page.locator("#items .entry").wait_for()
        click("lock")
        page.wait_for_selector("#dashboard:visible")
        page.reload()
        page.wait_for_selector("html[lang=en] #cards")
        assert "Київ" not in page.inner_text("#cards")
        assert not errors
        browser.close()
