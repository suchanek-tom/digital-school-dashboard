#!/usr/bin/env python3
"""Stáhne veřejný jídelníček ze Strava.cz (XML i JSON). Použití: fetch_menu.py 0004"""
import json
import sys
import requests

BASE = "https://app.strava.cz/api"
HDR = {"Content-Type": "text/plain;charset=UTF-8"}


def post(path, payload):
    r = requests.post(f"{BASE}/{path}", headers=HDR, data=json.dumps(payload), timeout=30)
    return r


def main(cislo):
    info = post("s4Polozky", {"cislo": cislo, "lang": "CZ", "polozky": "V_NAZEV,VERZE,URLWSDL_S"}).json()
    print("jídelna:", info.get("v_nazev"), "| verze:", info.get("verze"))
    s5url = (info.get("urlwsdl_s") or [""])[0]  # hash; prázdný u Stravné 4

    xml = requests.get(f"{BASE}/jidelnickyXML", params={"jidelna": cislo}, timeout=30)
    print("XML:", xml.status_code, xml.headers.get("content-type"))
    if xml.ok:
        open(f"strava-xml-{cislo}.xml", "wb").write(xml.content)

    js = post("jidelnicky", {"cislo": cislo, "s5url": s5url, "lang": "CZ", "ignoreCert": False})
    print("JSON:", js.status_code)
    if js.ok:
        open(f"strava-jidelnicky-{cislo}.json", "w", encoding="utf-8").write(
            json.dumps(js.json(), ensure_ascii=False, indent=2))
    else:
        print(js.text[:300])


if __name__ == "__main__":
    main(sys.argv[1] if len(sys.argv) > 1 else "0004")
