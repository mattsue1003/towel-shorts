#!/usr/bin/env python3
"""毛巾操影片資料庫：把 videos.json（人工整理的清單）補上 YouTube 官方標題／頻道後寫成 data.js。

用法：python3 -I build.py
videos.json 每筆欄位：
  id       YouTube 影片 ID
  short    true＝短影音（直式）、false＝長影片（橫式）
  lang     zh / en / ja / ko / es …
  seconds  片長（秒）；views 觀看數；likes 按讚數（整理當下的紀錄，可為 null）
  parts[]  部位；kind 類型；aud[] 對象；tags[] 標籤；note 一句話說明
標題與頻道來自 YouTube oEmbed（公開介面），快取在 raw/oembed.json；
抓不到的影片（已下架／設為私人／不開放嵌入）會自動略過並列出。
"""
import json, os, subprocess, sys, time, urllib.parse

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.join(HERE, "raw", "oembed.json")
PARTS = {"全身", "肩頸", "肩膀", "頸部", "背部", "腰部", "核心", "手部", "膝蓋", "下肢", "足部"}
KINDS = {"伸展", "肌力", "關節活動", "有氧律動", "協調"}
AUDS = {"銀髮", "團體帶領", "上班族", "一般"}


def fetch(vid):
    q = urllib.parse.urlencode({"url": f"https://www.youtube.com/watch?v={vid}", "format": "json"})
    # 用系統 curl（python.org 版 Python 沒有內建根憑證）
    r = subprocess.run(["curl", "-s", "-m", "15", "-A", "towel-shorts-catalog", "https://www.youtube.com/oembed?" + q],
                       capture_output=True, text=True)
    try:
        d = json.loads(r.stdout)
        return {"title": d["title"], "channel": d["author_name"], "channelUrl": d["author_url"]}
    except Exception:  # Not Found = 已移除；Unauthorized = 不可嵌入或私人
        return {"error": (r.stdout or r.stderr or "no response").strip()[:80]}


def main():
    vids = json.load(open(os.path.join(HERE, "videos.json"), encoding="utf8"))
    ids = [v["id"] for v in vids]
    dup = {i for i in ids if ids.count(i) > 1}
    if dup:
        sys.exit(f"重複的影片 ID：{dup}")
    for v in vids:
        bad = (set(v["parts"]) - PARTS) | ({v["kind"]} - KINDS) | (set(v["aud"]) - AUDS)
        if bad or not v["parts"] or not v["aud"]:
            sys.exit(f"{v['id']} 分類用了清單外的值：{bad}")
    cache = json.load(open(CACHE, encoding="utf8")) if os.path.exists(CACHE) else {}
    out, skipped = [], []
    for v in vids:
        vid = v["id"]
        if vid not in cache or "error" in cache[vid]:
            cache[vid] = fetch(vid)
            time.sleep(0.25)
        m = cache[vid]
        if "error" in m:
            skipped.append((vid, m["error"]))
            continue
        if v.get("short") and "vthumb" not in m:  # 少數短影音沒有直式縮圖（oar2），先查好，網頁就不會出現 404
            code = subprocess.run(["curl", "-s", "-m", "15", "-o", "/dev/null", "-w", "%{http_code}", "-I",
                                   f"https://i.ytimg.com/vi/{vid}/oar2.jpg"], capture_output=True, text=True).stdout.strip()
            if code in ("200", "404"):
                m["vthumb"] = code == "200"
        out.append({"id": vid, "vthumb": bool(m.get("vthumb")), "title": m["title"], "channel": m["channel"], "channelUrl": m["channelUrl"],
                    "short": bool(v.get("short")), "lang": v.get("lang", "zh"), "seconds": v.get("seconds"),
                    "views": v.get("views"), "likes": v.get("likes"),
                    "parts": v["parts"], "kind": v["kind"], "aud": v["aud"], "tags": v.get("tags", []), "note": v["note"]})
    os.makedirs(os.path.dirname(CACHE), exist_ok=True)
    json.dump(cache, open(CACHE, "w", encoding="utf8"), ensure_ascii=False, indent=1)
    with open(os.path.join(HERE, "data.js"), "w", encoding="utf8") as f:
        f.write("// 由 build.py 產生，請勿手改\nwindow.TOWEL_UPDATED = %s;\nwindow.TOWEL_VIDEOS = %s;\n"
                % (json.dumps(time.strftime("%Y-%m-%d")), json.dumps(out, ensure_ascii=False, indent=1)))
    print(f"寫入 {len(out)} 支影片（長 {sum(not v['short'] for v in out)}／短 {sum(v['short'] for v in out)}）；略過 {len(skipped)} 支")
    for s in skipped:
        print("  略過", *s)


if __name__ == "__main__":
    main()
