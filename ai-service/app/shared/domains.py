"""Groups skills into domains. Catalogue skills use their curated category; other names are classified by a
character n-gram logistic regression trained on the labelled examples below."""
from functools import lru_cache
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import make_pipeline
from app.shared import taxonomy

DOMAINS = ["Programming Languages", "Web Development", "Databases", "AI and Machine Learning", "Data Analytics",
           "Cloud and DevOps", "Core Computer Science", "Tools and Platforms", "Mobile Development",
           "Security and Networking", "Embedded and IoT", "Design", "Business and Management", "Soft Skills", "Other"]
CATEGORY = {"Programming Language": 0, "Web": 1, "Web Framework": 1, "Database": 2, "AI": 3, "Mathematics": 3, "Data Library": 4,
            "Analytics": 4, "Data Engineering": 4, "Cloud": 5, "DevOps": 5, "Computer Science": 6, "Quality": 6, "Tooling": 7,
            "Operating System": 7, "Mobile": 8, "Security": 9, "Systems": 9, "Embedded": 10, "Design": 11, "Business": 12,
            "Writing": 13, "Marketing": 12, "Soft Skill": 13, "Blockchain": 1, "Game Development": 7}
EXAMPLES = {
 0: "scala;ruby;perl;rust;haskell;matlab;julia;fortran;cobol;lua;elixir;clojure;objective c;assembly language;visual basic;groovy;erlang;solidity language",
 1: "vue;vue.js;svelte;nuxt;bootstrap;jquery;ajax;webpack;vite;redux;material ui;sass;less;wordpress;ruby on rails;asp.net mvc;websockets;shadcn ui;chakra ui;nestjs;web design;api development;mern stack",
 2: "sqlite;mariadb;cassandra;neo4j;firebase firestore;couchdb;elasticsearch;influxdb;ms sql server;nosql databases;supabase;cockroachdb;database design;dbms;rdbms",
 3: "cnn;rnn;lstm;gan;keras;lightgbm;catboost;random forest;decision trees;clustering;reinforcement learning;transformers;hugging face;bert;generative models;prompt engineering;rag;time series forecasting;recommendation systems;yolo;neural network;model tuning;gridsearchcv;sentiment analysis;llamaindex;vector database",
 4: "looker;qlik sense;google data studio;data analysis;data mining;business intelligence;reporting dashboards;spss;sas analytics;pivot tables;vlookup;hadoop;hive;databricks;data modeling;kpi reporting;power query;plotly dash",
 5: "ansible;puppet;chef;nginx;apache server;heroku;vercel;netlify;cloudformation;azure devops;google kubernetes engine;serverless;aws sagemaker;cloudwatch;iam;vpc;load balancing;deployment;gitlab ci;argocd",
 6: "operating systems;computer architecture;compiler design;distributed systems;software engineering;design patterns;multithreading;concurrency;theory of computation;competitive programming;dynamic programming;graph algorithms;sdlc;debugging",
 7: "postman;intellij idea;eclipse;pycharm;netbeans;xcode;slack;trello;confluence;bitbucket;sublime text;notion;swagger;npm;maven;gradle;anaconda;windows;macos;microsoft office",
 8: "jetpack compose;xamarin;ionic;mobile ui;firebase for android;objective-c ios;cordova;expo;play store publishing;kotlin multiplatform",
 9: "wireshark;nmap;burp suite;metasploit;kali linux;vpn;routing and switching;cisco;ccna;incident response;malware analysis;digital forensics;dns;http protocols;vulnerability management",
 10: "vhdl;verilog;fpga;pcb design;arm cortex;sensors;plc programming;scada;robotics;ros;can bus;uart i2c spi;signal processing",
 11: "adobe xd;photoshop;illustrator;canva;sketch;invision;graphic design;typography;color theory;interaction design;video editing;after effects;blender;3d modeling",
 12: "marketing strategy;sales;finance;accounting;stakeholder management;business strategy;operations management;crm;salesforce;sap;six sigma;kanban;risk management;budgeting",
 13: "adaptability;creativity;decision making;negotiation;empathy;conflict resolution;attention to detail;mentoring;self motivation;work ethic;interpersonal skills;writing;active listening",
}
# Below this the model is guessing, so the skill is left under Other.
THRESHOLD = 0.4

@lru_cache
def model():
    x, y = [], []
    for name, skill in taxonomy.skills().items():
        if skill["category"] in CATEGORY:
            for alias in [name, *skill["synonyms"]]:
                x.append(alias.lower()); y.append(CATEGORY[skill["category"]])
    for label, names in EXAMPLES.items():
        for n in names.split(";"):
            x.append(n); y.append(label)
    clf = make_pipeline(TfidfVectorizer(analyzer="char_wb", ngram_range=(2, 4)), LogisticRegression(C=20, max_iter=3000, class_weight="balanced"))
    return clf.fit(x, y), dict(zip(x, y))

def classify(name: str) -> dict:
    known = taxonomy.skills().get(taxonomy.normalize(name))
    key = " ".join(name.split()).lower()
    # A listed alias such as "S3" keeps its own name but takes its parent skill's group.
    if known and known["category"] in CATEGORY:
        return {"name": name, "domain": DOMAINS[CATEGORY[known["category"]]], "method": "catalogue", "confidence": 1.0}
    clf, exact = model()
    if key in exact:
        return {"name": name, "domain": DOMAINS[exact[key]], "method": "catalogue", "confidence": 1.0}
    probs = clf.predict_proba([key])[0]
    best = probs.argmax()
    if probs[best] < THRESHOLD:
        return {"name": name, "domain": "Other", "method": "unknown", "confidence": round(float(probs[best]), 2)}
    return {"name": name, "domain": DOMAINS[clf.classes_[best]], "method": "model", "confidence": round(float(probs[best]), 2)}

def group(skills) -> list[dict]:
    """skills: objects with name, level and optional category. A category the user picked wins."""
    out = {}
    for s in skills:
        info = classify(s.name)
        chosen = getattr(s, "category", "")
        if chosen in DOMAINS:
            info.update(domain=chosen, method="chosen", confidence=1.0)
        out.setdefault(info["domain"], []).append({**info, "level": s.level})
    return [{"domain": d, "skills": out[d]} for d in DOMAINS if d in out]
