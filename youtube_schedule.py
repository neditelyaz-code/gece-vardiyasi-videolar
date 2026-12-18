"""Upload the videos in queue.json to YouTube as private Shorts, each scheduled to go public one day apart.

Usage:
  python3 youtube_schedule.py [--dry-run]
Publish times come from queue.json ("publish_at"). Only videos present in videos/ and not yet
uploaded are uploaded; run it again later to upload the rest.
Needs env YT_CLIENT_ID and YT_CLIENT_SECRET (OAuth client type "TVs and Limited Input devices").
Sign-in: prints a code; open google.com/device, sign in with the channel's account, enter the code.
Scope: https://www.googleapis.com/auth/youtube (the device flow does not allow youtube.upload).
Times are Europe/Istanbul (UTC+3, no daylight saving). NOT YET TESTED with a real channel.
"""
import argparse, datetime, json, os, sys, time, urllib.parse, urllib.request, urllib.error

HERE = os.path.dirname(os.path.abspath(__file__))
SCOPE = "https://www.googleapis.com/auth/youtube"
TR = datetime.timezone(datetime.timedelta(hours=3))


def post_form(url, data):
    req = urllib.request.Request(url, data=urllib.parse.urlencode(data).encode(), method="POST")
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        return json.loads(e.read() or b"{}") | {"_status": e.code}


def sign_in():
    cid, sec = os.environ.get("YT_CLIENT_ID"), os.environ.get("YT_CLIENT_SECRET")
    if not cid or not sec:
        sys.exit("YT_CLIENT_ID / YT_CLIENT_SECRET are not set in this session.")
    d = post_form("https://oauth2.googleapis.com/device/code", {"client_id": cid, "scope": SCOPE})
    if "user_code" not in d:
        sys.exit(f"device code request failed: {d}")
    print(f"\n>>> Open {d['verification_url']} and enter the code: {d['user_code']}\n", flush=True)
    wait = d.get("interval", 5)
    deadline = time.time() + d.get("expires_in", 1800)
    while time.time() < deadline:
        time.sleep(wait)
        t = post_form("https://oauth2.googleapis.com/token", {
            "client_id": cid, "client_secret": sec, "device_code": d["device_code"],
            "grant_type": "urn:ietf:params:oauth:grant-type:device_code"})
        if "access_token" in t:
            print("signed in.")
            return t["access_token"]
        err = t.get("error")
        if err == "slow_down":
            wait += 5
        elif err != "authorization_pending":
            sys.exit(f"sign-in failed: {t}")
    sys.exit("sign-in timed out")


EXPECTED_CHANNEL = "Gizemli Hikayeler"


def check_channel(token):
    """Stop unless the signed-in account's channel is EXPECTED_CHANNEL."""
    req = urllib.request.Request("https://www.googleapis.com/youtube/v3/channels?part=snippet&mine=true",
                                 headers={"Authorization": f"Bearer {token}"})
    try:
        with urllib.request.urlopen(req, timeout=60) as r:
            items = json.loads(r.read()).get("items", [])
    except urllib.error.HTTPError as e:
        sys.exit(f"channel check failed ({e.code}): {e.read().decode()[:400]}\n"
                 "The account you signed in with probably has no YouTube channel.")
    if not items:
        sys.exit("The signed-in account has no YouTube channel. Sign in again and pick the channel account.")
    title = items[0]["snippet"]["title"]
    print(f"signed-in channel: {title} ({items[0]['id']})", flush=True)
    if title.strip() != EXPECTED_CHANNEL:
        sys.exit(f"Wrong channel: expected '{EXPECTED_CHANNEL}', got '{title}'. Nothing uploaded.")


def meta(name):
    txt = open(os.path.join(HERE, "videos", name + ".txt"), encoding="utf-8").read()
    title = txt.split("BAŞLIK / TITLE:\n", 1)[1].split("\n", 1)[0].strip()
    cap = txt.split("AÇIKLAMA / CAPTION (Instagram Reels + YouTube Shorts):\n", 1)[-1].split("\n\nNot:", 1)[0].strip()
    title = (title + " #shorts")[:100]
    desc = cap + "\n\nKurgu bir hikâyedir. Görüntü ve seslendirme yapay araçlarla üretildi."
    return title, desc


def upload(token, path, title, desc, publish_at):
    body = {"snippet": {"title": title, "description": desc, "categoryId": "24",
                        "defaultLanguage": "tr", "defaultAudioLanguage": "tr"},
            "status": {"privacyStatus": "private", "publishAt": publish_at,
                       "selfDeclaredMadeForKids": False, "containsSyntheticMedia": True}}
    size = os.path.getsize(path)
    init = urllib.request.Request(
        "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
        data=json.dumps(body).encode(), method="POST",
        headers={"Authorization": f"Bearer {token}", "Content-Type": "application/json; charset=UTF-8",
                 "X-Upload-Content-Type": "video/mp4", "X-Upload-Content-Length": str(size)})
    try:
        with urllib.request.urlopen(init, timeout=60) as r:
            loc = r.headers["Location"]
        with open(path, "rb") as f:
            put = urllib.request.Request(loc, data=f.read(), method="PUT",
                                         headers={"Authorization": f"Bearer {token}", "Content-Type": "video/mp4"})
        with urllib.request.urlopen(put, timeout=600) as r:
            return json.loads(r.read())
    except urllib.error.HTTPError as e:
        sys.exit(f"YouTube API error {e.code}: {e.read().decode()[:800]}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    a = ap.parse_args()
    qpath = os.path.join(HERE, "queue.json")
    queue = json.load(open(qpath, encoding="utf-8"))
    now = datetime.datetime.now(TR)
    plan = []
    for q in queue:
        t = datetime.datetime.fromisoformat(q["publish_at"])
        have = os.path.exists(os.path.join(HERE, "videos", q["name"] + ".mp4"))
        state = "done" if q.get("posted_youtube") else ("missing video" if not have else
                ("TOO LATE" if t <= now + datetime.timedelta(minutes=30) else "upload"))
        print(t.strftime("%Y-%m-%d %H:%M"), q["name"], state)
        if state == "upload":
            plan.append((q, t))
    if a.dry_run:
        return
    token = sign_in()
    check_channel(token)
    for q, t in plan:
        res = upload(token, os.path.join(HERE, "videos", q["name"] + ".mp4"), *meta(q["name"]),
                     t.astimezone(datetime.timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"))
        q["posted_youtube"] = {"video_id": res.get("id"), "publish_at": t.isoformat(),
                               "privacy": res.get("status", {}).get("privacyStatus")}
        json.dump(queue, open(qpath, "w", encoding="utf-8"), indent=1, ensure_ascii=False)
        print("uploaded", q["name"], res.get("id"), res.get("status", {}).get("privacyStatus"))


if __name__ == "__main__":
    main()
