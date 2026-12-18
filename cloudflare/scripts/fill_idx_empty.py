#!/usr/bin/env python3
"""Write an empty bucket for every letter the page can ask the index about.

A search asks /data/idx/<merchant>/<hex>.json for the first letter of each word. A letter no product starts with
has no file, so the page made a request that came back 404 - noise in every console, and a wasted round trip on a
phone. A bucket that does not exist means "no word starts with this letter", and an empty object says exactly that
without the error. Every letter is covered: Arabic, digits, Latin, and the article letters the index keeps.
"""
import json
import os
import sys

MERCHANTS = ['1', '3', '4', '7', '8', '9']
# The whole Arabic block, not only its letters: «ء» alone, the Arabic comma (60c), the date sign (60f), the question
# mark (61f) and the fatha (64b) each made their own 404 because the list stopped at the letters. Anything a customer
# can type into the box is covered, plus both digit sets and Latin.
CHARS = ([chr(c) for c in range(0x0600, 0x0700)]      # Arabic block: letters, marks, punctuation, digits
         + [chr(c) for c in range(0x30, 0x3A)]          # Latin digits
         + [chr(c) for c in range(0x61, 0x7B)]          # Latin lower case
         + [chr(c) for c in range(0x41, 0x5B)])         # Latin upper case


def main(data_dir):
    made = 0
    for mid in MERCHANTS:
        d = os.path.join(data_dir, 'idx', mid)
        if not os.path.isdir(d):
            continue
        have = set(os.listdir(d))
        # '0' is not a letter any query can start with, but a stale build asked for it once and the answer was a
        # 404 in the console. An empty bucket costs two bytes and ends the question.
        for ch in CHARS + ['\x00']:
            name = format(ord(ch), 'x')
            if name + '.json' in have:
                continue
            with open(os.path.join(d, name + '.json'), 'w', encoding='utf-8') as f:
                f.write('{}')
            made += 1
    # The merged index is asked by letter alone, without a merchant: a word that no shop carries still made a 404.
    merged = os.path.join(data_dir, 'idx')
    if os.path.isdir(merged):
        have = set(os.listdir(merged))
        for ch in CHARS:
            name = format(ord(ch), 'x')
            if name + '.json' in have:
                continue
            with open(os.path.join(merged, name + '.json'), 'w', encoding='utf-8') as f:
                f.write('{}')
            made += 1
    # The form shards are read the same way: a word that starts with a letter no form uses («ء») asked for a file
    # that was never written and got a 404 for every keystroke.
    forms = os.path.join(data_dir, 'forms')
    if os.path.isdir(forms):
        have = set(os.listdir(forms))
        for ch in CHARS:
            name = format(ord(ch), 'x')
            if name + '.json' in have:
                continue
            with open(os.path.join(forms, name + '.json'), 'w', encoding='utf-8') as f:
                f.write('{}')
            made += 1
    print('idx+forms: %d empty buckets written' % made)


if __name__ == '__main__':
    main(sys.argv[1] if len(sys.argv) > 1 else 'out/data')
