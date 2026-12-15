"""Optional end-to-end test. Requires Playwright and Google Chrome."""

import threading, time, socket, sys
import uvicorn
from playwright.sync_api import sync_playwright, expect
from check import m, os, uuid, patch, sql, json, cases


def scenario(port):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.set_default_timeout(25000)
        page.on("pageerror", lambda e: print(e))
        page.on(
            "response", lambda r: print(r.url, r.status) if r.status >= 400 else None
        )
        assert page.goto(f"http://127.0.0.1:{port}/").ok

        def click(label):
            print(label, flush=True)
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

        def submit(label):
            with page.expect_response("**/api/data"):
                click(label)

        def close():
            click("Закрыть")

        def select(label, value):
            page.get_by_label(label, exact=True).select_option(label=value)

        click("Клиенты")
        click("Фильтры")
        select("Группа клиентов", "С перепиской")
        select("Каналы", "Telegram")
        click("Показать · 1")
        page.get_by_label("Поиск").fill("Марина")
        expect(page.locator(".directory .entry").first).to_contain_text("Марина")
        page.locator(".entry").first.click()
        click("Данные")
        page.get_by_label("Имя", exact=True).fill("Марина Орлова")
        submit("Сохранить")
        expect(page.locator(".directory .entry").first).to_contain_text("Марина")
        page.locator(".entry").first.click()
        click("Переписка")
        expect(page.locator("dialog")).to_contain_text("юбилею")
        click("Заказ №1001")
        expect(page.locator("dialog")).to_contain_text("Отправлен")
        close()
        click("Заказы")
        click("Тёмная тема")
        page.reload()
        expect(page.locator("main")).to_have_class("dark")
        click("Светлая тема")
        click("Фильтры")
        select("Каналы", "Telegram")
        select("Статусы", "Отправлен")
        select("Сумма", "От 10 000 ₽")
        click("Показать · 1")
        click("Таблица")
        expect(page.locator("tbody tr")).to_have_count(1)
        page.locator("tbody tr").first.click()
        close()
        page.get_by_label("Сбросить фильтры", exact=True).click()
        click("Воронка")
        click("Настроить статусы")
        click("Добавить статус")
        page.get_by_label("Название статуса").fill("Контроль")
        click("#328768")
        expect(page.locator("dialog select")).to_have_count(0)
        submit("Сохранить статус")
        page.set_viewport_size(dict(width=1280, height=1000))
        grip = page.get_by_role("button", name="Переместить Контроль", exact=True)
        expect(grip).to_be_disabled()
        click("Разрешить перетаскивание")
        expect(page.get_by_label("Переместить Черновик")).to_be_disabled()

        def move_to(n):
            target = page.locator(".sortRow").nth(n).bounding_box()
            grip.hover()
            page.mouse.down()
            page.mouse.move(
                target["x"] + 24, target["y"] + target["height"] / 2, steps=10
            )
            with page.expect_response("**/api/data"):
                page.mouse.up()
            expect(page.locator(".stageName").nth(n)).to_have_text("Контроль")

        move_to(2)
        move_to(4)
        for n in [3, 2]:
            with page.expect_response("**/api/data"):
                grip.press("ArrowUp")
            expect(page.locator(".stageName").nth(n)).to_have_text("Контроль")
        click("Заблокировать порядок")
        expect(grip).to_be_disabled()
        click("Разрешить перетаскивание")
        close()
        click("Настроить статусы")
        expect(grip).to_be_disabled()
        close()
        page.reload()
        expect(page.locator(".columnTitle").nth(2)).to_have_text("Контроль")
        expect(page.locator("article .dot").nth(2)).to_have_css(
            "background-color", "rgb(50, 135, 104)"
        )
        click("Контроль")
        page.get_by_label("Название статуса").fill("Проверено")
        submit("Сохранить статус")
        close()
        page.locator(".card").click()
        select("Статус заказа", "Проверено")
        submit("Сохранить")
        click("Настроить статусы")
        click("Удалить статус Проверено")
        expect(
            page.get_by_role("button", name="Удалить статус", exact=True)
        ).to_be_disabled()
        click("Отмена")
        click("Удалить статус Проверено")
        page.locator("dialog select").select_option("1")
        submit("Удалить статус")
        close()
        expect(page.locator("article").nth(1).locator(".card")).to_have_count(1)
        page.locator(".board").evaluate("e=>e.scrollLeft=0")
        with page.expect_response("**/api/data"):
            page.locator(".card").drag_to(page.locator("article").nth(2).locator("h3"))
        expect(page.locator("article").nth(2).locator(".card")).to_have_count(1)
        page.locator(".card").hover()
        page.mouse.down()
        page.mouse.move(450, 340, steps=6)
        expect(page.locator("footer")).to_be_visible()
        page.locator("footer").hover()
        with page.expect_response("**/api/data"):
            page.mouse.up()
        expect(page.locator(".card")).to_have_count(0)
        click("Корзина")
        submit("Восстановить")
        close()
        expect(page.locator(".card")).to_have_count(1)
        click("Новый заказ")
        page.get_by_label("Имя", exact=True).fill("Анна")
        click("Найти клиента")
        page.get_by_label("Поиск клиента по имени").fill("мАРИНа")
        expect(page.get_by_role("option").filter(has_text="Марина Орлова").first).to_be_visible()
        page.get_by_label("Поиск клиента по имени").press("Enter")
        expect(page.locator(".chosen")).to_contain_text("Марина Орлова")
        click("Новый клиент")
        expect(page.get_by_label("Имя",exact=True)).to_have_value("Анна")
        click("Добавить")
        click("Удалить изделие")
        submit("Сохранить")
        expect(page.locator("dialog")).not_to_be_visible()
        page.get_by_label("Поиск").fill("Анна")
        expect(page.get_by_label("Поиск")).to_have_value("Анна")
        expect(page.locator(".card")).to_have_count(1)
        page.locator(".card").click()
        click("Удалить заказ")
        submit("В корзину")
        page.get_by_label("Сбросить фильтры", exact=True).click()
        click("Клиенты")
        click("Сортировка")
        click("Имя от Я до А")
        click("Сортировка")
        click("Имя от А до Я")
        expect(page.locator("dialog")).not_to_be_visible()
        page.get_by_label("Поиск").fill("Анна")
        expect(page.get_by_label("Поиск")).to_have_value("Анна")
        expect(page.locator("section .entry").first).to_contain_text("Анна")
        page.locator("section .entry").first.click()
        click("Удалить клиента")
        submit("Подтвердить удаление")
        expect(page.locator("section .entry")).to_have_count(0)
        expect(page.locator("dialog")).not_to_be_visible()
        click("Удалённые клиенты")
        submit("Восстановить")
        close()
        expect(page.locator("section .entry")).to_have_count(1)
        click("Заказы")
        for who in ["Семён", "Фёдор", "Виктор"]:
            click("Новый заказ")
            page.get_by_label("Имя", exact=True).fill(who)
            submit("Сохранить")
        cards = page.locator("article").first.locator(".card")
        expect(cards).to_have_count(3)
        with page.expect_response("**/api/move"):
            cards.last.drag_to(cards.first, target_position={"x": 30, "y": 10})
        expect(cards.first).to_contain_text("Семён")
        click("Сортировка · Черновик")
        click("Сначала новые")
        expect(cards.first).to_contain_text("Виктор")
        click("Сортировка · Черновик")
        click("Ручной порядок")
        expect(cards.first).to_contain_text("Семён")
        page.reload()
        expect(cards.first).to_contain_text("Семён")
        click("Таблица")
        click("Сортировка")
        click("Сначала старые")
        expect(page.locator("tbody tr").first).to_contain_text("1001")
        click("Воронка")
        print(
            "OK: manual drag order, sort reset, table and client sorting, client recovery"
        )
        for w in [320, 390, 768, 1024, 1440]:
            page.set_viewport_size(dict(width=w, height=810))
            assert page.locator("body").evaluate("e=>e.scrollWidth") <= w, w
        settings = page.get_by_label("Настроить статусы", exact=True)
        settings.hover()
        expect(settings).to_have_css("background-color", "rgb(245, 245, 245)")
        assert settings.evaluate("""el => {
            const css = getComputedStyle(el)
            return css.borderTopRightRadius === '0px' &&
                css.borderBottomRightRadius === '0px' &&
                el.offsetHeight === el.parentElement.clientHeight
        }""")
        click("Настроить статусы")
        dialog = page.locator("dialog")
        expect(dialog).to_be_visible()
        dialog.evaluate("""el => {
            window.titles = []
            new MutationObserver(() => {
                if (el.open) window.titles.push(el.querySelector('h2').textContent)
            }).observe(el, {subtree:true, childList:true, characterData:true, attributes:true})
        }""")
        close()
        expect(dialog).to_be_hidden()
        assert "Новый заказ" not in page.evaluate("window.titles")
        print(
            "OK: themes, clients, filters, status editing, drag, trash, restore, mobile"
        )
        browser.close()


def channel_scenario(port, provider):
    """Changing the channel must not add customer fields to the analysis request."""
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page()
        page.set_default_timeout(12000)
        page.goto(f"http://127.0.0.1:{port}/")
        page.get_by_role("button", name="Разбор ИИ", exact=True).click()
        dialog = page.locator("dialog")
        for index in (1, 2, 3, 0):
            channel, body, _ = cases[index]
            if index == 2:
                provider.return_value = json.dumps(dict(
                    intent="Новая заявка", notes=body, name="Алексей",
                    contact=None, budget=None, deadline="до 9 мая", existing=None,
                    items=[dict(size="20 × 30", people=1, price=None)] * 2,
                    missing=[], questions=["Успеете до 9 мая?"],
                ))
            dialog.get_by_label("Канал", exact=True).select_option(channel)
            dialog.locator("textarea").fill(body)
            with page.expect_response("**/api/analyze") as response:
                dialog.get_by_role("button", name="Разобрать", exact=True).click()
            assert response.value.request.post_data_json == dict(channel=channel, body=body)
            assert response.value.status == 200
            expect(dialog.get_by_role("button", name="Создать черновик")).to_be_visible()
            if index == 1:
                expect(dialog.get_by_label("Людей", exact=True)).to_have_value("4")
                expect(dialog.get_by_label("Цена, ₽", exact=True)).to_have_value("")
                expect(dialog.get_by_label("Бюджет", exact=True)).to_have_value("до 25к")
            if index == 2:
                review = dialog.locator(".analysisReview")
                expect(review).to_contain_text("контакт для связи")
                expect(review.locator("ul")).to_contain_text("Пришлёте фотографии")
                expect(review.locator("ul")).not_to_contain_text("Успеете до 9 мая?")
                expect(dialog.locator(".item")).to_have_count(2)
                expect(review.locator("details p")).to_have_text(body)
            if index == 0:
                break
            dialog.get_by_role("button", name="Закрыть", exact=True).click()
            expect(dialog).to_be_hidden()
            page.get_by_role("button", name="Разбор ИИ", exact=True).click()
        assert provider.call_count == 4 and not m.data()["orders"]
        print("OK: four channel payloads, WhatsApp family draft, no automatic saves")
        browser.close()


def inquiry_scenario(port, provider):
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 840})
        page.set_default_timeout(10000)
        page.goto(f"http://127.0.0.1:{port}/")
        dialog = page.locator("dialog")

        def click(label):
            page.get_by_role("button", name=label, exact=True).click()

        def question(body, topic):
            provider.return_value = json.dumps(dict(
                intent="Общий вопрос", topic=topic, notes=body, name=None,
                contact=None, budget=None, deadline=None, existing=None,
                items=[], missing=[], questions=[body],
            ))
            click("Разбор ИИ")
            dialog.get_by_label("Канал", exact=True).select_option("VK")
            dialog.locator("textarea").fill(body)
            click("Разобрать")
            expect(dialog.get_by_text("Общий вопрос", exact=True)).to_be_visible()
            expect(dialog.locator(".item")).to_have_count(0)
            expect(dialog.locator("h2")).to_have_text("Разбор обращения")

        question(cases[3][1], "Стоимость")
        expect(dialog.locator("ul")).to_contain_text("размер")
        expect(dialog.get_by_role("button", name="Создать клиента и сохранить переписку")).to_be_disabled()
        dialog.get_by_label("Имя", exact=True).fill("Дарина")
        click("Оформить заявку")
        expect(dialog.get_by_role("button", name="Создать черновик")).to_be_visible()
        click("Только переписка")
        expect(dialog.get_by_label("Имя", exact=True)).to_have_value("Дарина")
        assert not m.data()["clients"]
        click("Создать клиента и сохранить переписку")
        expect(dialog).to_be_hidden()
        state = m.data()
        assert len(state["clients"]) == len(state["messages"]) == 1 and not state["orders"]
        assert state["messages"][0]["body"] == cases[3][1]

        for draft in (False, True):
            question("Отправляете в другой город?", "Доставка")
            expect(dialog.locator("ul")).not_to_contain_text("размер")
            click("Найти клиента")
            dialog.get_by_role("option").first.click()
            if draft:
                click("Оформить заявку")
                click("Создать черновик")
            else:
                click("Сохранить переписку")
            expect(dialog).to_be_hidden()
            state = m.data()
            assert len(state["clients"]) == 1 and len(state["orders"]) == int(draft)
        assert state["orders"][0]["status"] == 0
        assert len(state["messages"]) == 3
        print("OK: new client, existing client, no auto-order, explicit draft, two inquiry topics")
        order = state["orders"][0]
        oid = order["id"]
        body = f"Уточните срок заказа №{oid}"
        provider.return_value = json.dumps(dict(
            intent="По заказу", existing=oid, notes="Вопрос о сроке",
            name=None, contact=None, budget=None, deadline=None,
            items=[], missing=[], questions=[],
        ))
        click("Разбор ИИ")
        dialog.locator("textarea").fill(body)
        click("Разобрать")
        preview = dialog.locator(".matchedOrder")
        expect(preview).to_contain_text("Черновик")
        expect(preview).to_contain_text("В этом статусе с")
        preview.locator("summary").click()
        expect(preview.get_by_text("История статусов")).to_be_visible()
        click("Сохранить переписку")
        expect(dialog).to_be_hidden()
        saved = m.data()["messages"][0]
        assert saved["parent"] == oid and saved["body"] == body and saved["client"] == order["client"]
        base = f"http://127.0.0.1:{port}/api/"
        other = page.request.post(base+"order", data=dict(name="Иван", channel="VK", status=0)).json()
        cid = page.request.get(base+f"order/{other}").json()["client"]
        data = dict(parent=oid, channel="VK", body=body, client=cid)
        assert page.request.post(base+"message", data=data).status == 409
        assert page.request.post(base+"trash", data=dict(id=oid, version=order["version"])).ok
        data["client"] = order["client"]
        assert page.request.post(base+"message", data=data).status == 409
        assert len(m.data()["messages"]) == 4
        print("OK: order preview, status date, linked message, wrong owner and deleted order")
        browser.close()


def empty_bin_scenario(port):
    """Run only on this script's disposable schema."""
    with sync_playwright() as p:
        browser = p.chromium.launch(channel="chrome", headless=True)
        page = browser.new_page(viewport={"width": 390, "height": 800})
        base = f"http://127.0.0.1:{port}/"
        def post(path, payload, expected=200):
            result = page.request.post(base + "api/" + path, data=payload)
            assert result.status == expected, result.text()
            return result.json()

        def click(label):
            page.get_by_role("button", name=label, exact=True).click(timeout=10000)

        oid = post("order", dict(name="Мария", channel="VK", status=0,
                                  body="Хочу портрет", identifier="vk001"))
        active = post("order", dict(name="Алексей", channel="VK", status=0))
        owner = page.request.get(base + "api/order/" + str(oid)).json()["client"]
        post("trash", dict(id=oid, version=1))
        post("client-trash", dict(id=owner))
        page.goto(base)
        click("Корзина")
        click("Очистить корзину")
        click("Отмена")
        expect(page.get_by_text("Восстановить", exact=True)).to_be_visible()
        click("Очистить корзину")
        post("trash", dict(id=oid, version=2, restore=True))
        post("trash", dict(id=oid, version=3))
        click("Очистить навсегда")
        expect(page.get_by_role("alert")).to_contain_text("Содержимое корзины изменилось")
        page.reload()
        click("Корзина")
        click("Очистить корзину")
        click("Очистить навсегда")
        expect(page.locator("dialog")).to_be_hidden()
        click("Корзина")
        expect(page.get_by_text("Корзина пуста")).to_be_visible()
        click("Закрыть")
        post("trash", dict(id=oid, version=5, restore=True), 409)
        click("Клиенты")
        click("Удалённые клиенты")
        click("Очистить корзину")
        click("Очистить навсегда")
        expect(page.locator("dialog")).to_be_hidden()
        click("Удалённые клиенты")
        expect(page.get_by_text("Удалённых клиентов нет")).to_be_visible()
        post("client-trash", dict(id=owner, restore=True), 409)
        state = m.data()
        assert [o["id"] for o in state["orders"]] == [active]
        assert state["messages"][0]["body"] == "Хочу портрет"
        assert state["messages"][0]["parent"] is None
        print("OK: empty bins, cancel, stale confirmation, protected active order and message")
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
            CLOUD_RU_API_KEY="", OPENAI_API_KEY="fixture",
        ), patch.object(m, "provider", return_value=json.dumps(fixture)) as provider:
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
                if "--inquiries" in sys.argv:
                    inquiry_scenario(port, provider)
                elif "--channels" in sys.argv:
                    provider.return_value = json.dumps(dict(
                        fixture, name=None, contact=None, deadline=None,
                        notes="Семейный портрет с собакой", budget="до 25к",
                        items=[dict(size=None, people=4, price=None)],
                    ))
                    channel_scenario(port, provider)
                elif "--empty-bin" in sys.argv:
                    empty_bin_scenario(port)
                else:
                    scenario(port)
            finally:
                server.should_exit = True
                worker.join(10)
    finally:
        with m.db() as c:
            c.execute(sql.SQL("drop schema {} cascade").format(sql.Identifier(schema)))
