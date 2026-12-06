
"""Groups skills into domains.

Catalogue skills use their curated category.
Known ambiguous skills use high-confidence rules.
Remaining skills use word and character TF-IDF with logistic regression.
Supplemental examples are loaded from datasets/skill_domains/dataset.json.
Unknown or low-confidence skills remain under Other.
"""

import json
import re
from functools import lru_cache

from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline, FeatureUnion

from app.shared import taxonomy


DOMAINS = [
    "Programming Languages",
    "Web Development",
    "Databases",
    "AI and Machine Learning",
    "Data Analytics",
    "Cloud and DevOps",
    "Core Computer Science",
    "Tools and Platforms",
    "Mobile Development",
    "Security and Networking",
    "Embedded and IoT",
    "Design",
    "Business and Management",
    "Soft Skills",
    "Other",
]


CATEGORY = {
    "Programming Language": 0,
    "Web": 1,
    "Web Framework": 1,
    "Database": 2,
    "AI": 3,
    "Mathematics": 3,
    "Data Library": 4,
    "Analytics": 4,
    "Data Engineering": 4,
    "Cloud": 5,
    "DevOps": 5,
    "Computer Science": 6,
    "Quality": 6,
    "Tooling": 7,
    "Operating System": 7,
    "Mobile": 8,
    "Security": 9,
    "Systems": 9,
    "Embedded": 10,
    "Design": 11,
    "Business": 12,
    "Writing": 13,
    "Marketing": 12,
    "Soft Skill": 13,
    "Blockchain": 1,
    "Game Development": 7,
}


# The external dataset is the source of supplemental training examples.
DATASET_PATH = taxonomy.DATA / "skill_domains" / "dataset.json"


# Low-confidence ML predictions are assigned to Other.
THRESHOLD = 0.40


# Explicit rules for ambiguous and commonly confused skill names.
# More specific patterns should appear before broader patterns.
RULES = [

    # 0 - Programming Languages
    (
        0,
        r"\b(prolog|ocaml|pascal|zig|nim|haskell|fortran|cobol|"
        r"bash|powershell|shell scripting|f#|f sharp|"
        r"programming languages?|programming language|"
        r"bash scripting|powershell scripting|"
        r"shell programming|scripting languages?)\b",
    ),

    # 1 - Web Development
    (
        1,
        r"\b(remix|astro|ember\.?js|backbone\.?js|gatsby|fastify|koa|htmx|"
        r"web development|web frameworks?|frontend development|"
        r"backend development|web applications?|web design|"
        r"full stack development|web application development|"
        r"responsive web design|rest api development|"
        r"api development|next\.?js|react\.?js|angular|"
        r"express\.?js|django|flask)\b",
    ),

    # 2 - Databases
    (
        2,
        r"\b(amazon aurora|aurora database|memcached|rethinkdb|"
        r"timescaledb|scylladb|sql server|h2 database|realm db|"
        r"database management|database administration|"
        r"relational databases?|nosql databases?|"
        r"database design|database normalization|"
        r"database indexing|query optimization|"
        r"database management systems?)\b",
    ),

    # 3 - AI and Machine Learning
    (
        3,
        r"\b(gradient boosting|support vector machines?|svm|"
        r"autoencoders?|object detection|langgraph|stable diffusion|"
        r"mlflow|naive bayes|machine learning|deep learning|"
        r"natural language processing|computer vision|"
        r"generative ai|large language models?|"
        r"artificial intelligence|transfer learning|"
        r"feature engineering|model evaluation|"
        r"supervised learning|unsupervised learning|"
        r"neural networks?|reinforcement learning|"
        r"sentiment analysis|recommendation systems?|"
        r"prompt engineering|fine tuning|rag)\b",
    ),

    # 4 - Data Analytics
    (
        4,
        r"\b(metabase|apache superset|microstrategy|alteryx|"
        r"google sheets analysis|statistical reporting|"
        r"data analysis|data analytics|business intelligence|"
        r"data visualization|data reporting|"
        r"analytics dashboards?|reporting dashboards?|"
        r"exploratory data analysis|eda|"
        r"statistical analysis|dashboard development|"
        r"report generation|reporting automation|"
        r"data interpretation|descriptive analytics|"
        r"predictive analytics|kpi reporting)\b",
    ),

    # 5 - Cloud and DevOps
    (
        5,
        r"\b(prometheus|grafana|helm charts?|digitalocean|circleci|"
        r"pulumi|azure functions|cloudflare workers|"
        r"cloud computing|continuous integration|continuous deployment|"
        r"ci/cd|ci cd|infrastructure as code|container orchestration|"
        r"cloud architecture|devops automation|"
        r"cloud infrastructure|github actions|"
        r"gitlab ci|argocd|terraform|kubernetes|"
        r"docker|jenkins|cloud monitoring)\b",
    ),

    # 6 - Core Computer Science
    (
        6,
        r"\b(data structures|algorithms|operating systems|"
        r"computer architecture|compiler design|distributed systems|"
        r"software engineering|design patterns|"
        r"theory of computation|dynamic programming|"
        r"graph algorithms|database systems|"
        r"system design|memory management|process management|"
        r"thread synchronization|complexity analysis|"
        r"object oriented design|computer science fundamentals)\b",
    ),

    # 7 - Tools and Platforms
    (
        7,
        r"\b(webstorm|insomnia|yarn|asana|gitkraken|android studio|"
        r"postman|intellij idea|pycharm|eclipse|netbeans|"
        r"visual studio code|vs code|sublime text|"
        r"development tools|api client|code editor|"
        r"package manager|version control|"
        r"git|github|gitlab|jira|confluence|notion)\b",
    ),

    # 8 - Mobile Development
    (
        8,
        r"\b(android development|ios development|"
        r"jetpack compose|xamarin|ionic framework|"
        r"react native|flutter|mobile app development|"
        r"kotlin multiplatform|swiftui|"
        r"mobile application development|"
        r"mobile application testing)\b",
    ),

    # 9 - Security and Networking
    (
        9,
        r"\b(owasp zap|firewall configuration|splunk siem|"
        r"nessus|osint|tcp/ip|tcp ip|wireshark|nmap|burp suite|"
        r"metasploit|penetration testing|cybersecurity|"
        r"network security|digital forensics|"
        r"incident response|vulnerability assessment|"
        r"ethical hacking|information security|"
        r"intrusion detection|cryptography|"
        r"security auditing|security testing|"
        r"threat analysis|network administration)\b",
    ),

    # 10 - Embedded and IoT
    (
        10,
        r"\b(raspberry pi|stm32|mqtt|esp32|rtos|"
        r"embedded systems?|internet of things|iot|"
        r"microcontrollers?|fpga|vhdl|verilog|"
        r"robotics|sensor integration|"
        r"firmware development|embedded c|"
        r"hardware interfacing|industrial automation|"
        r"plc programming|scada|arm cortex)\b",
    ),

    # 11 - Design
    (
        11,
        r"\b(coreldraw|wireframing tools?|motion graphics|"
        r"lightroom|affinity designer|adobe photoshop|"
        r"adobe illustrator|graphic design|ui design|ux design|"
        r"prototyping|typography|visual design|"
        r"user experience design|user interface design|"
        r"design systems|color theory|interaction design|"
        r"3d modeling|video editing)\b",
    ),

    # 12 - Business and Management
    (
        12,
        r"\b(marketing strategy|sales management|finance|accounting|"
        r"stakeholder management|business strategy|"
        r"operations management|customer relationship management|"
        r"crm|salesforce|sap|six sigma|risk management|budgeting|"
        r"project management|product management|"
        r"business analysis|market research|"
        r"business development|strategic planning|"
        r"financial analysis|resource planning|"
        r"entrepreneurship|business operations)\b",
    ),

    # 13 - Soft Skills
    (
        13,
        r"\b(time management|public speaking|critical thinking|"
        r"collaboration|adaptability|creativity|decision making|"
        r"negotiation|empathy|conflict resolution|"
        r"attention to detail|mentoring|self motivation|"
        r"work ethic|interpersonal skills|active listening|"
        r"communication skills|leadership|teamwork|"
        r"problem solving|presentation skills|"
        r"flexibility|relationship building|"
        r"verbal communication|written communication|"
        r"learning agility|self learning)\b",
    ),
]


def normalize_key(name: str) -> str:
    """Normalize a skill name for matching and classification."""
    key = str(name or "").strip().lower()

    key = key.replace("&", " and ")
    key = re.sub(r"[_\-]+", " ", key)
    key = re.sub(r"\s+", " ", key)

    return key.strip()


def rule_classify(name: str) -> dict | None:
    """Classify known ambiguous names using explicit domain rules."""
    key = normalize_key(name)

    for domain_id, pattern in RULES:
        if re.search(pattern, key, re.I):
            return {
                "name": name,
                "domain": DOMAINS[domain_id],
                "method": "rule",
                "confidence": 0.95,
            }

    return None


@lru_cache(maxsize=1)
def model():
    """Train the word/character classifier using the external dataset."""
    training = {}

    # Taxonomy examples have priority over manually added examples.
    for name, skill in taxonomy.skills().items():
        category = skill["category"]

        if category not in CATEGORY:
            continue

        domain_id = CATEGORY[category]

        for alias in [name, *skill["synonyms"]]:
            key = normalize_key(alias)

            if key:
                training.setdefault(key, domain_id)

    # Load only training rows; evaluation data must never enter fitting.
    try:
        dataset = json.loads(DATASET_PATH.read_text(encoding="utf-8"))
    except (OSError, ValueError) as exc:
        raise taxonomy.DatasetError(
            f"Skill domain dataset unavailable: {DATASET_PATH}"
        ) from exc

    rows = dataset.get("training") if isinstance(dataset, dict) else None
    if not isinstance(rows, list) or not rows:
        raise taxonomy.DatasetError("Skill domain dataset has no training records.")

    labels = {name: index for index, name in enumerate(DOMAINS[:-1])}
    external = {}
    for index, row in enumerate(rows, start=1):
        if not isinstance(row, dict):
            raise taxonomy.DatasetError(f"Invalid training record {index}.")
        name, domain = row.get("name"), row.get("domain")
        if not isinstance(name, str) or not isinstance(domain, str) or domain not in labels:
            raise taxonomy.DatasetError(f"Invalid name or domain in training record {index}.")
        key = normalize_key(name)
        if not key:
            raise taxonomy.DatasetError(f"Empty name in training record {index}.")
        domain_id = labels[domain]
        if key in external and external[key] != domain_id:
            raise taxonomy.DatasetError(f"Conflicting labels in training record {index}.")
        external[key] = domain_id

    if set(external.values()) != set(labels.values()):
        raise taxonomy.DatasetError("Training dataset must cover all 14 domains.")

    # Keep canonical taxonomy categories authoritative, including aliases.
    for key, domain_id in external.items():
        training.setdefault(key, domain_id)

    x = list(training.keys())
    y = list(training.values())

    
    classifier = make_pipeline(
        FeatureUnion(
            transformer_list=[
                (
                    "characters",
                    TfidfVectorizer(
                        analyzer="char_wb",
                        ngram_range=(2, 5),
                        min_df=1,
                        sublinear_tf=True,
                    ),
                ),
                (
                    "words",
                    TfidfVectorizer(
                        analyzer="word",
                        ngram_range=(1, 2),
                        token_pattern=r"(?u)\b\w[\w+#.]*",
                        min_df=1,
                        sublinear_tf=True,
                    ),
                ),
            ],
            transformer_weights={
                "characters": 1.0,
                "words": 0.7,
            },
        ),
        LogisticRegression(
            C=15,
            max_iter=4000,
            class_weight="balanced",
            random_state=42,
        ),
    )


    classifier.fit(x, y)

    return classifier, training


def classify(name: str) -> dict:
    """Return the most appropriate domain for a skill."""
    original = str(name or "").strip()
    key = normalize_key(original)

    if not key:
        return {
            "name": original,
            "domain": "Other",
            "method": "unknown",
            "confidence": 0.0,
        }

    normalized_name = taxonomy.normalize(original)
    known = taxonomy.skills().get(normalized_name)

    # 1. Exact curated taxonomy category always wins.
    if known and known["category"] in CATEGORY:
        domain_id = CATEGORY[known["category"]]

        return {
            "name": original,
            "domain": DOMAINS[domain_id],
            "method": "catalogue",
            "confidence": 1.0,
        }

    # 2. High-confidence explicit rules handle known ambiguous labels.
    ruled = rule_classify(original)

    if ruled:
        return ruled

    # 3. Exact curated training example.
    classifier, exact = model()

    if key in exact:
        return {
            "name": original,
            "domain": DOMAINS[exact[key]],
            "method": "catalogue",
            "confidence": 1.0,
        }

    # 4. ML prediction for remaining unseen names.
    probabilities = classifier.predict_proba([key])[0]

    best_index = probabilities.argmax()
    confidence = float(probabilities[best_index])

    if confidence < THRESHOLD:
        return {
            "name": original,
            "domain": "Other",
            "method": "unknown",
            "confidence": round(confidence, 2),
        }

    domain_id = int(classifier.classes_[best_index])

    return {
        "name": original,
        "domain": DOMAINS[domain_id],
        "method": "model",
        "confidence": round(confidence, 2),
    }


def group(skills) -> list[dict]:
    """Group skill objects by domain.

    A valid user-selected category takes priority over automatic classification.
    """
    output = {}

    for skill in skills:
        info = classify(skill.name)

        chosen = getattr(skill, "category", "")

        if chosen in DOMAINS:
            info.update(
                domain=chosen,
                method="chosen",
                confidence=1.0,
            )

        output.setdefault(
            info["domain"],
            [],
        ).append({
            **info,
            "level": skill.level,
        })

    return [
        {
            "domain": domain,
            "skills": output[domain],
        }
        for domain in DOMAINS
        if domain in output
    ]
