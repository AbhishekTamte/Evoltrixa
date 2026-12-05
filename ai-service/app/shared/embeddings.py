"""Text similarity. Uses all-MiniLM-L6-v2 when sentence-transformers and the model are available,
otherwise TF-IDF (lexical overlap, not semantic). The method used is always reported."""
import logging
from functools import lru_cache
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.metrics.pairwise import cosine_similarity

log = logging.getLogger(__name__)

@lru_cache
def _model():
    try:
        from sentence_transformers import SentenceTransformer
        return SentenceTransformer("sentence-transformers/all-MiniLM-L6-v2")
    except Exception as exc:
        log.warning("Sentence embeddings unavailable, using TF-IDF: %s", exc)
        return None

def similarity(query: str, docs: list[str]) -> tuple[list[float], str]:
    if not query.strip() or not docs:
        return [0.0] * len(docs), "none"
    model = _model()
    if model:
        vectors, method = model.encode([query, *docs]), "all-MiniLM-L6-v2"
    else:
        vectors, method = TfidfVectorizer(stop_words="english").fit_transform([query, *docs]), "tfidf"
    scores = cosine_similarity(vectors[0:1], vectors[1:])[0]
    return [float(max(0.0, min(1.0, s))) for s in scores], method
