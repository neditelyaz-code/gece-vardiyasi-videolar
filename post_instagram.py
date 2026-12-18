"""Post the next unposted video in queue.json as an Instagram Reel, then mark it posted.

Usage: python3 post_instagram.py [--dry-run]
Video link: GitHub Pages of this repo (served as video/mp4).
Token: the cloud environment's network secret for graph.instagram.com (Authorization: Bearer),
or the IG_TOKEN environment variable. Uses the Instagram API with Instagram Login.
NOT YET TESTED with a real account.
"""
import datetime, json, os, sys, time, urllib.parse, urllib.request, urllib.error

BASE = "https://neditelyaz-code.github.io/gece-vardiyasi-videolar/videos/"
API = "https://graph.instagram.com/v21.0"
HERE = os.path.dirname(os.path.abspath(__file__))
TOKEN = os.environ.get("IG_TOKEN")


def call(method, path, **params):
    if TOKEN:
        params["access_token"] = TOKEN
    data = urllib.parse.urlencode(params).encode() if method == "POST" else None
    url = API + path + ("" if method == "POST" else "?" + urllib.parse.urlencode(params))
    headers = {} if TOKEN else {"Authorization": "Bearer injected-by-proxy"}
    req = urllib.request.Request(url, data=data, method=method, headers=headers)
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"Instagram API error {e.code}: {e.read().decode()[:600]}")


def caption(name):
    txt = open(os.path.join(HERE, "videos", name + ".txt"), encoding="utf-8").read()
    part = txt.split("AÇIKLAMA / CAPTION (Instagram Reels + YouTube Shorts):\n", 1)[-1]
    return part.split("\n\nNot:", 1)[0].strip()


def main():
    dry = "--dry-run" in sys.argv
    qpath = os.path.join(HERE, "queue.json")
    queue = json.load(open(qpath, encoding="utf-8"))
    nxt = next((q for q in queue if not q.get("posted_instagram")), None)
    if not nxt:
        print("nothing left to post"); return
    name = nxt["name"]; url = BASE + name + ".mp4"
    print("next:", name, url, "\ncaption:", caption(name))
    if dry:
        return
    c = call("POST", "/me/media", media_type="REELS", video_url=url, caption=caption(name), share_to_feed="true")
    cid = c["id"]
    for _ in range(60):  # wait up to ~10 min for Instagram to process the video
        st = call("GET", f"/{cid}", fields="status_code,status").get("status_code")
        print("status:", st)
        if st == "FINISHED":
            break
        if st in ("ERROR", "EXPIRED"):
            sys.exit(f"container {cid} failed: {st}")
        time.sleep(10)
    else:
        sys.exit("video processing timed out")
    p = call("POST", "/me/media_publish", creation_id=cid)
    nxt["posted_instagram"] = {"media_id": p.get("id"), "at": datetime.datetime.utcnow().isoformat() + "Z"}
    json.dump(queue, open(qpath, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
    print("posted:", name, p)


if __name__ == "__main__":
    main()
