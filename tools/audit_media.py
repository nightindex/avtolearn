"""Compare remote media fingerprints without putting credentials in media requests."""
import hashlib
import json
import threading
import time
from concurrent.futures import ThreadPoolExecutor

origin = "https://back.eavtotalim.uz"
worker = threading.local()


def urls(folder):
    for ticket in json.loads((folder / "tickets.json").read_bytes()):
        data = json.loads((folder / f"{ticket}.json").read_bytes())
        for questions in data.values():
            for question in questions:
                for part in question["body"]:
                    if part["type"] == 2:
                        yield part["value"]
                if question["answer_video"]:
                    yield question["answer_video"]


def fingerprint(source, full):
    import requests

    url = origin + source if source.startswith("/") else source
    if not url.startswith((origin + "/test_files/", origin + "/storage/files/test_files/")):
        return {"error": "Unexpected media location"}
    if not hasattr(worker, "session"):
        worker.session = requests.Session()
    headers = {} if full else {"Range": "bytes=-4096"}
    for attempt in range(3):
        try:
            with worker.session.get(url, headers=headers, allow_redirects=False, timeout=35) as r:
                if r.status_code == 429:
                    time.sleep(int(r.headers.get("Retry-After", "10")))
                    continue
                if r.status_code == 200:
                    size = len(r.content)
                elif r.status_code == 206 and not full:
                    size = int(r.headers["Content-Range"].split("/")[-1])
                    if len(r.content) != min(4096, size):
                        raise ValueError("Incomplete sample")
                else:
                    raise ValueError(f"HTTP {r.status_code}")
                return {"size": size, "bytes": len(r.content),
                        "sha256": hashlib.sha256(r.content).hexdigest()}
        except (requests.RequestException, ValueError, KeyError) as error:
            if attempt == 2:
                return {"error": str(error)}
            time.sleep(2 ** attempt)
    return {"error": "Rate limited"}


def scan(folder, full=False, resume=False):
    sources = sorted(set(urls(folder)))
    output = folder / "media.json"
    results = {}
    if resume and output.exists():
        results = json.loads(output.read_bytes())
    pending = [s for s in sources if s not in results or "error" in results[s]
               or (full and results[s]["size"] != results[s]["bytes"])]
    with ThreadPoolExecutor(max_workers=6) as pool:
        checks = pool.map(lambda source: fingerprint(source, full), pending)
        for n, (source, result) in enumerate(zip(pending, checks), 1):
            results[source] = result
            if n % 200 == 0 or n == len(pending):
                print(f"{n}/{len(pending)} media URLs checked", flush=True)
                tmp = output.with_suffix(".tmp")
                tmp.write_text(json.dumps(results), encoding="utf-8")
                tmp.replace(output)
