#!/usr/bin/env python3
# Runs on Mark's Raspberry Pi (pihole-5b) from cron every 15 minutes:
#   */15 * * * * python3 $HOME/augielab-pifeed.py > $HOME/augielab-pifeed.log 2>&1
# Asks augielab.dev which Google News searches to fetch (Google News refuses Cloudflare's servers, not a home
# connection), fetches them, and posts them back for Threatcon's Money panel.
# Key: ~/.augielab-feed-key (same value as the PI_FEED_KEY secret in Cloudflare). Never printed.
# A wrong key (401) writes ~/.augielab-pifeed-stopped and the script stops trying until that file is removed,
# so a bad key file can't use up the day's 10 wrong tries. Each search is cut at 600,000 characters so all four
# together stay under the server's 3 MB limit.
import json, os, sys, time, urllib.request, urllib.error
HOME = os.path.expanduser('~')
STOP = os.path.join(HOME, '.augielab-pifeed-stopped')
API = 'https://augielab.dev/api/pifeed'
if os.path.exists(STOP):
    sys.exit('stopped: ' + open(STOP).read().strip() + '  (fix the key, then: rm ~/.augielab-pifeed-stopped)')
KEYFILE = os.path.join(HOME, '.augielab-feed-key')
if os.stat(KEYFILE).st_mode & 0o077:              # anyone besides the owner can read it: fix, then carry on
    os.chmod(KEYFILE, 0o600)
    print('note: ~/.augielab-feed-key was readable by others; set to 600')
KEY = open(KEYFILE).read().strip()
AUTH = {'authorization': 'Bearer ' + KEY, 'user-agent': 'AugieLab-Pi/1.0'}
UA = {'user-agent': 'Mozilla/5.0 (X11; Linux aarch64) AugieLab-Pi/1.0'}

def get(url, headers, data=None):
    return urllib.request.urlopen(urllib.request.Request(url, data=data, headers=headers), timeout=30).read()

def site(url, headers, data=None):
    try:
        return get(url, headers, data)
    except urllib.error.HTTPError as e:
        if e.code == 401:
            open(STOP, 'w').write(time.strftime('%Y-%m-%d %H:%M') + ' augielab.dev refused the key (401)')
            sys.exit('augielab.dev refused the key; stopped. Fix ~/.augielab-feed-key, then rm ~/.augielab-pifeed-stopped')
        raise

todo = json.loads(site(API, AUTH))['feeds']
out = []
for n, f in enumerate(todo):
    if not f['url'].startswith('https://news.google.com/'):     # only ever fetch Google News, whatever the server says
        continue
    if n:
        time.sleep(10)
    for attempt in (1, 2):
        try:
            out.append({'name': f['name'], 'xml': get(f['url'], UA).decode('utf-8', 'replace')[:600000]})
            break
        except urllib.error.HTTPError as e:
            if e.code == 429 and attempt == 1:
                time.sleep(60)
                continue
            print(f['name'], 'failed:', e)
            break
        except Exception as e:
            print(f['name'], 'failed:', e)
            break
print(site(API, {**AUTH, 'content-type': 'application/json'}, json.dumps({'feeds': out}).encode()).decode())
