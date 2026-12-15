"""Optional end-to-end test. Requires Playwright and Google Chrome."""

import threading, time, socket
import uvicorn
from playwright.sync_api import sync_playwright, expect
from check import m, os, uuid, patch, sql, json, cases


def scenario(port):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.set_default_timeout(20000)
        page.goto(f"http://127.0.0.1:{port}")

        def click(label):
            page.get_by_role("button", name=label, exact=True).click()

        click("Разбор ИИ")
        page.locator("textarea").fill(cases[0][1])
        click("Разобрать")
        click("Создать черновик")
        for i, s in enumerate(
            [
                "Новая заявка",
                "Ждём фото",
                "Макет на согласовании",
                "Оплачен",
                "В производстве",
                "Отправлен",
            ]
        ):
            page.locator(".card").click()
            page.get_by_label("Статус заказа", exact=True).select_option(s)
            if not i:
                click("Сохранить")
                expect(page.get_by_role("alert")).to_contain_text("цену")
                page.get_by_label("Цена, ₽").fill("12345")
            with page.expect_response("**/api/data"):
                click("Сохранить")
            expect(page.locator("article").nth(i + 1).locator(".card")).to_have_count(1)
        click("Аналитика")
        expect(page.locator(".charts")).to_contain_text("12 345")
        print("OK: browser, transcript through shipping and revenue")
        browser.close()


if __name__ == "__main__":
    schema = "ui_" + uuid.uuid4().hex
    with m.db() as c:
        c.execute(sql.SQL("create schema {}").format(sql.Identifier(schema)))
    fixture = dict(
        intent="Новая заявка",
        notes="Мама",
        name="Марина",
        contact="+7 900 000-00-01",
        deadline="15 марта",
        budget=None,
        existing=None,
        items=[dict(size="30 × 40", people=1, price=None)],
        missing=["Цена"],
        questions=["Пришлёте фото?"],
    )
    try:
        with patch.dict(
            os.environ,
            PGOPTIONS="-c search_path=" + schema,
            SEED="0",
            OPENAI_API_KEY="fixture",
        ), patch.object(m, "provider", return_value=json.dumps(fixture)):
            with socket.socket() as sock:
                sock.bind(("127.0.0.1", 0))
                port = sock.getsockname()[1]
            server = uvicorn.Server(
                uvicorn.Config(m.app, port=port, log_level="warning")
            )
            worker = threading.Thread(target=server.run, daemon=True)
            worker.start()
            try:
                while not server.started and worker.is_alive():
                    time.sleep(0.1)
                scenario(port)
            finally:
                server.should_exit = True
                worker.join(10)
    finally:
        with m.db() as c:
            c.execute(sql.SQL("drop schema {} cascade").format(sql.Identifier(schema)))
