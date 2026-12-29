"""Compare AvtoLearn with the EAvtoTalim ticket catalog, without editing the app."""
import argparse
import hashlib
import json
from collections import Counter
from pathlib import Path

import audit_media
import fetch_catalog

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".catalog-audit"
PUBLIC = ROOT / "public"


def read(path):
    return json.loads(path.read_bytes())


def clean(value):
    return " ".join((value or "").split())


def compare_answers(local, remote, variant=False):
    expected = []
    for answer in remote:
        if [p["type"] for p in answer["body"]] != [1]:
            return False
        expected.append((answer["id"], clean(answer["body"][0]["value"]), bool(answer["check"])))
    actual = [(a["id"], clean(a["text"]), a["correct"]) for a in local]
    if actual == expected:
        return True
    # The Cyrillic source for ticket 30 gives the same choices separate IDs and order.
    aliases = [(old, clean(a["text"]), a["correct"]) for a in local for old in a.get("legacyIds", [])]
    return variant and len(actual) == len(expected) and sorted(aliases) == sorted(expected)


def media_matches(path, fingerprint):
    if not path or not fingerprint or "error" in fingerprint:
        return False
    file = PUBLIC / path
    if not file.is_file() or file.stat().st_size != fingerprint["size"]:
        return False
    with file.open("rb") as stream:
        stream.seek(-fingerprint["bytes"], 2)
        return hashlib.sha256(stream.read()).hexdigest() == fingerprint["sha256"]


def compare(folder):
    catalog = PUBLIC / "catalog"
    index = read(catalog / "index.json")
    tickets = {row["id"]: row["ids"] for row in index["tickets"]}
    banks = {l: read(catalog / f"{l}.json")["items"] for l in fetch_catalog.LANGUAGES}
    topics = read(ROOT / "src/topics.json")
    memberships = Counter(q for group in topics.values() for ids in group.values() for q in ids)
    sources = read(folder / "tickets.json")
    media = read(folder / "media.json")
    issues = []
    checked = set()
    counts = Counter()
    for ticket in sorted(set(tickets) | set(sources)):
        if ticket not in sources or ticket not in tickets:
            issues.append({"ticket": ticket, "missing": "local" if ticket in sources else "source"})
            continue
        versions = read(folder / f"{ticket}.json")
        ids = [q["id"] for q in versions["uz"]]
        if ids != tickets[ticket]:
            issues.append({"ticket": ticket, "localIds": tickets[ticket], "sourceIds": ids})
        for lang, bank in banks.items():
            questions = versions.get(lang, [])
            if len(questions) != len(ids):
                issues.append({"ticket": ticket, "language": lang, "sourceCount": len(questions)})
                continue
            for qid, source in zip(ids, questions):
                counts["translations"] += 1
                ref = {"ticket": ticket, "language": lang, "id": qid, "sourceId": source["id"]}
                item = bank.get(str(qid))
                if not item:
                    issues.append({**ref, "missing": "question"})
                    continue
                differences = []
                if memberships[qid] != 1:
                    differences.append("topic")
                parts = source["body"]
                if [p["type"] for p in parts] not in ([1], [1, 2]):
                    differences.append("unsupported body")
                elif clean(parts[0]["value"]) != clean(item["title"]):
                    differences.append("title")
                explanation = clean(source["answer_description"])
                if lang == "uz-cyrl" and qid == 10981:
                    explanation = explanation.replace("<{1}>", "«Ногирон»")
                if explanation != clean(item["explanation"]):
                    differences.append("explanation")
                variant = (ticket, lang, qid, source["id"]) == (30, "uz-cyrl", 8032, 8063)
                if not compare_answers(item["answers"], source["answers"], variant):
                    differences.append("answers")
                image = next((p["value"] for p in parts if p["type"] == 2), "")
                for key, url in (("image", image), ("video", source["answer_video"])):
                    if not url:
                        if item[key]:
                            differences.append(key)
                        continue
                    checked.add(url)
                    fingerprint = media.get(url)
                    if media_matches(item[key], fingerprint):
                        continue
                    # This record uses the Uzbek Latin video of the same intersection.
                    if variant and key == "video" and media_matches(banks["uz"][str(qid)][key], fingerprint):
                        counts["sourceVariants"] += 1
                        continue
                    differences.append(key)
                if differences:
                    issues.append({**ref, "fields": differences})
    counts["tickets"] = len(sources)
    counts["mediaUrls"] = len(checked)
    counts["fullFiles"] = sum(1 for url in checked if url in media and "size" in media[url]
                              and media[url]["size"] == media[url]["bytes"])
    return {"counts": dict(counts), "issues": issues}


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--offline", action="store_true", help="Compare the last saved snapshot")
    mode.add_argument("--resume", action="store_true", help="Continue an interrupted download")
    parser.add_argument("--full", action="store_true", help="Hash whole media files instead of size and last 4 KiB")
    args = parser.parse_args()
    if not args.offline:
        if not args.resume and CACHE.exists():
            for name in ("media.json", "completed.json", "report.json"):
                (CACHE / name).unlink(missing_ok=True)
        fetch_catalog.fetch(CACHE, args.resume)
        audit_media.scan(CACHE, args.full, args.resume)
    if not (CACHE / "media.json").exists():
        parser.error("No media snapshot. Run npm run audit:catalog first.")
    report = compare(CACHE)
    counts = report["counts"]
    if args.full and counts["fullFiles"] != counts["mediaUrls"]:
        report["issues"].append({"missing": "full media fingerprints"})
    path = CACHE / "report.json"
    path.write_text(json.dumps(report, indent=2, ensure_ascii=False), encoding="utf-8")
    print(counts)
    print(f"{len(report['issues'])} differences. See {path}")
    return int(bool(report["issues"]))


if __name__ == "__main__":
    raise SystemExit(main())
