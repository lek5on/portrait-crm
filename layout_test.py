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
        stacks = board.locator(".stack")
        first, second = stacks.nth(0), stacks.nth(1)
        header_y = board.locator("h3").first.bounding_box()["y"]
        first.hover()
        t.mouse.wheel(0, 320)
        t.wait_for_function(
            "document.querySelector('.stack').scrollTop > 0", timeout=5000
        )
        assert second.evaluate("e => e.scrollTop") == 0
        assert board.evaluate("e => e.scrollTop") == 0
        assert board.locator("h3").first.bounding_box()["y"] == header_y
        if width == 1360:
            previous = first.evaluate("e => e.scrollTop")
            second.hover()
            t.mouse.wheel(0, 240)
            t.wait_for_function(
                "document.querySelectorAll('.stack')[1].scrollTop > 0", timeout=5000
            )
            assert first.evaluate("e => e.scrollTop") == previous
        stacks.evaluate_all("els => els.forEach(el => el.scrollTop = 0)")
        if "--capture" in sys.argv and name in ("light", "dark", "mobile"):
            t.screenshot(path="previews/" + name + ".png")
    t.set_viewport_size({"width": 1360, "height": 820})
    expect(first.locator(".card")).to_have_count(12)
    loaded_cards = min(24, int(board.locator("article").first.locator("h3 small").inner_text()))
    first.evaluate("el=>el.scrollTop=el.scrollHeight")
    expect(first.locator(".card")).to_have_count(loaded_cards, timeout=10000)
    expect(second.locator(".card")).to_have_count(12)
    y = first.evaluate("e=>e.scrollTop")
    t.locator(".miniSort").nth(1).click()
    with t.expect_response("**/api/data"):
        t.get_by_role("button", name="Сначала старые", exact=True).click()
    expect(first.locator(".card")).to_have_count(loaded_cards)
    assert first.evaluate("e=>e.scrollTop") == y
    t.get_by_text("Фильтры", exact=True).click()
    t.get_by_label("Статусы", exact=True).select_option(label="Черновик")
    t.locator(".filterOptions .primary").click()
    expect(stacks).to_have_count(1)
    expect(first.locator(".card")).to_have_count(12)
    first.locator(".more").click()
    expect(first.locator(".card")).to_have_count(loaded_cards)
    assert first.evaluate("""el => el.scrollHeight > el.clientHeight &&
        [...el.querySelectorAll('.card')].every(card =>
          card.querySelector('.foot').getBoundingClientRect().bottom <=
          card.getBoundingClientRect().bottom)""")
    first.evaluate("el => el.scrollTop = el.scrollHeight")
    expect(first.locator(".card").last).to_be_in_viewport()
    t.get_by_role("button", name="Сбросить фильтры", exact=True).click()
    expect(t.locator("h1 small")).to_have_text("200")
    t.get_by_text("Фильтры", exact=True).click()
    t.get_by_label("Каналы", exact=True).select_option(label="Telegram")
    t.locator(".filterOptions .primary").click()
    expect(t.locator("h1 small")).not_to_have_text("200")
    count = int(t.locator("h1 small").inner_text())
    assert count > 0
    t.get_by_text("Таблица", exact=True).click()
    expect(t.locator("tbody tr")).to_have_count(30)
    for loaded in range(30,count,30):
        t.locator(".orderTable").evaluate("el=>el.scrollTop=el.scrollHeight")
        expect(t.locator("tbody tr")).to_have_count(min(count,loaded+30),timeout=15000)
    t.get_by_role("button",name="Клиенты",exact=True).click()
    expect(t.locator(".directory .entry")).to_have_count(30)
    expect(t.locator(".directory .entry > :nth-child(4)").first).to_contain_text("₽")
    heading = t.locator(".directoryHead")
    expect(heading.locator("span")).to_have_text(["Клиент", "Каналы", "Заказы", "Сумма заказов", "Контакт"])
    for width in (390, 320, 1360):
        t.set_viewport_size({"width": width, "height": 820})
        labels = heading.locator("span:visible")
        indices = [1, 5] if width <= 720 else [1, 2, 3, 4, 5]
        expect(labels).to_have_count(len(indices))
        for i, index in enumerate(indices):
            cell = t.locator(f".directory .entry > :nth-child({index})").first
            assert abs(labels.nth(i).bounding_box()["x"] - cell.bounding_box()["x"]) < 1
    t.locator(".directory").evaluate("el=>el.scrollTop=el.scrollHeight")
    expect(t.locator(".directory .entry")).to_have_count(60,timeout=15000)
    assert abs(heading.bounding_box()["y"] - t.locator(".directory").bounding_box()["y"]) < 1
    t.get_by_label("Поиск",exact=True).fill("соколова")
    expect(t.locator(".directory .entry").first).to_contain_text("Соколова")
    assert not failures, failures
    print(
        "OK: independent column scrolling, both themes, five layouts, table matches board",
        count,
    )
    browser.close()
