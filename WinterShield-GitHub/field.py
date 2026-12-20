"""Small local text classifier and volunteer state transitions for fictional drills."""

import math
import re
from collections import Counter
from planner import PLACES

HINDI = "शास्त्री नगर|गुलाबी बाग|कमला नगर|सिविल लाइंस|तिमारपुर|मजनू का टीला|सीलमपुर|पटेल नगर|करोल बाग|सदर बाजार|कश्मीरी गेट|यमुना बाजार|लाल किला|शाहदरा|राजेंद्र नगर|पहाड़गंज|नई दिल्ली स्टेशन|दरियागंज|राज घाट|गीता कॉलोनी|लक्ष्मी नगर".split(
    "|"
)
NUMBERS = "शून्य एक दो तीन चार पांच छह सात आठ नौ दस ग्यारह बारह तेरह चौदह पंद्रह सोलह सत्रह अठारह उन्नीस बीस".split()
# Labeled short phrases for a nearest-neighbor classifier. No downloaded weights.
EXAMPLES = {
    "exposed": "outside|outdoors|outdoor|on the pavement|on the street|no shelter|open sky|sleeping on footpath|bahar|baahar|sadak par|khule mein|बाहर|सड़क पर|खुले में|फुटपाथ पर",
    "priority": "need help|assistance|wheelchair|help needed|madad|sahayata|मदद|सहायता|व्हीलचेयर|सहारे की जरूरत",
    "inside": "inside|indoors|sheltered|not outside|andar|bahar nahi|अंदर|बाहर नहीं",
    "independent": "no help needed|no assistance|madad nahi|मदद नहीं|सहायता नहीं",
}


def features(sentence):
    s = " " + sentence + " "
    return Counter(s[i : i + 3] for i in range(len(s) - 2))


def similarity(a, b):
    return sum(n * b[k] for k, n in a.items()) / math.sqrt(
        max(1, sum(n * n for n in a.values()) * sum(n * n for n in b.values()))
    )


TRAIN = [
    (label, features(t))
    for label, phrases in EXAMPLES.items()
    for t in phrases.split("|")
]


def local_extract(note):
    text = re.sub(
        r"[,।.!?]+",
        " ",
        note.casefold()
        .replace("ाज़", "ाज")
        .replace("ाज़", "ाज")
        .replace("पाँच", "पांच"),
    )
    words = text.split()
    locations = {
        i for i, name in enumerate(PLACES) if name.lower() in text or HINDI[i] in text
    }
    nums = [
        int(w) if w.isdecimal() and len(w) <= 3 else NUMBERS.index(w)
        for w in words
        if (w.isdecimal() and len(w) <= 3) or w in NUMBERS
    ]
    score = Counter()
    for start in range(len(words)):
        for length in range(1, min(4, len(words) - start) + 1):
            vec = features(" ".join(words[start : start + length]))
            for label, example in TRAIN:
                score[label] = max(score[label], similarity(vec, example))
    return dict(
        node=next(iter(locations)) if len(locations) == 1 else None,
        count=nums[0] if len(nums) == 1 and 1 <= nums[0] <= 100 else None,
        exposed=int(score["exposed"] >= 0.72 and score["inside"] < 0.85),
        priority=int(score["priority"] >= 0.72 and score["independent"] < 0.85),
    )


def shifts(routes):
    """Pack ordered route fragments into shifts with at most ten people each."""
    result = []
    for i, route in enumerate(routes):
        remaining = route["count"]
        while remaining:
            if not result or result[-1]["count"] == 10:
                result.append(dict(count=0, legs=[], status="Open", owner=None))
            job = result[-1]
            n = min(10 - job["count"], remaining)
            job["legs"].append(dict(route=i, count=n))
            job["count"] += n
            remaining -= n
    return result


def transition(state, data):
    jobs = state["jobs"]
    idx = data["job"]
    owner = data["owner"]
    if (
        type(idx) != int
        or not 0 <= idx < len(jobs)
        or type(owner) != int
        or not 1 <= owner <= state["settings"]["volunteers"]
    ):
        raise ValueError("Invalid shift or volunteer.")
    job = jobs[idx]
    if data["action"] == "claim" and job["status"] == "Open":
        if any(item["owner"] == owner for item in jobs):
            raise ValueError("Each volunteer can take one shift per drill.")
        job.update(owner=owner, status="Claimed")
    elif (
        owner == job["owner"]
        and data["action"] == "depart"
        and job["status"] == "Claimed"
    ):
        job["status"] = "En route"
    elif (
        owner == job["owner"]
        and data["action"] == "complete"
        and job["status"] == "En route"
    ):
        job["status"] = "Delivered"
    elif (
        owner == job["owner"]
        and data["action"] == "release"
        and job["status"] == "Claimed"
    ):
        job.update(owner=None, status="Open")
    else:
        raise ValueError("Shift unavailable or assigned to another volunteer.")
    return f"Shift {idx+1:02} · V{owner:02} · {job['status']}"
