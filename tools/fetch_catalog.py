"""Take a local snapshot of the templates available to the signed-in learner."""
import json
import time

API = "https://back.eavtotalim.uz/v2/api/"
LIST = API + "student-exam-center-templates"
LANGUAGES = {"uz": 1, "ru": 2, "uz-cyrl": 3}


def save(path, value):
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(value, ensure_ascii=False), encoding="utf-8")
    tmp.replace(path)


def download(page, listing, folder, resume):
    rows = listing.json()["data"]
    if isinstance(rows, dict):
        rows = next(value for value in rows.values() if isinstance(value, list) and value and "id" in value[0])
    tickets = sorted(int(row["id"]) for row in rows)
    if not tickets or len(tickets) != len(set(tickets)):
        raise ValueError("Expected a nonempty list of unique ticket numbers")
    completed = folder / "completed.json"
    done = json.loads(completed.read_bytes()) if resume and completed.exists() else []
    save(folder / "tickets.json", tickets)
    save(completed, done)
    auth = listing.request.header_value("authorization")
    if not auth:
        raise ValueError("Session expired. Sign in again.")
    for ticket in tickets:
        path = folder / f"{ticket}.json"
        if ticket in done and path.exists():
            continue
        translations = {}
        for lang, number in LANGUAGES.items():
            url = API + f"student-exam-center-test-template-start/{ticket}/{number}"
            for retry in range(4):
                response = page.request.get(url, headers={"authorization": auth}, max_redirects=0)
                if response.status != 429 and response.status < 500:
                    break
                time.sleep(max(2 ** retry, int(response.headers.get("retry-after", "0"))))
            if not response.ok:
                raise RuntimeError(f"Ticket {ticket}, {lang}: HTTP {response.status}. Retry with --resume.")
            data = response.json()["data"]
            questions = data if isinstance(data, list) else data["questions"]
            if not questions or not all("answers" in q and "body" in q and q["lang_id"] == number
                                        for q in questions):
                raise ValueError(f"Invalid response for ticket {ticket}, {lang}")
            translations[lang] = questions
            response.dispose()
        save(path, translations)
        done.append(ticket)
        save(completed, done)
        print(f"Ticket {ticket}: {[len(q) for q in translations.values()]}", flush=True)


def collect(page, folder, resume=False):
    folder.mkdir(parents=True, exist_ok=True)
    with page.expect_response(lambda r: r.url.split("?")[0] == LIST and r.status == 200,
                              timeout=600000) as event:
        page.locator('a[href="/tests/templates"]').first.click(timeout=600000)
    download(page, event.value, folder, resume)


def fetch(folder, resume=False):
    from playwright.sync_api import sync_playwright

    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel="chrome", headless=False)
        page = browser.new_page()
        print("Sign in to EAvtoTalim in Chrome. Leave the dashboard open.", flush=True)
        page.goto("https://eavtotalim.uz/login", wait_until="domcontentloaded")
        collect(page, folder, resume)
        browser.close()
