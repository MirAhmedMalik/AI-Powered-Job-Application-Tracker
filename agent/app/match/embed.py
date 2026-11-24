"""Text similarity.

Default "light": TF-IDF word vectors in plain Python. No download, about 1 second for 700 job ads.
Optional "fastembed": real sentence embeddings (about 70 MB download, more CPU).
  pip install fastembed   and   EMBEDDINGS=fastembed in agent/.env
"""
import math
import re
from collections import Counter

_WORD = re.compile(r"[a-z][a-z0-9+#]{1,24}")
_STOP = set(
    """the and for with you your our are will that this from have has was were can not but all any who what how why when where which their them they
    into out over under about more most other some such than then too very just also able across within while being been its his her she him job role work
    working team teams company companies join we us you'll we're must should may would could one two new need help make use using used get great good best
    including include includes etc per via well strong ability experience experiences years year looking position candidate candidates opportunity
    benefits employees employee equal employer status applicants application apply""".split()
)


def words(text: str) -> Counter:
    out = Counter()
    for w in _WORD.findall(text.lower()):
        if w not in _STOP:
            out[w[:-1] if len(w) > 4 and w.endswith("s") and not w.endswith("ss") else w] += 1
    return out


class LightIndex:
    """TF-IDF over one batch of documents."""

    def __init__(self, documents: list[str]):
        bags = [words(d) for d in documents]
        n = len(bags) or 1
        df = Counter(w for bag in bags for w in bag)
        self.idf = {w: math.log((1 + n) / (1 + c)) + 0.3 for w, c in df.items()}
        self.vectors = [self._vector(bag) for bag in bags]

    def _vector(self, bag: Counter) -> dict[str, float]:
        v = {w: (1 + math.log(c)) * self.idf[w] for w, c in bag.items() if w in self.idf}
        size = math.sqrt(sum(x * x for x in v.values())) or 1
        return {w: x / size for w, x in v.items()}

    def similarity(self, text: str) -> list[float]:
        q = self._vector(words(text))
        return [sum(x * v[w] for w, x in q.items() if w in v) for v in self.vectors]


def _fastembed_similarity(text: str, documents: list[str]) -> list[float]:
    from fastembed import TextEmbedding

    model = TextEmbedding("BAAI/bge-small-en-v1.5")
    vectors = [[float(x) for x in v] for v in model.embed([text[:4000], *[d[:2000] for d in documents]])]
    q = vectors[0]
    return [sum(a * b for a, b in zip(q, v)) for v in vectors[1:]]


def similarities(text: str, documents: list[str], method: str = "light") -> tuple[list[float], str]:
    """One value 0..1 per document, and the method that was really used."""
    if method == "fastembed":
        try:
            # sentence embeddings of any two job texts are already near 0.5
            return [max(0.0, min(1.0, (s - 0.5) / 0.35)) for s in _fastembed_similarity(text, documents)], "fastembed"
        except ImportError:
            pass  # not installed: the light method always works
    return [min(1.0, s / 0.22) for s in LightIndex(documents).similarity(text)], "light"
