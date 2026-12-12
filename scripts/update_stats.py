#!/usr/bin/env python3
"""
Auto-sync follower/subscriber counts for Erree's GitHub Pages bio site.
Updates data/stats.json safely, preserving existing values if an upstream source fails.
"""

import datetime
import json
import pathlib
import re
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
STATS_PATH = ROOT / "data" / "stats.json"

YT_CHANNEL_ID = "UCQ0jtEVeJTvFT6nNr_0QjcA"
YT_LIVE_API = f"https://api.socialcounts.org/youtube-live-subscriber-count/{YT_CHANNEL_ID}"

HEADERS = {
    "User-Agent": (
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
        "AppleWebKit/537.36 (KHTML, like Gecko) "
        "Chrome/126.0.0.0 Safari/537.36"
    ),
    "Accept-Language": "vi-VN,vi;q=0.9,en-US;q=0.8,en;q=0.7",
}


def format_compact(num: int) -> str:
    if num >= 1_000_000:
        return f"{num / 1_000_000:.1f}".rstrip("0").rstrip(".") + "M"
    if num >= 10_000:
        return f"{num / 1_000:.1f}".rstrip("0").rstrip(".") + "K"
    return f"{num:,}"


def fetch_youtube_stats() -> dict:
    req = urllib.request.Request(YT_LIVE_API, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as resp:
        data = json.loads(resp.read().decode("utf-8"))
    counters = data.get("counters", {})
    est = counters.get("estimation") or counters.get("api") or {}
    return {
        "subscribers": int(est["subscriberCount"]) if est.get("subscriberCount") else None,
        "views": int(est["viewCount"]) if est.get("viewCount") else None,
        "videos": int(est["videoCount"]) if est.get("videoCount") else None,
    }


def fetch_tiktok_stats(handle: str) -> dict:
    url = f"https://www.tiktok.com/@{handle}"
    req = urllib.request.Request(url, headers=HEADERS)
    with urllib.request.urlopen(req, timeout=15) as resp:
        html = resp.read().decode("utf-8", errors="ignore")

    match = re.search(
        r'<script id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>(.*?)</script>',
        html,
    )
    if not match:
        return {}

    payload = json.loads(match.group(1))
    user_info = (
        payload.get("__DEFAULT_SCOPE__", {})
        .get("webapp.user-detail", {})
        .get("userInfo", {})
    )
    stats = user_info.get("stats", {})
    followers = stats.get("followerCount")
    likes = stats.get("heartCount") or stats.get("heart")
    return {
        "followers": int(followers) if followers is not None else None,
        "likes": int(likes) if likes is not None else None,
    }


def main() -> None:
    data = json.loads(STATS_PATH.read_text(encoding="utf-8"))
    changed = False

    # 1. Update YouTube
    try:
        yt = fetch_youtube_stats()
        yt_node = data["channels"]["youtube"]
        if yt.get("subscribers"):
            yt_node["subscribers"] = yt["subscribers"]
            yt_node["subscribersFormatted"] = f"{yt['subscribers']:,}"
            changed = True
        if yt.get("views"):
            yt_node["views"] = yt["views"]
            yt_node["viewsFormatted"] = format_compact(yt["views"]) + "+"
            changed = True
        if yt.get("videos"):
            yt_node["videos"] = yt["videos"]
            changed = True
        print(f"YouTube synced: {yt}")
    except Exception as exc:
        print(f"YouTube sync skipped: {exc}")

    # 2. Update TikTok channels
    for key, handle in (("tiktokMain", "erreevn"), ("tiktokSecond", "nhanerree")):
        try:
            tt = fetch_tiktok_stats(handle)
            node = data["channels"][key]
            if tt.get("followers") is not None:
                node["followers"] = tt["followers"]
                node["followersFormatted"] = format_compact(tt["followers"])
                changed = True
            if tt.get("likes") is not None:
                node["likes"] = tt["likes"]
                node["likesFormatted"] = format_compact(tt["likes"])
                changed = True
            print(f"TikTok @{handle} synced: {tt}")
        except Exception as exc:
            print(f"TikTok @{handle} sync skipped: {exc}")

    if changed:
        vn_tz = datetime.timezone(datetime.timedelta(hours=7))
        data["updatedAt"] = datetime.datetime.now(vn_tz).isoformat(timespec="seconds")
        STATS_PATH.write_text(
            json.dumps(data, ensure_ascii=False, indent=2) + "\n",
            encoding="utf-8",
        )
        print(f"Updated {STATS_PATH}")
    else:
        print("No stats updated.")


if __name__ == "__main__":
    main()
