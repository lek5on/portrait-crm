"""Read-only browser checks on the running CRM. Pass --capture to refresh previews on demo data."""

import os, sys
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(channel="chrome", headless=True)
    t = browser.new_page(device_scale_factor=0.8)
    failures = []
    t.on("pageerror", lambda e: failures.append(str(e)))
    response = t.goto(os.getenv("CRM_URL", "http://127.0.0.1:8137"))
    assert response and response.ok
    t.wait_for_selector(".card")
    for name, width in [
        ("light", 1360),
        ("dark", 1360),
        ("tablet", 900),
        ("mobile", 390),
        ("narrow", 320),
    ]:
        if name == "dark":
            t.get_by_label("Тёмная тема").click()
        t.set_viewport_size({"width": width, "height": 820})
        board = t.locator(".board")
        assert t.locator("body").evaluate("(e)=>e.scrollWidth") <= width
        assert board.bounding_box()["height"] > 450
        if "--capture" in sys.argv and name in ("light", "dark", "mobile"):
            t.screenshot(path="previews/" + name + ".png")
    t.set_viewport_size({"width": 1360, "height": 820})
    t.get_by_text("Фильтры", exact=True).click()
    t.get_by_label("Каналы", exact=True).select_option(label="Telegram")
    t.locator("dialog .primary").click()
    count = t.locator(".card").count()
    assert count > 0
    t.get_by_text("Таблица", exact=True).click()
    expect(t.locator("tbody tr")).to_have_count(count)
    assert not failures, failures
    print("OK: both themes, five layouts, table matches board", count)
    browser.close()
