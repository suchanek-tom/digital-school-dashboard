#!/usr/bin/env python3
"""Vypíše veřejný rozvrh Bakalářů (bez přihlášení).
Použití: bakalari_public_timetable.py https://truhla.bakalari.cz Next Class 31
"""
import json
import sys
import requests


def extract_timetable_data(html: str) -> dict:
    """Vyřízne JS objekt `const timetableData = {...};` a naparsuje ho jako JSON."""
    marker = "const timetableData = "
    start = html.index(marker) + len(marker)
    depth, in_str, esc = 0, False, False
    for i in range(start, len(html)):
        c = html[i]
        if in_str:
            if esc:
                esc = False
            elif c == "\\":
                esc = True
            elif c == '"':
                in_str = False
        elif c == '"':
            in_str = True
        elif c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return json.loads(html[start:i + 1])
    raise ValueError("timetableData nenalezeno")


def main(base, kind="Next", target="Class", ident="31"):
    url = f"{base.rstrip('/')}/Timetable/Public/{kind}/{target}/{ident}"
    r = requests.get(url, headers={"Accept-Language": "cs"}, timeout=30)
    r.raise_for_status()
    data = extract_timetable_data(r.text)
    for day in data["Days"]:
        print(day.get("DayAbbrev"), day.get("Date"), "(volno)" if day.get("DayOff") else "")
        for hour in day["Hours"]:
            for a in hour.get("Atoms") or []:
                flag = " *změna*" if a.get("HasChanged") else ""
                print(f"  {a['Begin'][:5]}-{a['End'][:5]} {a['SubjectAbbrev']:<5} {a['Room']:<5}{flag}")


if __name__ == "__main__":
    main(*sys.argv[1:])
