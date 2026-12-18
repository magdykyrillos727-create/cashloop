"""One tokenizer, one version.

The build cuts a product name into words, and the bundle cuts the customer's question into words. If the two
cuts ever disagree, a name asked as a question stops finding its own row, and nothing on screen says why: the
search simply answers with something else. That is what cost seven versions.

So the cut lives here, in one file, with one version. build.py imports it and stamps its digest into
manifest.json; scripts/check_tokenizer.py re-reads that stamp, runs this function over every name on the
shelf, and stops the build when the version on disk and the version in the manifest disagree.
"""
import hashlib
import re
import unicodedata

# Bump this when the cut changes in a way the built index must follow. The digest covers this string and the
# code below, so editing either one changes the manifest and every client reloads its data.
VERSION = 'tok1'


def norm(s):
    s = unicodedata.normalize('NFKC', str(s or '')).lower()
    s = re.sub(r'[\u064B-\u065F\u0670\u06D6-\u06ED\u0640]', '', s)
    s = s.replace('أ', 'ا').replace('إ', 'ا').replace('آ', 'ا').replace('ٱ', 'ا')
    s = s.replace('ى', 'ي').replace('ة', 'ه').replace('ؤ', 'و').replace('ئ', 'ي')
    s = re.sub(r'[^\w\u0621-\u064A0-9]+', ' ', s)
    return s.strip()


def digest():
    """The version the manifest carries: the marker plus the exact code that cuts the words."""
    body = VERSION + '\x00' + norm.__code__.co_code.hex() + '\x00' + repr(norm.__code__.co_consts)
    return hashlib.sha256(body.encode('utf-8')).hexdigest()[:12]
