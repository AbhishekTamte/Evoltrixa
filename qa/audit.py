#!/usr/bin/env python3
"""Evoltrixa audit: black-box and white-box tests with an HTML/Markdown/JSON report.

    python qa/audit.py              full audit
    python qa/audit.py --quick      skip builds, existing test suites, npm audit and load tests
    python qa/audit.py --offline    skip npm audit (the only step that contacts the internet)
    python qa/audit.py --only ai,ml run some areas: env,suite,ml,ai,api,sec,web,perf
    python qa/audit.py --list       write qa/TEST_CASES.md and exit

Safety: it starts its own backend and AI service on spare ports, uses a throw-away database
(evoltrixa_qa_<random>), removes the files it created, sends no email and never calls GitHub.
"""
import argparse, base64, concurrent.futures as futures, html, io, json, os, platform, random, re, secrets, shutil
import socket, statistics, subprocess, sys, tempfile, threading, time, traceback, urllib.error, urllib.request, zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
AI, BACKEND, FRONTEND, OUT = ROOT / "ai-service", ROOT / "backend", ROOT / "frontend", ROOT / "qa" / "report"
WINDOWS = os.name == "nt"
VENV = AI / ".venv" / ("Scripts/python.exe" if WINDOWS else "bin/python")
AREAS = {"env": "Environment", "suite": "Existing tests and builds", "ml": "Model accuracy", "ai": "AI service",
         "api": "Backend API", "sec": "Security", "web": "Frontend", "perf": "Performance"}
CHECKS, METRICS, ARGS = [], {}, None


class Skip(Exception): pass
class Warn(Exception): pass


def check(cid, area, severity, title, expected, fix, slow=False):
    def add(fn):
        CHECKS.append(dict(id=cid, area=area, severity=severity, title=title, expected=expected, fix=fix, slow=slow, fn=fn))
        return fn
    return add


def need(condition, evidence):
    if not condition:
        raise AssertionError(evidence)


# ---------------------------------------------------------------- helpers
def free_port():
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def run(cmd, cwd=ROOT, timeout=600, env=None):
    exe = shutil.which(cmd[0]) or cmd[0]
    try:
        p = subprocess.run([exe, *cmd[1:]], cwd=cwd, capture_output=True, timeout=timeout, env=env, encoding="utf-8", errors="replace")
    except FileNotFoundError:
        raise Skip(f"{cmd[0]} is not installed")
    except subprocess.TimeoutExpired:
        raise AssertionError(f"{' '.join(cmd)} did not finish within {timeout}s")
    return p.returncode, (p.stdout or "") + (p.stderr or "")


def tail(text, lines=15):
    return "\n".join(text.strip().splitlines()[-lines:])


class Reply:
    def __init__(self, status, headers, body, ms):
        self.status, self.headers, self.body, self.ms = status, headers, body, ms

    def json(self):
        try:
            return json.loads(self.body)
        except ValueError:
            return {}

    def __str__(self):
        return f"HTTP {self.status} {self.body[:160].decode('utf-8', 'replace')}"


class NoRedirect(urllib.request.HTTPRedirectHandler):
    def redirect_request(self, *a):
        return None


OPENER = urllib.request.build_opener(urllib.request.ProxyHandler({}), NoRedirect)


class Client:
    """HTTP client with its own cookie jar."""
    def __init__(self, base):
        self.base, self.cookies, self.set_cookie = base, {}, []

    def call(self, method, path, data=None, raw=None, headers=None, timeout=60):
        headers = dict(headers or {})
        if data is not None:
            raw = json.dumps(data).encode()
            headers.setdefault("content-type", "application/json")
        if self.cookies:
            headers["cookie"] = "; ".join(f"{k}={v}" for k, v in self.cookies.items())
        start = time.perf_counter()
        try:
            res = OPENER.open(urllib.request.Request(self.base + path, data=raw, headers=headers, method=method), timeout=timeout)
        except urllib.error.HTTPError as e:
            res = e
        except Exception as e:  # connection reset, timeout
            return Reply(0, {}, f"{type(e).__name__}: {e}".encode(), (time.perf_counter() - start) * 1000)
        body = res.read()
        new = res.headers.get_all("set-cookie") or []
        self.set_cookie = new or self.set_cookie
        for c in new:
            name, value = c.split(";", 1)[0].split("=", 1)
            if value:
                self.cookies[name] = value
            else:
                self.cookies.pop(name, None)
        return Reply(res.getcode(), res.headers, body, (time.perf_counter() - start) * 1000)

    def upload(self, path, field, filename, content, mime="application/octet-stream"):
        mark = "qa" + secrets.token_hex(8)
        raw = (f'--{mark}\r\nContent-Disposition: form-data; name="{field}"; filename="{filename}"\r\nContent-Type: {mime}\r\n\r\n').encode() \
            + content + f"\r\n--{mark}--\r\n".encode()
        return self.call("POST", path, raw=raw, headers={"content-type": f"multipart/form-data; boundary={mark}"})


class Server:
    def __init__(self, cmd, cwd, env, port, probe):
        self.cmd, self.cwd, self.env, self.port, self.probe, self.proc, self.log = cmd, cwd, env, port, probe, None, []

    def start(self, wait=60):
        self.proc = subprocess.Popen(self.cmd, cwd=self.cwd, env=self.env, stdout=subprocess.PIPE, stderr=subprocess.STDOUT,
                                     encoding="utf-8", errors="replace", start_new_session=not WINDOWS)
        threading.Thread(target=lambda p=self.proc: self.log.extend(p.stdout), daemon=True).start()
        end = time.time() + wait
        while time.time() < end:
            if self.proc.poll() is not None:
                break
            if Client(f"http://127.0.0.1:{self.port}").call("GET", self.probe, timeout=3).status:
                return self
            time.sleep(0.5)
        self.stop()
        raise Skip("server did not start: " + tail("".join(self.log), 8))

    def stop(self):
        if self.proc and self.proc.poll() is None:
            if WINDOWS:
                subprocess.run(["taskkill", "/pid", str(self.proc.pid), "/t", "/f"], capture_output=True)
            else:
                try:
                    os.killpg(self.proc.pid, 15)
                except ProcessLookupError:
                    pass
            try:
                self.proc.wait(10)
            except subprocess.TimeoutExpired:
                self.proc.kill()

    @property
    def url(self):
        return f"http://127.0.0.1:{self.port}"


class World:
    """Lazily started services shared by checks; everything is cleaned up at the end."""
    def __init__(self):
        self._ai = self._api = self._web = None
        self.failed = {}
        self.db = f"evoltrixa_qa_{secrets.token_hex(4)}"
        self.ai_key = secrets.token_hex(32)
        self.jwt_key = secrets.token_hex(32)
        self.file_key = secrets.token_hex(32)
        self.ai_port = free_port()
        self.api_port = free_port()

    def once(self, name, make):
        if name in self.failed:
            raise Skip(self.failed[name])
        try:
            return make()
        except Skip as e:
            self.failed[name] = str(e)
            raise

    def ai(self):
        def make():
            if self._ai and self._ai.proc.poll() is not None:
                self._ai.start()  # it crashed in an earlier test
            if not self._ai:
                python_modules()
                env = {**os.environ, "OSV_DISABLED": "1", "AI_SERVICE_KEY": self.ai_key, "GITHUB_TOKEN": "", "RESUME_LLM_MODEL": "", "GITHUB_LLM_MODEL": ""}
                self._ai = Server([sys.executable, "-m", "uvicorn", "app.main:app", "--port", str(self.ai_port), "--log-level", "warning"], AI, env, self.ai_port, "/health").start()
            return self._ai
        return self.once("ai", make)

    def node_env(self):
        return {**os.environ, "MONGODB_URI": f"mongodb://127.0.0.1:27017/{self.db}", "JWT_SECRET": self.jwt_key, "FILE_ENCRYPTION_KEY": self.file_key, "PORT": str(self.api_port),
                "AI_SERVICE_URL": f"http://127.0.0.1:{self.ai_port}", "AI_SERVICE_KEY": self.ai_key, "TRUST_PROXY": "0", "CLAMAV_ENABLED": "true", "CLAMAV_REQUIRED": "true", "CLAMAV_HOST": "127.0.0.1", "CLAMAV_PORT": "3310", "FRONTEND_URL": "http://localhost:5173",
                "NODE_ENV": "development", "SMTP_HOST": "", "SMTP_USER": "", "SMTP_PASS": "", "GOOGLE_CLIENT_ID": "", "GOOGLE_CLIENT_SECRET": ""}

    def tsx(self):
        cli = BACKEND / "node_modules" / "tsx" / "dist" / "cli.mjs"
        if not shutil.which("node") or not cli.exists():
            raise Skip("Node.js or backend/node_modules is missing (run start.bat once)")
        return [shutil.which("node"), str(cli)]

    def api(self, fresh=False):
        """fresh=True isolates counters between independent scenarios in the QA database."""
        def make():
            tsx = self.tsx()
            with socket.socket() as s:
                if s.connect_ex(("127.0.0.1", 27017)):
                    raise Skip("MongoDB is not listening on 127.0.0.1:27017")
            self.ai()
            if not self._api:
                env = self.node_env()
                code, out = run([*tsx, "src/scripts/setup.ts"], BACKEND, 120, env)
                if code:
                    raise Skip("could not prepare the QA database: " + tail(out))
                self._api = Server([*tsx, "src/server.ts"], BACKEND, env, self.api_port, "/api/health")
                if fresh:
                    self.reset_limits()
                self._api.start()
            elif fresh or self._api.proc.poll() is not None:
                self._api.stop()
                if fresh:
                    self.reset_limits()
                self._api.start()
            return self._api
        return self.once("api", make)

    def reset_limits(self, include_accounts=True):
        # Use the actual Mongoose models, not guessed collection names.
        # Only the disposable QA database may be modified.
        need(re.fullmatch(r"evoltrixa_qa_[a-f0-9]{8}", self.db), "invalid QA database")
        js = """const m=require('mongoose');
const {RateLimitCounter,LoginAttempt}=require('./src/models');
(async()=>{
const n=process.env.QA_RESET_DB;
if(!/^evoltrixa_qa_[a-f0-9]{8}$/.test(n||''))throw Error('invalid QA database');
await m.connect('mongodb://127.0.0.1:27017/'+n);
try {
const models=[RateLimitCounter];
if(process.env.QA_RESET_ACCOUNTS==='1')models.push(LoginAttempt);
for(const model of models){
if(model.db.name!==n)throw Error('wrong database');
await model.deleteMany({});
if(await model.countDocuments({})!==0)throw Error('counter reset failed');
}
} finally {await m.disconnect();}
})().catch(e=>{console.error(e.message);process.exitCode=1})"""
        env = {**self.node_env(), "QA_RESET_DB": self.db,
               "QA_RESET_ACCOUNTS": "1" if include_accounts else "0"}
        code, out = run([*self.tsx(), "-e", js], BACKEND, 30, env)
        need(code == 0, "could not isolate QA rate limit counters: " + tail(out, 5))

    def verification_token(self, start):
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            found = re.search(r"/verify-email[#?]token=([\w-]+)", "".join(self._api.log[start:]))
            if found:
                return found[1]
            time.sleep(.05)
        raise AssertionError("verification link missing from isolated backend console")

    def client(self):
        return Client(self.api().url + "/api")

    def register(self):
        c = self.client()
        email = f"qa_{secrets.token_hex(6)}@example.com"
        password = "Qa" + secrets.token_hex(6) + "9x"
        start = len(self._api.log)
        r = c.call("POST", "/auth/register", {"fullName": "Qa Tester", "email": email, "password": password, "confirmPassword": password, "acceptTerms": True})
        need(r.status == 201, f"could not create a test user: {r}")
        need(r.json().get("verificationRequired") is True and not c.cookies, "signup bypassed verification")
        c.email, c.password = email, password
        return c, self.verification_token(start)

    def user(self):
        c, token = self.register()
        expect(c.call("POST", "/auth/verify-email", {"token": token}), 200)
        expect(c.call("POST", "/auth/login", {"email": c.email, "password": c.password}), 200)
        need(bool(c.cookies), "verified login did not issue cookies")
        return c

    def close(self):
        for s in (self._web, self._api, self._ai):
            if s:
                s.stop()
        if self._api:  # remove uploaded files recorded in the QA database, then drop only that database
            js = """const m=require('mongoose'),fs=require('fs'),p=require('path');(async()=>{const n=process.argv[1];if(!/^evoltrixa_qa_/.test(n))return;
await m.connect('mongodb://127.0.0.1:27017/'+n);const d=m.connection.db;
for(const [c,f,dir] of [['resumes','storedFile','resumes'],['profiles','pictureFile','pictures']])
for(const x of await d.collection(c).find().toArray())if(x[f])fs.rmSync(p.join('storage',dir,p.basename(x[f])),{force:true});
await d.dropDatabase();await m.disconnect()})()"""
            try:
                code, out = run(["node", "-e", js, self.db], BACKEND, 60)
                if code:
                    print(f"WARNING: could not remove QA database {self.db}: {tail(out, 3)}")
            except Exception as e:
                print(f"WARNING: cleanup of {self.db} failed: {e}")


W = World()


def python_modules():
    try:
        import docx, pdfplumber, pydantic, reportlab, starlette, uvicorn, sklearn  # noqa: F401
    except ImportError as e:
        raise Skip(f"Python package missing: {e.name} (run start.bat once so ai-service/.venv is created)")
    if str(AI) not in sys.path:
        sys.path.insert(0, str(AI))


def sources(*folders, ext=(".ts", ".tsx", ".py", ".js", ".mjs")):
    for folder in folders:
        for path in Path(folder).rglob("*"):
            if path.suffix in ext and not {"node_modules", ".venv", "dist", "__pycache__", "report"} & set(path.parts):
                yield path, path.read_text("utf-8", "replace")


# ---------------------------------------------------------------- environment
@check("ENV-01", "env", "high", "Node.js 20 or newer", "node --version >= 20", "Install the current Node.js LTS.")
def _():
    code, out = run(["node", "--version"], timeout=20)
    need(code == 0 and int(re.search(r"\d+", out)[0]) >= 20, out)
    return out.strip()


@check("ENV-02", "env", "high", "Python packages for the AI service", "all imports succeed", "pip install -r ai-service/requirements.txt")
def _():
    python_modules()
    return f"Python {platform.python_version()} at {sys.executable}"


@check("ENV-03", "env", "medium", "MongoDB is reachable", "TCP 127.0.0.1:27017 accepts connections", "Start the MongoDB service.")
def _():
    with socket.socket() as s:
        s.settimeout(2)
        if s.connect_ex(("127.0.0.1", 27017)):
            raise Skip("nothing is listening on 27017; database tests will be skipped")
    return "listening"


@check("ENV-04", "env", "medium", "Secrets are strong and ignored by git", ".env in .gitignore; JWT_SECRET of 32+ characters", "Run npm run env:init; keep .env out of git.")
def _():
    need(re.search(r"(?m)^\.env$", (ROOT / ".gitignore").read_text()), ".gitignore does not exclude .env")
    env = BACKEND / ".env"
    if not env.exists():
        raise Skip("backend/.env does not exist yet")
    secret = re.search(r"(?m)^JWT_SECRET=(.*)$", env.read_text())
    need(secret and len(secret[1].strip()) >= 32 and len(set(secret[1])) > 10, "JWT_SECRET is missing, short or repetitive")
    return "present (value not printed)"


# ---------------------------------------------------------------- existing suites
def npm_script(folder, script, timeout=600):
    if not (folder / "node_modules").exists():
        raise Skip(f"{folder.name}/node_modules is missing")
    code, out = run(["npm", "run", script] if script != "test" else ["npm", "test"], folder, timeout)
    need(code == 0, tail(out, 30))
    return tail(out, 8)


@check("SUITE-01", "suite", "high", "AI service unit tests", "pytest exits 0", "Fix the failing tests.", slow=True)
def _():
    python_modules()
    code, out = run([sys.executable, "-m", "pytest", "-q", "-p", "no:cacheprovider"], AI, 600)
    if "No module named pytest" in out:
        raise Skip("pytest is not installed")
    need(code == 0, tail(out, 30))
    return tail(out, 3)


@check("SUITE-02", "suite", "high", "Backend type check and build", "npm run build exits 0", "Fix the TypeScript errors.", slow=True)
def _(): return npm_script(BACKEND, "build")


@check("SUITE-03", "suite", "high", "Backend tests", "npm test exits 0", "Fix the failing tests.", slow=True)
def _():
    with socket.socket() as s:
        if s.connect_ex(("127.0.0.1", 27017)):
            raise Skip("MongoDB is not running")
    before = {p.name for p in (BACKEND / "storage").rglob("*") if p.is_file()}
    out = npm_script(BACKEND, "test")
    left = {p.name for p in (BACKEND / "storage").rglob("*") if p.is_file()} - before
    if left:
        raise Warn(f"tests pass but leave {len(left)} file(s) behind in backend/storage (tests share the real upload folder)\n{out}")
    return out


@check("SUITE-04", "suite", "high", "Frontend type check and build", "npm run build exits 0", "Fix the TypeScript or Vite errors.", slow=True)
def _(): return npm_script(FRONTEND, "build")


@check("SUITE-05", "suite", "medium", "Frontend automated tests", "test files exist and npm test exits 0", "Fix component and flow tests.", slow=True)
def _():
    found = list((FRONTEND / "src").rglob("*.test.ts*"))
    if not found:
        raise Warn("no frontend tests exist; UI regressions are only caught by hand")
    return f"{len(found)} test files\n" + npm_script(FRONTEND, "test")


def npm_audit(folder):
    if ARGS.offline:
        raise Skip("--offline")
    if not (folder / "package-lock.json").exists():
        raise Skip("no package-lock.json")
    _, out = run(["npm", "audit", "--json"], folder, 120)
    try:
        counts = json.loads(out[out.index("{"):])["metadata"]["vulnerabilities"]
    except (ValueError, KeyError):
        raise Skip("npm audit gave no result (offline?): " + tail(out, 3))
    METRICS[f"npm_audit_{folder.name}"] = counts
    need(not counts.get("critical") and not counts.get("high"), f"{counts}. Run npm audit in {folder.name}.")
    if counts.get("moderate") or counts.get("low"):
        raise Warn(str(counts))
    return str(counts)


@check("SUITE-06", "suite", "high", "Backend dependencies have no high advisories", "npm audit: 0 high, 0 critical", "npm audit fix, then retest.", slow=True)
def _(): return npm_audit(BACKEND)


@check("SUITE-07", "suite", "high", "Frontend dependencies have no high advisories", "npm audit: 0 high, 0 critical", "Upgrade the listed packages.", slow=True)
def _(): return npm_audit(FRONTEND)


# ---------------------------------------------------------------- labelled data (fictional)
# Benchmark v2: hand-labelled, frozen before evaluation. Do not train on these names.
# Some technologies span multiple domains; labels reflect their primary use here.
DOMAIN_SET_V2 = {
    "Programming Languages": "Ada, Racket, Crystal language, D language, Smalltalk, Scheme, Elm language, Standard ML, Tcl, AWK, Idris, Mercury language",
    "Web Development": "Phoenix framework, Preact, Lit web components, Alpine.js, SolidJS, Qwik, Hono framework, ElysiaJS, StimulusJS, Wicket framework, Play web framework, Web component development",
    "Databases": "DuckDB, Firebird database, ArangoDB, RavenDB, TiDB, SurrealDB, OrientDB, Percona Server, YugabyteDB, Apache Derby, Columnar databases, Database replication",
    "AI and Machine Learning": "Contrastive learning, Diffusion models, Semantic segmentation, Image classification, Speech recognition, Model distillation, Gradient descent optimization, Bayesian neural networks, Few shot learning, Multi agent reinforcement learning, Model quantization, Gaussian mixture models",
    "Data Analytics": "Cohort analysis, Funnel analytics, A/B test analysis, Exploratory statistical analysis, Dimensional modeling, Data profiling, Apache Pig, Pentaho BI, Domo analytics, Sisense, KNIME analytics, Data quality reporting",
    "Cloud and DevOps": "OpenTofu, Crossplane, FluxCD, Tekton pipelines, Buildkite, OpenShift, Nomad orchestration, Podman, Cloud cost optimization, Container image management, Cloud infrastructure provisioning, Continuous delivery pipelines",
    "Core Computer Science": "Automata theory, Graph traversal algorithms, Deadlock prevention, Virtual memory management, Cache coherence, Binary search trees, Computational complexity analysis, Compiler optimization, Process scheduling, Software architecture patterns, Recursion, Unit testing",
    "Tools and Platforms": "Kate editor, Geany IDE, DBeaver client, Fork git client, SourceTree, Mercurial, Fossil version control, JetBrains Rider, CodeLite, Emacs, Vim editor, Team collaboration software",
    "Mobile Development": "Android ViewBinding, Android Room persistence, iOS UIKit, Android WorkManager, iOS Core Data, Android app localization, Android activity lifecycle, iOS application testing, Android navigation component, Mobile app performance optimization, iOS TestFlight, Mobile app accessibility",
    "Security and Networking": "Suricata IDS, Snort IDS, YARA rules, Network traffic analysis, Security incident response planning, TLS certificate management, Network packet analysis, Security hardening, Endpoint detection and response, IP subnetting, BGP routing, Security risk assessment",
    "Embedded and IoT": "Zephyr RTOS, FreeRTOS, LoRaWAN, Modbus protocol, PIC microcontroller programming, MicroPython firmware, Embedded device drivers, Real time embedded systems, Sensor calibration, ARM assembly firmware, Embedded Linux board support, IoT device provisioning",
    "Design": "Inkscape, GIMP, Penpot, Axure RP, Balsamiq, Krita, Adobe InDesign, Usability design, Information architecture design, Visual hierarchy, Interface prototyping, Accessible interaction design",
    "Business and Management": "Supply chain management, Procurement planning, Business process mapping, Financial forecasting, Cost accounting, Sales pipeline management, Brand strategy, Product pricing, Inventory management, Business continuity planning, Portfolio management, Customer acquisition strategy",
    "Soft Skills": "Patience, Resilience, Emotional intelligence, Assertiveness, Giving constructive feedback, Dependability, Accountability, Curiosity, Tact, Self discipline, Stress management, Cross cultural communication",
}

UNKNOWN_SKILLS_V2 = (
    "zzqxv", "qrmzpt", "vbnxqj", "plmxzv", "qzxkvr", "tqzvnm",
    "mivorpex", "zunqelix", "bravonqet", "xelvurniq", "qumzepto", "norbixul",
)



# Frozen v3 holdout, authored after training was frozen. Do not train on these names.
DOMAIN_SET = {'Programming Languages': 'ALGOL, Modula-2, Oberon, BASIC, QBasic, Nimrod language, Haxe, Dylan, Fantom, J '
                          'programming language, APL, Red language, Io language, Squirrel language, Vala, Nix '
                          'expression language',
 'Web Development': 'CakePHP, Symfony, CodeIgniter, Yii framework, Strapi CMS, Drupal, Eleventy, Hugo static site '
                    'generator, SvelteKit, Deno Fresh, Tornado web framework, Zustand state management, browser '
                    'cookies, web push notifications, HTML forms, CSS selectors',
 'Databases': 'IBM Db2, Informix, Teradata, SingleStore, VoltDB, HSQLDB, Berkeley DB, LevelDB, RocksDB, Apache '
              'Ignite, ClickHouse, SQL window functions, database locking, database sharding, SQL views, database '
              'constraints',
 'AI and Machine Learning': 'Perceptron, Hopfield networks, Boltzmann machines, Q learning, Policy gradient '
                            'methods, Beam search decoding, Tokenization, Word embeddings, Named entity '
                            'recognition, Semantic similarity, Anomaly detection models, Image captioning, Neural '
                            'style transfer, Model pruning, Knowledge distillation, Multi label classification',
 'Data Analytics': 'Apache NiFi, Talend, Informatica PowerCenter, IBM DataStage, Google Looker Studio, Dundas BI, '
                   'Zoho Analytics, SAS Visual Analytics, RFM analysis, Basket analysis, Frequency distributions, '
                   'Descriptive statistics, Data reconciliation, Data lineage tracking, ETL workflows, Analytical '
                   'data marts',
 'Cloud and DevOps': 'AWS CodePipeline, AWS CodeBuild, Azure Pipelines, Google Cloud Build, Google Cloud Run, '
                     'Amazon ECS, Amazon EKS, OpenStack, Cloud Foundry, LXC containers, Kustomize, Istio service '
                     'mesh, Linkerd service mesh, Blue green deployments, Canary deployments, Cloud autoscaling',
 'Core Computer Science': 'AVL trees, Red black trees, B trees, Dijkstra shortest path, Bellman Ford algorithm, '
                          'Topological sorting, Amortized analysis, Pumping lemma, Context free grammars, Lexical '
                          'analysis, Instruction pipelining, CPU interrupts, Page replacement, Semaphore '
                          'synchronization, Race conditions, Formal verification',
 'Tools and Platforms': 'GNU Make, CMake, Meson build system, Bazel build tool, SCons, Ninja build tool, GNU '
                        'debugger, Valgrind, WiX toolset, JupyterLab, Spyder IDE, Eclipse Che, Apache Ant, JFrog '
                        'Artifactory, SonarQube, Redmine',
 'Mobile Development': 'Android RecyclerView, Android LiveData, Android ViewModel, Android DataStore, Android '
                       'intents, Android content providers, Android broadcast receivers, Android app widgets, iOS '
                       'Combine framework, iOS Core Animation, iOS Core Location, iOS WidgetKit, iOS StoreKit, '
                       'iOS MapKit, iOS background tasks, Mobile deep linking',
 'Security and Networking': 'IPsec tunnels, WireGuard VPN, Kerberos authentication, RADIUS authentication, SAML '
                            'federation, Network address translation, OSPF routing, VLAN trunking, Packet '
                            'filtering, Public key cryptography, Security log correlation, Certificate pinning, '
                            'DNSSEC validation, Network access control, Password hashing, Secure socket protocols',
 'Embedded and IoT': 'ARM TrustZone, 8051 microcontroller, MSP430 microcontroller, AVR assembly, RP2040 '
                     'microcontroller, JTAG debugging, SWD debugging, PWM control, ADC interfacing, DAC '
                     'interfacing, I2S audio protocol, One Wire protocol, Zigbee mesh networks, CoAP protocol, '
                     'Embedded bootloaders, Watchdog timers',
 'Design': 'Adobe Animate, Adobe Audition, Adobe Substance Painter, Affinity Photo, Affinity Publisher, SketchUp '
           'modeling, Rhino 3D, Figma component variants, Design tokens, Grid composition, Iconography, Color '
           'palettes, Typeface pairing, Storyboarding, Accessibility contrast design, User journey mapping',
 'Business and Management': 'Break even analysis, Cash flow forecasting, Balance sheet analysis, Working capital '
                            'management, Demand planning, Supplier evaluation, Contract negotiation, Customer '
                            'retention strategy, Competitor analysis, Market positioning, Sales forecasting, '
                            'Business model canvas, Lean operations, OKR planning, Cost benefit analysis, Change '
                            'management',
 'Soft Skills': 'Diplomacy, Humility, Tolerance, Compassion, Honesty, Trustworthiness, Optimism, Self confidence, '
                'Self reflection, Listening attentively, Expressing ideas clearly, Receiving feedback, Building '
                'rapport, Supporting colleagues, Managing emotions, Resolving disagreements'}

UNKNOWN_SKILLS = ('zafqmir', 'qxvotal', 'nexqvub', 'pralxoq', 'jivqzun', 'wexqplim', 'qovzetr', 'vramqix', 'xuqnelo', 'ziptavq', 'krelqox', 'mavzqit')


def persona(skills, *projects):
    from app.schemas.profile import Profile, Project, Skill
    return Profile(full_name="Test Person", skills=[Skill(name=s) for s in skills.split(",")],
                   projects=[Project(name=f"P{i}", description=d, technologies=t.split(",")) for i, (d, t) in enumerate(projects)])


PERSONAS = [
    ("data scientist", "Python,SQL,Pandas,NumPy,Scikit-learn,Statistics,Machine Learning", [("Churn prediction model", "Python,Scikit-learn,Pandas")], {"Data Scientist", "Machine Learning Engineer"}),
    ("deep learning", "Python,PyTorch,TensorFlow,Deep Learning,Computer Vision,OpenCV", [("Image detector", "PyTorch,OpenCV")], {"Computer Vision Engineer", "Machine Learning Engineer", "AI Engineer"}),
    ("front end", "HTML,CSS,JavaScript,TypeScript,React,Git", [("Shop website", "React,TypeScript")], {"Frontend Developer"}),
    ("mern", "JavaScript,React,Node.js,Express,MongoDB,HTML,CSS", [("Social app", "React,Node.js,MongoDB")], {"MERN Stack Developer", "Full Stack Developer"}),
    ("java back end", "Java,Spring Boot,SQL,REST APIs,Git", [("Banking API", "Java,Spring Boot")], {"Java Developer", "Backend Developer"}),
    ("devops", "Linux,Docker,Kubernetes,CI/CD,AWS,Terraform,Git", [("Deployment pipeline", "Docker,Kubernetes,Terraform")], {"DevOps Engineer", "Cloud Engineer", "Site Reliability Engineer", "Cloud Architect"}),
    ("analyst", "Excel,SQL,Power BI,DAX,Data Visualization,Tableau", [("Sales dashboard", "Power BI,DAX")], {"Data Analyst", "Business Intelligence Developer", "Business Analyst"}),
    ("security", "Cybersecurity,Networking,Linux,Penetration Testing", [("Home lab assessment", "Linux")], {"Cybersecurity Analyst", "Security Engineer", "Penetration Tester"}),
    ("android", "Kotlin,Android,Java,Firebase,Git", [("Notes app", "Kotlin,Firebase")], {"Android Developer", "Mobile App Developer"}),
    ("designer", "Figma,UI Design,UX Research,Prototyping,Wireframing", [("App redesign", "Figma")], {"UI/UX Designer"}),
]


def resumes():
    """(layout, file bytes, truth). All people are fictional."""
    import docx
    from reportlab.pdfgen import canvas
    people = [("Meera Kulkarni", "meera.k@example.com", "9812345670", ["Python", "SQL", "Git", "Pandas"], "2026", "Library Tracker"),
              ("Rohan Das", "rohan.das@example.org", "9765432108", ["Java", "Spring Boot", "MySQL", "Docker"], "2027", "Parking Planner"),
              ("Farah Sheikh", "farah.s@example.net", "9898989812", ["JavaScript", "React", "CSS", "HTML"], "2025", "Recipe Finder")]
    for name, mail, phone, skills, year, project in people:
        blocks = [("SUMMARY", [f"Information technology student who built {project}."]),
                  ("EDUCATION", ["B.E. Information Technology", f"Hill View College of Engineering | {year} | CGPA 8.2"]),
                  ("SKILLS", [", ".join(skills)]), ("PROJECTS", [f"{project} | {skills[0]}", "• Built a tool used by 40 students."]),
                  ("CERTIFICATIONS", ["Cloud Basics - Example Academy"])]
        truth = dict(name=name, email=mail, phone=phone, skills=skills, year=year, project=project)
        plain = [name, f"{mail} | {phone}"] + [x for h, body in blocks for x in (h, *body)]
        variants = {"plain": plain,
                    "categorised": [x.replace(", ".join(skills), f"Languages: {skills[0]}, {skills[1]}\nTools: {skills[2]}, {skills[3]}") for x in plain],
                    "synonym headings": [{"SKILLS": "TECHNICAL PROFICIENCIES", "PROJECTS": "SELECTED WORK", "EDUCATION": "ACADEMIC BACKGROUND"}.get(x, x) for x in plain],
                    "pipe separated": [x.replace(", ".join(skills), " | ".join(skills)) for x in plain]}
        for layout, lines in variants.items():
            lines = [y for x in lines for y in x.split("\n")]
            out = io.BytesIO(); c = canvas.Canvas(out); y = 800
            for line in lines:
                c.setFont("Helvetica-Bold" if line.isupper() else "Helvetica", 11); c.drawString(50, y, line); y -= 17
            c.save()
            yield f"pdf/{layout}", out.getvalue(), truth
            d = docx.Document()
            for line in lines:
                d.add_paragraph(line)
            out = io.BytesIO(); d.save(out)
            yield f"docx/{layout}", out.getvalue(), truth
        # two-column PDF: skills in a left sidebar
        out = io.BytesIO(); c = canvas.Canvas(out); c.setFont("Helvetica", 11)
        c.drawString(50, 810, name); c.drawString(50, 793, f"{mail} | {phone}")
        for i, line in enumerate(["SKILLS", *skills]):
            c.drawString(50, 750 - i * 17, line)
        for i, line in enumerate(["EDUCATION", "B.E. Information Technology", f"Hill View College | {year}", "PROJECTS", f"{project} | {skills[0]}", "• Built a tool used by students."]):
            c.drawString(300, 750 - i * 17, line)
        c.save()
        yield "pdf/two column", out.getvalue(), truth


# ---------------------------------------------------------------- model accuracy
@check("ML-01", "ml", "high", "Skill domain classifier: catalogued skills", "accuracy >= 95% on names in the app's own catalogue", "Correct the category mapping.")
def _():
    python_modules()
    from app.shared import domains, taxonomy
    rows = [(n, domains.DOMAINS[domains.CATEGORY[s["category"]]]) for n, s in taxonomy.skills().items() if s["category"] in domains.CATEGORY]
    acc = sum(domains.classify(n)["domain"] == d for n, d in rows) / len(rows)
    METRICS["domain_accuracy_known"] = round(acc, 3)
    need(acc >= 0.95, f"{acc:.1%}")
    return f"{acc:.1%} of {len(rows)} (this is lookup, not learning)"


@check("ML-02", "ml", "medium", "Skill domain classifier: unseen skill names",
       "accuracy >= 60% (WARN 40-60%) on >= 150 unseen names, >= 10 per domain; unknown rejection >= 80%",
       "Improve training on separate development examples; keep this benchmark frozen and use a new independent test set after tuning.")
def _():
    python_modules()
    from app.shared import domains, taxonomy
    normalize = domains.normalize_key
    catalogue = taxonomy.skills()
    seen = {normalize(n) for n in domains.model()[1]} | {
        normalize(a) for n, skill in catalogue.items() for a in [n, *skill["synonyms"]]
    }
    expected_domains = set(domains.DOMAINS) - {"Other"}
    need(set(DOMAIN_SET) == expected_domains, "benchmark domain coverage mismatch")
    candidates = [(n.strip(), d) for d, names in DOMAIN_SET.items() for n in names.split(",")]
    need(len({normalize(n) for n, _ in candidates}) == len(candidates), "duplicate benchmark names")
    def overlaps(name):
        return normalize(name) in seen or normalize(taxonomy.normalize(name)) in seen
    excluded = [n for n, _ in candidates if overlaps(n)]
    rows = [(n, d) for n, d in candidates if not overlaps(n)]
    counts = {d: sum(label == d for _, label in rows) for d in DOMAIN_SET}
    METRICS["domain_benchmark_coverage"] = dict(version=3, candidates=len(candidates), tested=len(rows), excluded=excluded, by_domain=counts)
    need(not excluded and len(rows) >= 150 and min(counts.values()) >= 10,
         f"held-out set contaminated or too small: {len(rows)} samples; per-domain counts {counts}; excluded {excluded}")
    results = []
    for name, expected in rows:
        prediction = domains.classify(name)
        results.append(dict(name=name, expected=expected, predicted=prediction["domain"],
                            method=prediction["method"], confidence=prediction["confidence"]))
    need(not any(r["method"] == "catalogue" for r in results), "catalogue leakage into unseen benchmark")
    def stats(items):
        total = len(items)
        right = sum(r["expected"] == r["predicted"] for r in items)
        unsure = sum(r["predicted"] == "Other" for r in items)
        wrong = total - right - unsure
        return dict(tested=total, accuracy=round(right / total, 3) if total else None,
                    left_as_other=unsure, confidently_wrong=wrong,
                    precision_when_answering=round(right / (right + wrong), 3) if right + wrong else None,
                    coverage=round((right + wrong) / total, 3) if total else None)
    overall = stats(results)
    # Non-rule subset includes low-confidence ML abstentions, not just accepted predictions.
    ml_rows = [r for r in results if r["method"] in ("model", "unknown")]
    rule_rows = [r for r in results if r["method"] == "rule"]
    need(len(ml_rows) >= 100, "too few non-rule samples for meaningful ML evaluation")
    unknown = [domains.classify(n) for n in UNKNOWN_SKILLS]
    need(not any(overlaps(n) for n in UNKNOWN_SKILLS), "unknown-name benchmark overlaps training")
    rejected = sum(r["domain"] == "Other" for r in unknown)
    unknown_rate = rejected / len(unknown)
    METRICS["domain_unseen"] = dict(**overall,
        by_domain={d: stats([r for r in results if r["expected"] == d]) for d in DOMAIN_SET},
        rule_subset=stats(rule_rows), ml_subset=stats(ml_rows),
        unknown_rejection=dict(tested=len(unknown), rejected=rejected, rate=round(unknown_rate, 3), predictions=unknown),
        incorrect=[r for r in results if r["expected"] != r["predicted"]])
    acc = sum(r["expected"] == r["predicted"] for r in results) / len(results)
    evidence = (f"accuracy {acc:.1%} on {len(results)}; {overall['left_as_other']} left as Other; "
                f"{overall['confidently_wrong']} wrong; ML subset {stats(ml_rows)}; "
                f"unknown rejection {rejected}/{len(unknown)}; excluded {len(excluded)} overlaps")
    need(acc >= 0.4 and unknown_rate >= 0.8, evidence)
    if acc < 0.6:
        raise Warn(evidence)
    return evidence


@check("ML-03", "ml", "high", "Resume extraction accuracy", "email/phone/name >= 95%, skill F1 >= 85%, year and project >= 80% over 27 fictional resumes",
       "Inspect the failing layouts in the evidence; add them to the extractor tests.")
def _():
    python_modules()
    from app.modules.resume_extractor.engine import extract
    from app.shared import taxonomy
    scores = {k: [] for k in ("name", "email", "phone", "skill_precision", "skill_recall", "year", "project")}
    layouts = {}
    for layout, data, t in resumes():
        r = extract(data)
        p = r["personal"]
        got = {s["name"].lower() for s in r["skills"]}
        want = {taxonomy.normalize(s).lower() for s in t["skills"]}
        row = dict(name=p["full_name"]["value"] == t["name"], email=p["email"]["value"] == t["email"],
                   phone=re.sub(r"\D", "", p["phone"]["value"]).endswith(t["phone"]),
                   skill_precision=len(got & want) / len(got) if got else 0, skill_recall=len(got & want) / len(want),
                   year=any(t["year"] in str(e.get("graduation_year", "")) for e in r["education"]),
                   project=any(t["project"].lower() in str(x.get("name", "")).lower() for x in r["projects"]))
        for k, v in row.items():
            scores[k].append(float(v))
        layouts.setdefault(layout, []).append(sum(map(float, row.values())) / len(row))
    m = {k: round(statistics.mean(v), 3) for k, v in scores.items()}
    p, rc = m["skill_precision"], m["skill_recall"]
    m["skill_f1"] = round(2 * p * rc / (p + rc), 3) if p + rc else 0
    METRICS["resume_extraction"] = m
    METRICS["resume_extraction_by_layout"] = {k: round(statistics.mean(v), 3) for k, v in layouts.items()}
    weak = {k: v for k, v in METRICS["resume_extraction_by_layout"].items() if v < 0.9}
    evidence = f"{m}; layouts below 90%: {weak or 'none'}"
    need(min(m["name"], m["email"], m["phone"]) >= 0.95 and m["skill_f1"] >= 0.85 and min(m["year"], m["project"]) >= 0.8, evidence)
    return evidence


@check("ML-04", "ml", "high", "Extractor never invents contact details", "absent phone, LinkedIn, GitHub and year stay empty", "Return empty values when text is absent.")
def _():
    python_modules()
    import docx
    from app.modules.resume_extractor.engine import extract
    d = docx.Document()
    for line in ["Nina Roy", "nina@example.com", "SKILLS", "Python", "EDUCATION", "B.Sc Computer Science"]:
        d.add_paragraph(line)
    out = io.BytesIO(); d.save(out)
    r = extract(out.getvalue())
    bad = {k: r["personal"][k]["value"] for k in ("phone", "linkedin", "github", "location") if r["personal"][k]["value"]}
    years = [e.get("graduation_year") for e in r["education"] if e.get("graduation_year")]
    need(not bad and not years and not r["experience"], f"invented: {bad} {years} {r['experience']}")
    return "nothing invented"


@check("ML-05", "ml", "high", "Career ranking on varied personas", "an expected role is first for >= 70% and in the top 3 for >= 90%", "Review weights and role definitions for the failing personas.")
def _():
    python_modules()
    from app.modules.career_discovery.engine import recommend
    first = three = 0
    detail = []
    for name, skills, projects, good in PERSONAS:
        top = [r["role"] for r in recommend(persona(skills, *projects), 3)["recommendations"]]
        first += bool(top) and top[0] in good
        three += bool(good & set(top))
        if not top or top[0] not in good:
            detail.append(f"{name}: got {top}")
    METRICS["career_ranking"] = dict(personas=len(PERSONAS), top1=first / len(PERSONAS), top3=three / len(PERSONAS))
    evidence = f"top-1 {first}/{len(PERSONAS)}, top-3 {three}/{len(PERSONAS)}. {'; '.join(detail)}"
    need(first >= 0.7 * len(PERSONAS) and three >= 0.9 * len(PERSONAS), evidence)
    return evidence


@check("ML-06", "ml", "high", "Skill gap: no false hope", "for every role, a profile with none of its skills scores <= 10%", "Gate coverage on the role's defining skills.")
def _():
    python_modules()
    from app.modules.skill_gap.engine import analyze
    from app.shared import taxonomy
    bad = []
    for role in taxonomy.roles():
        own = {s["skill"] for s in role["skills"]}
        filler = [x for x in ("SEO", "Content Writing", "Communication", "Teamwork") if x not in own]
        if not filler:
            continue
        value = analyze(persona(",".join(filler)), [role["name"]])["roles"][0]["coverage"]
        if value > 10:
            bad.append(f"{role['name']}={value}")
    need(not bad, ", ".join(bad))
    return f"all {len(taxonomy.roles())} roles checked"


@check("ML-07", "ml", "high", "Skill gap: sane mathematics", "all skills at expert level -> >= 95%; adding a skill never lowers; order and letter case do not matter", "Fix the coverage formula.")
def _():
    python_modules()
    from app.modules.skill_gap.engine import analyze
    from app.schemas.profile import Profile, Skill
    from app.shared import taxonomy
    rng, bad = random.Random(7), []
    score = lambda names, role, level=4: analyze(Profile(skills=[Skill(name=n, level=level) for n in names] or [Skill(name="SEO")]), [role])["roles"][0]["coverage"]
    for role in taxonomy.roles():
        names = [s["skill"] for s in role["skills"]]
        full = score(names, role["name"])
        if full < 95:
            bad.append(f"{role['name']} full={full}")
        order, have, last = rng.sample(names, len(names)), [], -1
        for n in order:
            have.append(n)
            now = score(have, role["name"])
            if now + 0.11 < last:
                bad.append(f"{role['name']} dropped after adding {n}")
            last = now
        if score([n.upper() for n in reversed(names)], role["name"]) != full:
            bad.append(f"{role['name']} depends on order/case")
    need(not bad, "; ".join(bad[:8]))
    return "properties hold for every role"


@check("ML-08", "ml", "medium", "Skill gap: unproven self-claims are limited", "a list of skills with no level, project or job scores below 85%", "Reward evidence from projects more than bare claims; say that skills are unverified.")
def _():
    python_modules()
    from app.modules.skill_gap.engine import analyze
    from app.shared import taxonomy
    role = next(r for r in taxonomy.roles() if r["name"] == "Data Scientist")
    names = ",".join(s["skill"] for s in role["skills"])
    claimed = analyze(persona(names), [role["name"]])["roles"][0]["coverage"]
    METRICS["keyword_stuffing_score"] = claimed
    if claimed >= 85:
        raise Warn(f"copying the role's keywords gives {claimed}%")
    return f"keyword-only profile scores {claimed}%"


def fake_repo(files, readme="# Demo\nInstall and usage notes. " * 12):
    b64 = lambda s: {"content": base64.b64encode(s.encode()).decode()}
    def fetch(path):
        path = urllib.request.unquote(path)
        if path.endswith("/languages"): return {"Python": 1000, "JavaScript": 800}
        if path.endswith("/readme"): return b64(readme)
        if "/git/trees/" in path: return {"tree": [{"type": "blob", "path": p, "size": len(t)} for p, t in files.items()]}
        if "/commits" in path: return [{"commit": {"author": {"date": "2026-01-02T00:00:00Z", "name": "a"}}}]
        if "/contents/" in path: return b64(files[path.split("/contents/", 1)[1]])
        return {"private": False, "default_branch": "main"}
    return fetch


# Planted weaknesses; strings are assembled so that this file does not trip secret scanners.
PLANTED = {
    "hard-coded key": ("src/a.py", "API_" + "KEY = 'q8Zr2LmN5vXc7TbY1pKd'\n"),
    "TLS disabled": ("src/b.py", "import requests\nrequests.get(url, verify=False)\n"),
    "pickle": ("src/c.py", "import pickle\nobj = pickle.loads(data)\n"),
    "eval": ("src/d.py", "def f(x):\n    return eval(x)\n"),
    "yaml load": ("src/e.py", "import yaml\ncfg = yaml.load(stream)\n"),
    "weak hash": ("src/f.py", "import hashlib\nh = hashlib.md5(pw).hexdigest()\n"),
    "python SQL injection": ("src/g.py", "def q(cur, name):\n    cur.execute(f\"SELECT * FROM users WHERE name = '{name}'\")\n"),
    "python shell injection": ("src/h.py", "import subprocess\nsubprocess.run('ping ' + host, shell=True)\n"),
    "js SQL injection": ("web/i.js", "db.query(`SELECT * FROM t WHERE id = ${req.query.id}`);\n"),
    "js TLS disabled": ("web/j.js", "new https.Agent({ rejectUnauthorized: false });\n"),
    "js XSS sink": ("web/k.js", "el.innerHTML = location.hash;\n"),
    "js eval": ("web/l.js", "eval(userInput);\n"),
    "path traversal": ("web/m.js", "fs.readFile('./files/' + req.query.name, cb);\n"),
    "committed .env": (".env", "X=1\n"),
}
CLEAN = {
    "src/ok.py": "import hashlib, subprocess, yaml, os\n\ndef digest(b):\n    return hashlib.sha256(b).hexdigest()\n\ndef run(cur, i):\n    cur.execute('SELECT 1 FROM t WHERE id=%s', (i,))\n    subprocess.run(['ls', '-l'])\n    return yaml.safe_load('a: 1'), os.getenv('API_KEY')\n",
    "web/ok.js": "const token = process.env.TOKEN;\ndb.query('SELECT * FROM t WHERE id = ?', [id]);\nel.textContent = name;\n",
    "src/notes.py": "# never call eval(x) or use verify=False\nMESSAGE = 'password reset email sent'\n",
}


def evaluate_repo(files):
    python_modules()
    from app.modules.github_evaluator.engine import evaluate
    os.environ["GITHUB_TOKEN"] = "x"  # larger file budget; the fake fetch makes no request
    try:
        return evaluate("https://github.com/qa/demo", fetch=fake_repo(files), osv=lambda p: [[] for _ in p])
    finally:
        os.environ.pop("GITHUB_TOKEN")


@check("ML-09", "ml", "high", "Repository security detection rate", "detects >= 80% of 14 planted weaknesses", "Add rules, or run a real analyser (Semgrep, Bandit) for the missed kinds.")
def _():
    files = {p: t for p, t in PLANTED.values()}
    report = evaluate_repo(files)
    flagged = {f["file"] for f in report["findings"] if f["kind"] in ("security", "secret")}
    missed = [n for n, (p, _) in PLANTED.items() if p not in flagged]
    rate = 1 - len(missed) / len(PLANTED)
    METRICS["security_detection"] = dict(planted=len(PLANTED), detection_rate=round(rate, 3), missed=missed)
    need(rate >= 0.8, f"{rate:.0%}; missed: {missed}")
    return f"{rate:.0%}; missed: {missed or 'none'}"


@check("ML-10", "ml", "medium", "Repository security false positives", "no security or secret finding in safe code", "Tighten the rule that fired.")
def _():
    report = evaluate_repo(CLEAN)
    wrong = [f"{f['file']}:{f['line']} {f['message']}" for f in report["findings"] if f["kind"] in ("security", "secret")]
    METRICS["security_false_positives"] = len(wrong)
    need(not wrong, "; ".join(wrong))
    return "none"


@check("ML-11", "ml", "high", "Resume tailoring only selects text", "every output sentence, skill and project exists in the input; compact fits one page", "Keep tailoring extractive.")
def _():
    python_modules()
    from app.modules.resume_generator.engine import build, page_count
    from app.modules.resume_generator.tailor import fit, sentences
    p = persona(",".join(f"Skill{i}" for i in range(60)), *[(f"Built part {i}. It served {i * 10} users. We tested it. Docs were written.", "Python") for i in range(12)])
    p.summary = " ".join(f"This is sentence number {i} about my work." for i in range(30))
    for template in ("classic", "modern", "compact"):
        short, _ = fit(p, template, "Data Scientist")
        need(set(sentences(short.summary)) <= set(sentences(p.summary)), f"{template}: summary rewritten")
        need({s.name for s in short.skills} <= {s.name for s in p.skills}, f"{template}: new skill")
        for x in short.projects:
            original = next(o for o in p.projects if o.name == x.name)
            need(set(sentences(x.description)) <= set(sentences(original.description)), f"{template}: project text rewritten")
    pages = page_count(build(p, "compact")[0])
    need(pages == 1, f"compact produced {pages} pages")
    return "extractive; compact is one page"


# ---------------------------------------------------------------- AI service over HTTP
def ai(method, path, data=None, raw=None, timeout=60):
    return Client(W.ai().url).call(method, path, data, raw, headers={"x-service-key": W.ai_key}, timeout=timeout)


SIMPLE = {"profile": {"full_name": "Asha", "skills": [{"name": "Python", "level": 3}, {"name": "SQL"}]}}


@check("AI-01", "ai", "high", "Health endpoint", "200 with status ok, skills and roles", "Check the AI service log.")
def _():
    r = ai("GET", "/health")
    need(r.status == 200 and r.json().get("status") == "ok" and r.json().get("roles", 0) > 0, str(r))
    return r.body.decode()


@check("AI-02", "ai", "high", "Every working endpoint answers", "200 for recommend, gap, categorize, preview and a PDF from generate", "Read the server log for the failing route.")
def _():
    for path, body in [("/career/recommend", SIMPLE), ("/skill-gap/analyze", {**SIMPLE, "roles": ["Data Analyst"]}), ("/skills/categorize", SIMPLE),
                       ("/resume/preview", SIMPLE), ("/resume/generate", SIMPLE)]:
        r = ai("POST", path, body)
        need(r.status == 200, f"{path}: {r}")
    need(r.body.startswith(b"%PDF-"), "generate did not return a PDF")
    return "5 endpoints OK"


@check("AI-03", "ai", "high", "Fuzzing never produces a server error", "300 malformed requests return < 500 and the service survives", "Handle the input that produced the 5xx.")
def _():
    rng = random.Random(1234)
    paths = ["/career/recommend", "/skill-gap/analyze", "/skills/categorize", "/resume/generate", "/resume/preview", "/github/evaluate", "/resume/extract"]
    odd = [None, True, -1, 10**40, "", "A" * 5000, "<script>alert(1)</script>", "${7*7}", "\u0000", "😀" * 50, [], {}, [None], {"a": {"b": []}}, "&<b>unclosed"]
    bad = []
    for i in range(300):
        path = paths[i % len(paths)]
        kind = i % 4
        if path == "/resume/extract" or kind == 0:
            raw = rng.randbytes(rng.randint(0, 2000))
            if i % 3 == 0: raw = b"%PDF-1.7\n" + raw
            if i % 3 == 1: raw = b"PK\x03\x04" + raw
        elif kind == 1:
            raw = ("[" * rng.randint(1, 3000)).encode()
        else:
            profile = {k: rng.choice(odd) for k in rng.sample(["full_name", "skills", "projects", "education", "summary", "interests"], 3)}
            if kind == 3: profile = {"full_name": rng.choice(odd[4:10]), "skills": [{"name": rng.choice(["&<", "😀", "x" * 80])}]}
            body = {"profile": profile, "roles": rng.choice([odd[rng.randrange(len(odd))], ["Data Analyst"]]), "url": rng.choice(odd), "template": rng.choice(["classic", "x", 5])}
            raw = json.dumps(body).encode()
        if path == "/github/evaluate" and b"https://github.com" in raw:
            continue
        r = ai("POST", path, raw=raw, timeout=30)
        if r.status == 0 or r.status >= 500:
            bad.append(f"{path} #{i}: {r}")
    need(ai("GET", "/health").status == 200, "service died")
    need(not bad, f"{len(bad)} failures: " + " | ".join(bad[:5]))
    return "no 5xx"


@check("AI-04", "ai", "high", "Hostile documents are rejected quickly", "zip bomb, fake PDF, oversize and empty files give 4xx within 20s", "Bound decompression, pages and parse time.")
def _():
    bomb = io.BytesIO()
    with zipfile.ZipFile(bomb, "w", zipfile.ZIP_DEFLATED) as z:
        z.writestr("word/document.xml", b"0" * (60 * 1024 * 1024))
    cases = {"zip bomb": bomb.getvalue(), "fake pdf": b"%PDF-1.7 garbage", "empty": b"", "text": b"hello", "oversize": b"%PDF-" + b"0" * (6 * 1024 * 1024)}
    for name, data in cases.items():
        r = ai("POST", "/resume/extract", raw=data, timeout=20)
        if name == "oversize" and r.status == 0:
            continue  # connection closed while still uploading
        need(400 <= r.status < 500, f"{name}: {r}")
    return "all rejected"


@check("AI-05", "ai", "high", "Only real github.com repository URLs are fetched (SSRF)", "lookalike, internal, file and credential URLs give 422", "Keep the strict URL pattern.")
def _():
    for u in ["http://github.com/a/b", "https://github.com.evil.test/a/b", "https://evil.test/github.com/a/b", "https://127.0.0.1/a/b", "file:///etc/passwd",
              "https://github.com@127.0.0.1/a/b", "https://github.com/a/..", "https://github.com/a/b/../../x", "https://169.254.169.254/a/b", "https://github.com/a/b?x=1"]:
        r = ai("POST", "/github/evaluate", {"url": u}, timeout=20)
        need(r.status == 422, f"{u}: {r}")
    return "10 URLs refused"


@check("AI-06", "ai", "medium", "AI service requires a shared key", "matching 64-hex keys; missing/wrong key denied; correct key accepted", "Set the same random AI_SERVICE_KEY in ai-service/.env and backend/.env, especially before deployment.")
def _():
    def read(p):
        if not p.exists(): return ""
        matches = re.findall(r"(?m)^AI_SERVICE_KEY=([^\r\n]*)", p.read_text("utf-8-sig"))
        return matches[0].strip().strip("\"'") if len(matches) == 1 else ""
    a, b = read(AI / ".env"), read(BACKEND / ".env")
    need(bool(re.fullmatch(r"[a-fA-F0-9]{64}", a)) and a == b, "missing, invalid or mismatched service keys")
    c = Client(W.ai().url)
    expect(c.call("GET", "/health"), 200)
    for headers in ({}, {"x-service-key": "invalid"}):
        expect(c.call("POST", "/career/recommend", SIMPLE, headers=headers), 401)
    expect(ai("POST", "/career/recommend", SIMPLE), 200)
    return "configuration matches; unauthorized requests denied"


@check("AI-07", "ai", "medium", "Large but valid profile stays responsive", "a 200 KB profile renders in under 15s", "Limit list lengths and description sizes in the schema.")
def _():
    big = {"profile": {"full_name": "A", "projects": [{"name": f"p{i}", "description": "Did a thing with 5 users. " * 40} for i in range(180)]}, "auto_fit": False}
    r = ai("POST", "/resume/preview", big, timeout=60)
    need(r.status and r.status < 500 and r.ms < 15000, f"{r.status} after {r.ms:.0f} ms")
    return f"{r.status} in {r.ms:.0f} ms"


# ---------------------------------------------------------------- backend API
def expect(reply, *codes, what=""):
    need(reply.status in codes, f"{what}: expected {codes}, got {reply}")
    return reply


@check("API-01", "api", "high", "Backend starts and reaches the database", "GET /api/health is 200, database connected", "See the backend log.")
def _():
    W.api(fresh=True)
    r = expect(W.client().call("GET", "/health"), 200)
    return r.body.decode()


@check("API-02", "api", "high", "Signup rules", "weak password, mismatch, bad email, missing terms: 422; duplicate: 409", "Validate on the server.")
def _():
    W.api(fresh=True)
    u = W.user()
    base = {"fullName": "Qa Two", "email": "qa2@example.com", "password": "Goodpass1", "confirmPassword": "Goodpass1", "acceptTerms": True}
    for change in [{"password": "weak", "confirmPassword": "weak"}, {"confirmPassword": "Other1234"}, {"email": "nope"}, {"acceptTerms": False},
                   {"password": "Aa1" + "x" * 90, "confirmPassword": "Aa1" + "x" * 90}]:
        expect(W.client().call("POST", "/auth/register", {**base, **change}), 422, what=str(change)[:60])
    expect(W.client().call("POST", "/auth/register", {**base, "email": u.email.upper()}), 409, what="duplicate in capitals")
    return "rejected correctly"


@check("API-03", "api", "critical", "Login, cookies and logout", "cookies HttpOnly + SameSite=Strict; no token in the body; logout kills the session even if the cookie is replayed", "Fix session handling.")
def _():
    W.api(fresh=True)
    u = W.user()
    c = W.client()
    r = expect(c.call("POST", "/auth/login", {"email": u.email, "password": u.password}), 200)
    need(len(c.set_cookie) >= 2 and all("HttpOnly" in x and "SameSite=Strict" in x for x in c.set_cookie), "authentication cookie security attributes missing")
    need("token" not in r.body.decode().lower() and "password" not in r.body.decode().lower(), "secrets in response body")
    stolen = dict(c.cookies)
    expect(c.call("POST", "/auth/logout"), 204)
    c.cookies = stolen
    expect(c.call("GET", "/auth/me"), 401, what="replayed cookie after logout")
    expect(c.call("POST", "/auth/refresh"), 401, what="replayed refresh after logout")
    return "OK"


@check("API-04", "api", "critical", "Authentication cannot be bypassed", "every private route returns 401 without or with forged tokens", "Put requireAuth on the route.")
def _():
    W.api(fresh=True)
    enc = lambda d: base64.urlsafe_b64encode(json.dumps(d).encode()).decode().rstrip("=")
    forged = f"{enc({'alg': 'none', 'typ': 'JWT'})}.{enc({'sub': 'a' * 24, 'sid': 'x', 'exp': 9999999999})}."
    routes = [("GET", "/auth/me"), ("GET", "/profile"), ("PUT", "/profile"), ("GET", "/profile/completion"), ("GET", "/profile/resumes"), ("GET", "/profile/picture"),
              ("GET", "/profile/skill-groups"), ("GET", "/dashboard/overview"), ("GET", "/dashboard/tasks"), ("POST", "/dashboard/tasks"), ("GET", "/dashboard/activities"),
              ("POST", "/career/recommend"), ("GET", "/career/roles"), ("POST", "/career/preferences"), ("POST", "/skill-gap/analyze"), ("GET", "/skill-gap/history"),
              ("POST", "/github/evaluate"), ("GET", "/github/history"), ("GET", "/github/limit"), ("GET", "/resume/draft"), ("POST", "/resume/generate"), ("POST", "/resume/preview"),
              ("POST", "/profile/resume-extract"), ("POST", "/auth/change-password"), ("GET", "/auth/google/link")]
    open_ = []
    for cookie in ({}, {"access": forged}):
        W.reset_limits()
        for method, path in routes:
            c = W.client(); c.cookies = dict(cookie)
            r = c.call(method, path, {} if method != "GET" else None)
            if r.status != 401:
                open_.append(f"{method} {path} -> {r.status}")
    need(not open_, "; ".join(open_))
    return f"{len(routes)} routes protected"


@check("API-05", "api", "high", "Cross-site requests are refused", "POST with a foreign Origin is 403; CORS does not allow it", "Keep the origin check.")
def _():
    W.api(fresh=True)
    u = W.user()
    r = expect(u.call("POST", "/dashboard/tasks", {"title": "x"}, headers={"origin": "https://evil.test"}), 403)
    need(r.headers.get("access-control-allow-origin") != "https://evil.test", "foreign origin allowed")
    return "refused"


@check("API-06", "api", "high", "NoSQL injection and malformed input", "operator objects and bad JSON give 4xx, never 500 or a login", "Validate types with the schema.")
def _():
    W.api(fresh=True)
    u = W.user()
    for body in [{"email": {"$ne": None}, "password": {"$ne": None}}, {"email": u.email, "password": {"$gt": ""}}, [1], None]:
        expect(W.client().call("POST", "/auth/login", body), 400, 422, what=str(body)[:50])
    expect(W.client().call("POST", "/auth/login", raw=b"{bad", headers={"content-type": "application/json"}), 400, what="bad JSON")
    expect(W.client().call("POST", "/auth/login", raw=b'"' + b"a" * 400_000 + b'"', headers={"content-type": "application/json"}), 413, what="400 KB body")
    for path in ["/github/zzz", "/dashboard/tasks?since=abc", "/github/history?page=-1", "/skill-gap/history?limit=100000"]:
        expect(u.call("GET", path), 404, 422, what=path)
    expect(u.call("PATCH", "/profile", {"userId": "a" * 24, "pictureFile": "../../.env"}), 200, 422)
    need("../" not in u.call("GET", "/profile").body.decode(), "internal file field could be overwritten")
    return "handled"


@check("API-07", "api", "critical", "Users cannot read or change each other's data (IDOR)", "another user gets 404 for tasks, resumes and reports", "Filter every query by userId.")
def _():
    W.api(fresh=True)
    a, b = W.user(), W.user()
    task = expect(a.call("POST", "/dashboard/tasks", {"title": "private"}), 201).json()["item"]["_id"]
    up = expect(a.upload("/profile/resume-upload", "resume", "a.pdf", next(resumes())[1]), 201).json()["resume"]["id"]
    expect(b.call("PATCH", f"/dashboard/tasks/{task}", {"done": True}), 404)
    expect(b.call("DELETE", f"/dashboard/tasks/{task}"), 404)
    expect(b.call("GET", f"/profile/resumes/{up}/file"), 404)
    expect(b.call("POST", "/profile/resume-extract", {"resumeId": up}), 404)
    expect(b.call("DELETE", f"/profile/resumes/{up}"), 404)
    expect(a.call("GET", f"/profile/resumes/{up}/file"), 200)
    return "isolated"


@check("API-08", "api", "high", "Upload filtering", "non-images, executables, oversize files and path-like names are refused or neutralised", "Check content bytes and size; never use the client file name on disk.")
def _():
    W.api(fresh=True)
    u = W.user()
    png = b"\x89PNG\r\n\x1a\n" + b"0" * 20
    expect(u.upload("/profile/picture", "picture", "x.png", b"<svg onload=alert(1)>", "image/png"), 422)
    expect(u.upload("/profile/picture", "picture", "x.png", png + b"0" * (3 * 1024 * 1024)), 413)
    expect(u.upload("/profile/resume-upload", "resume", "x.pdf", b"MZ\x90\x00 program"), 422)
    expect(u.upload("/profile/resume-upload", "resume", "x.pdf", b"%PDF-" + b"0" * (6 * 1024 * 1024)), 413)
    expect(u.upload("/profile/resume-upload", "wrong", "x.pdf", b"%PDF-"), 422)
    r = expect(u.upload("/profile/resume-upload", "resume", "../../../evil.pdf", next(resumes())[1]), 201)
    need("/" not in r.json()["resume"]["originalName"], "path kept in file name")
    expect(u.upload("/profile/picture", "picture", "ok.png", png), 201)
    return "filtered"


@check("API-09", "api", "high", "Full student journey", "profile -> upload -> extract -> recommend -> choose -> analyze -> tasks -> preview -> generate -> dashboard all succeed", "Follow the failing step in the backend and AI logs.")
def _():
    W.api(fresh=True)
    u = W.user()
    profile = {"headline": "Student", "githubUrl": "https://github.com/qa", "skills": [{"name": "Python", "level": 3}, {"name": "SQL"}],
               "projects": [{"name": "P", "description": "Built a model.", "technologies": ["Pandas"]}], "education": [{"degree": "B.E.", "branch": "IT"}]}
    expect(u.call("PUT", "/profile", profile), 200, what="save profile")
    expect(u.call("GET", "/profile/skill-groups"), 200)
    rid = expect(u.upload("/profile/resume-upload", "resume", "cv.pdf", next(resumes())[1]), 201).json()["resume"]["id"]
    before = u.call("GET", "/profile").json()
    expect(u.call("POST", "/profile/resume-extract", {"resumeId": rid}), 200, what="extract")
    need(u.call("GET", "/profile").json().get("profile", {}).get("skills") == before.get("profile", {}).get("skills"), "extraction changed the profile without approval")
    top = expect(u.call("POST", "/career/recommend"), 200, 201, what="recommend").json()
    need(top, "empty recommendation")
    expect(u.call("POST", "/career/preferences", {"roles": ["Data Analyst"]}), 200, what="choose role")
    expect(u.call("POST", "/skill-gap/analyze"), 200, 201, what="analyze")
    expect(u.call("POST", "/dashboard/tasks", {"title": "revise"}), 201)
    pages = expect(u.call("POST", "/resume/preview", {"template": "compact"}), 200, what="preview").json()
    need(pages.get("pages"), "no preview pages")
    need(expect(u.call("POST", "/resume/generate", {}), 200, what="generate").body.startswith(b"%PDF-"), "not a PDF")
    d = expect(u.call("GET", "/dashboard/overview"), 200).json()
    need(d.get("readiness") and d["resumes"]["generated"] == 1, str(d)[:300])
    return f"journey OK, readiness {d['readiness']['percent']}%"


@check("API-10", "api", "high", "Password reset", "same answer for unknown email; link works once; old sessions end", "Keep tokens hashed, single-use and short-lived.")
def _():
    server = W.api(fresh=True)
    u = W.user()
    if u.call("GET", "/auth/providers").json().get("email"):
        raise Skip("email appears configured; not sending real mail")
    unknown = expect(W.client().call("POST", "/auth/forgot-password", {"email": "nobody_qa@example.com"}), 200)
    start = len(server.log)
    known = expect(W.client().call("POST", "/auth/forgot-password", {"email": u.email}), 200)
    need(unknown.body == known.body, "response reveals whether the account exists")
    time.sleep(1.5)
    found = re.search(r"#token=([\w-]+)", "".join(server.log[start:]))
    need(found, "no reset link appeared in the server output")
    body = {"token": found[1], "password": "Brandnew123", "confirmPassword": "Brandnew123"}
    expect(W.client().call("POST", "/auth/reset-password", body), 204)
    expect(W.client().call("POST", "/auth/reset-password", body), 400, what="second use")
    expect(u.call("GET", "/auth/me"), 401, what="old session")
    expect(W.client().call("POST", "/auth/login", {"email": u.email, "password": "Brandnew123"}), 200)
    return "OK"


@check("API-11", "api", "high", "Google login without credentials fails safely", "no button offered; routes redirect with an error; forged callback gets no cookie", "Check state and configuration.")
def _():
    W.api(fresh=True)
    c = W.client()
    need(c.call("GET", "/auth/providers").json().get("google") is False, "claims Google is available")
    r = c.call("GET", "/auth/google")
    need(r.status == 302 and "google_unavailable" in r.headers.get("location", ""), str(r))
    r = c.call("GET", "/auth/google/callback?code=x&state=y")
    need(r.status == 302 and "access" not in c.cookies, str(r))
    return "safe"


@check("API-12", "api", "critical", "Brute-force protection", "repeated wrong logins reach 429 within 40 attempts", "Rate limit by IP and account.")
def _():
    W.api(fresh=True)
    codes = [W.client().call("POST", "/auth/login", {"email": f"qa_brute_{i}@example.com", "password": "Wrong1234"}).status for i in range(40)]
    need(all(c in (401, 429) for c in codes), f"unexpected login status: {sorted(set(codes))}")
    need(codes[0] == 401, "brute-force scenario started with an exhausted limiter")
    need(429 in codes, f"never limited: {sorted(set(codes))}")
    first_limited = codes.index(429)
    need(all(c == 401 for c in codes[:first_limited]) and all(c == 429 for c in codes[first_limited:]), "inconsistent rate-limit sequence")
    spoof = W.client().call("POST", "/auth/login", {"email": "x@example.com", "password": "Wrong1234"}, headers={"x-forwarded-for": "8.8.8.8"})
    need(spoof.status == 429, "X-Forwarded-For bypasses the limit")
    server = W.api()
    server.stop()
    server.start()
    expect(W.client().call("POST", "/auth/login", {"email": "x@example.com", "password": "Wrong1234"}), 429)
    return f"limited on attempt {codes.index(429) + 1}; persisted across restart"


@check("API-13", "api", "high", "Security headers and error hygiene", "nosniff, CSP present, no X-Powered-By, 404 without stack trace", "Keep helmet; never return stacks.")
def _():
    W.api(fresh=True)
    r = W.client().call("GET", "/nothing-here")
    need(r.status in (401, 404), str(r))
    h = W.client().call("GET", "/health").headers
    need(h.get("x-content-type-options") == "nosniff" and h.get("content-security-policy") and not h.get("x-powered-by"), str(dict(h))[:300])
    need(b"at " not in r.body and b"node_modules" not in r.body, str(r))
    return "OK"


@check("API-14", "api", "high", "AI service outage is handled", "backend answers 502/503 with a message and stays up", "Catch upstream errors.")
def _():
    W.api(fresh=True)
    u = W.user()
    u.call("PUT", "/profile", {"skills": [{"name": "Python"}]})
    W._ai.stop()
    try:
        r = u.call("POST", "/career/recommend", timeout=60)
        need(r.status in (502, 503, 504) and r.json().get("error"), str(r))
        expect(u.call("GET", "/profile"), 200)
    finally:
        W._ai.start()
    return f"HTTP {r.status}"


# ---------------------------------------------------------------- static security
@check("SEC-01", "sec", "critical", "No secrets in source files", "no private keys, tokens or passwords committed", "Remove and rotate the secret.")
def _():
    pattern = re.compile(r"ghp_[A-Za-z0-9]{30,}|github_pat_\w{40,}|AKIA[0-9A-Z]{16}|-----BEGIN [A-Z ]*PRIVATE KEY|GOCSPX-[\w-]{20,}|mongodb(\+srv)?://[^/\s:]+:[^@\s]+@")
    hits = [str(p.relative_to(ROOT)) for p, t in sources(ROOT / "backend", ROOT / "frontend", ROOT / "ai-service", ROOT / "scripts") if pattern.search(t)]
    need(not hits, ", ".join(hits))
    return "none found"


@check("SEC-02", "sec", "high", "Browser code is safe", "no localStorage tokens, dangerouslySetInnerHTML, eval, or direct calls to the AI service", "Remove the construct.")
def _():
    rx = re.compile(r"localStorage\.setItem\([^)]*(token|jwt|password)|dangerouslySetInnerHTML|\beval\(|:8000", re.I)
    hits = [f"{p.relative_to(ROOT)}" for p, t in sources(FRONTEND / "src") if rx.search(t)]
    need(not hits, ", ".join(hits))
    return "clean"


@check("SEC-03", "sec", "high", "Email ownership is verified at signup", "unverified login denied; token works once", "Require email verification.")
def _():
    W.api(fresh=True)
    c, token = W.register()
    credentials = {"email": c.email, "password": c.password}
    expect(c.call("POST", "/auth/login", credentials), 403)
    expect(c.call("POST", "/auth/verify-email", {"token": token}), 200)
    expect(c.call("POST", "/auth/verify-email", {"token": token}), 400)
    expect(c.call("POST", "/auth/login", credentials), 200)
    return "verification enforced"


@check("SEC-04", "sec", "high", "Users can delete their account and data", "authenticated deletion revokes session and removes account", "Remove associated records and files.")
def _():
    W.api(fresh=True)
    c = W.user()
    expect(c.call("DELETE", "/auth/account", {"currentPassword": c.password, "confirmation": "NO"}), 422)
    expect(c.call("DELETE", "/auth/account", {"currentPassword": c.password, "confirmation": "DELETE"}), 204)
    expect(c.call("GET", "/auth/me"), 401)
    expect(c.call("POST", "/auth/login", {"email": c.email, "password": c.password}), 401)
    return "account and session removed; associated-record cleanup covered by backend suite"


@check("SEC-05", "sec", "high", "Files are protected at rest and scanned", "encrypted upload round trip; scanner rejects standard test signature", "Enable encryption and required ClamAV scanning.")
def _():
    W.api(fresh=True)
    c = W.user()
    data = next(resumes())[1]
    rid = expect(c.upload("/profile/resume-upload", "resume", "qa.pdf", data), 201).json()["resume"]["id"]
    need(expect(c.call("GET", f"/profile/resumes/{rid}/file"), 200).body == data, "download differs from upload")
    js = """const m=require('mongoose'),fs=require('fs'),p=require('path');(async()=>{
await m.connect('mongodb://127.0.0.1:27017/'+process.argv[1]);
const r=await m.connection.db.collection('resumes').findOne({_id:new m.Types.ObjectId(process.argv[2])});
if(!r||!r.storedFile)throw Error('missing record');
const b=fs.readFileSync(p.join('storage','resumes',p.basename(r.storedFile)));
if(b.subarray(0,8).toString()!=='EVOLENC1')throw Error('not encrypted');await m.disconnect()})().catch(()=>process.exit(1))"""
    code, _ = run(["node", "-e", js, W.db, rid], BACKEND, 30)
    need(code == 0, "stored resume lacks encrypted header")
    # Direct scanner test uses the exact standard signature, not an invalid PDF.
    js = """(async()=>{const {scanFile}=require('./src/services/malware');
const b=Buffer.from('X5O!P%@AP[4'+String.fromCharCode(92)+'PZX54(P^)7CC)7}$'+'EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*');
try{await scanFile(b)}catch(e){if(e.message.includes('failed the security scan'))return;throw e}throw Error('scanner accepted signature')})().catch(()=>process.exit(1))"""
    code, _ = run([*W.tsx(), "-e", js], BACKEND, 60, W.node_env())
    need(code == 0, "standard antivirus test signature was not rejected")
    return "encrypted round trip and malware rejection"


@check("SEC-06", "sec", "high", "Rate limits survive restarts and multiple servers", "account lockout persists after restart; shared store tests pass in backend suite", "Use a persistent store and account protection.")
def _():
    server = W.api(fresh=True)
    c = W.user()
    for _ in range(4):
        expect(W.client().call("POST", "/auth/login", {"email": c.email, "password": "Wrong1234"}), 401)
    expect(W.client().call("POST", "/auth/login", {"email": c.email, "password": "Wrong1234"}), 401, 429)
    credentials = {"email": c.email, "password": c.password}
    # Isolate account lockout from the IP limiter, retaining login attempts.
    W.reset_limits(include_accounts=False)
    r = expect(W.client().call("POST", "/auth/login", credentials), 429)
    need(r.json().get("error", {}).get("code") == "account_locked", "blocked by something other than account lockout")
    server.stop(); server.start()
    W.reset_limits(include_accounts=False)
    r = expect(W.client().call("POST", "/auth/login", credentials), 429)
    need(r.json().get("error", {}).get("code") == "account_locked", "account lock did not persist")
    return "account lock persisted across restart"


@check("SEC-07", "sec", "medium", "Production configuration", "proxy trust and HTTPS cookies are configured for deployment", "Set trust proxy correctly and serve over HTTPS.")
def _():
    text = "".join(t for _, t in sources(BACKEND / "src"))
    need("secure: env.NODE_ENV" in text, "cookies are never marked Secure")
    need("trust proxy" in text and "TRUST_PROXY" in text, "proxy configuration missing")
    return "configuration present; actual deployment topology and HTTPS not tested"


# ---------------------------------------------------------------- frontend
@check("WEB-01", "web", "high", "Built bundle contains no server secrets", "no server variable names or secret values in frontend/dist", "Only VITE_ variables may reach the browser.")
def _():
    dist = FRONTEND / "dist"
    if not dist.exists():
        raise Skip("frontend/dist does not exist (build first)")
    text = "".join(t for p, t in ((p, p.read_text("utf-8", "replace")) for p in dist.rglob("*.js")))
    hits = [n for n in ("JWT_SECRET", "SMTP_PASS", "GOOGLE_CLIENT_SECRET", "MONGODB_URI", "AI_SERVICE_KEY", "FILE_ENCRYPTION_KEY") if n in text]
    need(not hits, ", ".join(hits))
    size = sum(p.stat().st_size for p in dist.rglob("*") if p.suffix in (".js", ".css")) / 1024
    METRICS["bundle_kb"] = round(size)
    if size > 800:
        raise Warn(f"{size:.0f} KB of JavaScript and CSS; split routes with React.lazy")
    return f"{size:.0f} KB"


@check("WEB-02", "web", "high", "Public pages in a real browser", "no script errors and no sideways scrolling at 320, 375 and 1280 px", "Fix the page named in the evidence.", slow=True)
def _():
    try:
        from playwright.sync_api import sync_playwright
    except ImportError:
        raise Skip("Playwright is not installed (optional: pip install playwright; playwright install chromium)")
    vite = FRONTEND / "node_modules" / "vite" / "bin" / "vite.js"
    if not vite.exists() or not shutil.which("node"):
        raise Skip("frontend/node_modules is missing")
    port = free_port()
    W._web = Server([shutil.which("node"), str(vite), "--port", str(port), "--strictPort", "--host", "127.0.0.1"], FRONTEND, dict(os.environ), port, "/").start()
    def fake(route):  # the browser never reaches a real backend
        path = route.request.url.split("/api", 1)[1]
        body = {"user": None, "canRefresh": False} if "session" in path else {"google": False, "email": False}
        route.fulfill(status=200, content_type="application/json", body=json.dumps(body))
    problems, timings = [], []
    with sync_playwright() as p:
        try:
            browser = p.chromium.launch()
        except Exception as e:
            raise Skip(f"no browser available: {str(e)[:150]}")
        for width in (320, 375, 1280):
            for path in ("/", "/login", "/signup", "/forgot-password", "/reset-password", "/verify-email", "/dashboard", "/no-such-page"):
                page = browser.new_page(viewport={"width": width, "height": 800})
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                page.on("console", lambda m: m.type == "error" and errors.append(m.text))
                page.route(re.compile(r".*/api/.*"), fake)
                start = time.perf_counter()
                page.goto(W._web.url + path, wait_until="networkidle", timeout=60000)
                timings.append((time.perf_counter() - start) * 1000)
                over = page.evaluate("document.documentElement.scrollWidth - innerWidth")
                unlabeled = page.evaluate("[...document.querySelectorAll('input')].filter(i=>!i.labels.length&&!i.ariaLabel).length")
                if errors or over > 1 or unlabeled or not page.inner_text("body").strip():
                    problems.append(f"{path}@{width}: errors={errors[:2]} overflow={over} unlabeled_inputs={unlabeled}")
                page.close()
        browser.close()
    METRICS["dev_page_load_ms_median"] = round(statistics.median(timings))
    need(not problems, " | ".join(problems[:8]))
    return "24 page loads clean (logged-out pages, mocked API)"


# ---------------------------------------------------------------- performance
def load(name, call, total, workers, p95_limit):
    with futures.ThreadPoolExecutor(workers) as pool:
        start = time.perf_counter()
        replies = list(pool.map(lambda _: call(), range(total)))
        seconds = time.perf_counter() - start
    times = sorted(r.ms for r in replies)
    errors = sum(not 200 <= r.status < 300 for r in replies)
    if errors and W._ai and W._ai.proc.poll() is None:
        time.sleep(1)
    crashed = W._ai.proc.poll() if W._ai else None
    m = dict(requests=total, concurrency=workers, p50_ms=round(statistics.median(times)), p95_ms=round(times[int(0.95 * (len(times) - 1))]),
             max_ms=round(times[-1]), per_second=round(total / seconds, 1), errors=errors)
    METRICS.setdefault("performance", {})[name] = m
    need(errors == 0, f"{errors} failed requests{f'; the AI service process exited with code {crashed}' if crashed is not None else ''}: {m}")
    if m["p95_ms"] > p95_limit:
        raise Warn(f"p95 above {p95_limit} ms: {m}")
    return str(m)


def ai_load(name, path, body, total, workers, limit):
    url = W.ai().url
    Client(url).call("POST", path, body, headers={"x-service-key": W.ai_key})  # warm up (the first call trains or loads models)
    return load(name, lambda: Client(url).call("POST", path, body, headers={"x-service-key": W.ai_key}, timeout=120), total, workers, limit)


@check("PERF-00", "perf", "critical", "AI service survives simultaneous resume previews", "10 rounds of 40 previews (8 at once): the process never exits",
       "PDFium is not thread-safe: guard every pypdfium2 call (resume_generator and resume_extractor OCR) with one shared threading.Lock, or render in separate processes.", slow=True)
def _():
    server = W.ai()
    for round_ in range(1, 11):
        with futures.ThreadPoolExecutor(8) as pool:
            replies = list(pool.map(lambda _: Client(server.url).call("POST", "/resume/preview", SIMPLE, headers={"x-service-key": W.ai_key}, timeout=120), range(40)))
        time.sleep(0.5)
        code = server.proc.poll()
        if code is not None:
            METRICS["ai_crash"] = dict(round=round_, exit_code=code)
            server.start()
            raise AssertionError(f"the AI service process DIED in round {round_} with exit code {code} (-11 or 3221225477 means a native memory crash); "
                                 f"{sum(r.status != 200 for r in replies)} of 40 requests were lost. Every user would lose the AI service until it is restarted.")
        bad = [r for r in replies if r.status != 200]
        need(not bad, f"{len(bad)} requests failed: {bad[0] if bad else ''}")
    return "400 concurrent previews, process stayed alive (a race can still be rare)"


@check("PERF-01", "perf", "medium", "Career recommendation under load", "100 requests, 10 at once: no errors, p95 <= 1500 ms", "Cache role vectors; add workers.", slow=True)
def _(): return ai_load("career_recommend", "/career/recommend", SIMPLE, 100, 10, 1500)


@check("PERF-02", "perf", "medium", "Skill gap analysis under load", "200 requests, 20 at once: no errors, p95 <= 1000 ms", "Profile the endpoint.", slow=True)
def _(): return ai_load("skill_gap", "/skill-gap/analyze", {**SIMPLE, "roles": ["Data Analyst", "Data Scientist"]}, 200, 20, 1000)


@check("PERF-03", "perf", "medium", "Resume preview under load", "40 requests, 8 at once: no errors, p95 <= 5000 ms", "Cache previews; render at lower scale.", slow=True)
def _(): return ai_load("resume_preview", "/resume/preview", SIMPLE, 40, 8, 5000)


@check("PERF-04", "perf", "medium", "Resume extraction under load", "40 uploads, 8 at once: no errors, p95 <= 5000 ms", "Queue heavy parsing.", slow=True)
def _():
    url, data = W.ai().url, next(resumes())[1]
    Client(url).call("POST", "/resume/extract", raw=data, headers={"x-service-key": W.ai_key})
    return load("resume_extract", lambda: Client(url).call("POST", "/resume/extract", raw=data, headers={"x-service-key": W.ai_key}, timeout=120), 40, 8, 5000)


@check("PERF-05", "perf", "medium", "Backend reads under load", "300 profile reads, 25 at once: no errors, p95 <= 800 ms", "Add indexes; avoid repeated queries.", slow=True)
def _():
    W.api(fresh=True)
    u = W.user()
    return load("backend_profile_read", lambda: u.call("GET", "/profile"), 300, 25, 800)


# ---------------------------------------------------------------- runner and report
def catalogue():
    lines = ["# Evoltrixa test cases", "", "Generated from qa/audit.py (`python qa/audit.py --list`).", ""]
    for area, label in AREAS.items():
        lines += [f"## {label}", "", "| ID | Severity | Test | Expected result |", "|---|---|---|---|"]
        lines += [f"| {c['id']} | {c['severity']} | {c['title']} | {c['expected'].replace('|', '/')} |" for c in CHECKS if c["area"] == area]
        lines.append("")
    (ROOT / "qa" / "TEST_CASES.md").write_text("\n".join(lines), "utf-8")


def report(results, seconds):
    OUT.mkdir(parents=True, exist_ok=True)
    count = {s: sum(r["status"] == s for r in results) for s in ("PASS", "FAIL", "WARN", "SKIP")}
    ran = count["PASS"] + count["FAIL"] + count["WARN"]
    blockers = [r for r in results if r["status"] == "FAIL" and r["severity"] in ("critical", "high")]
    verdict = ("NOT READY: high or critical tests fail" if blockers else
               "INCOMPLETE: important areas were not executed" if any(r["status"] == "SKIP" and r["severity"] in ("critical", "high") for r in results) else
               "No blocking failures in the executed tests")
    summary = dict(generated=time.strftime("%Y-%m-%d %H:%M"), platform=platform.platform(), seconds=round(seconds), verdict=verdict, executed=ran, **count)
    (OUT / "results.json").write_text(json.dumps(dict(summary=summary, metrics=METRICS, results=results), indent=2), "utf-8")
    order = {"FAIL": 0, "WARN": 1, "SKIP": 2, "PASS": 3}
    ranked = sorted(results, key=lambda r: (order[r["status"]], ["critical", "high", "medium", "low"].index(r["severity"])))
    md = ["# Evoltrixa audit report", "", f"**Verdict: {verdict}**", "",
          f"{summary['generated']} · {count['PASS']} passed, {count['FAIL']} failed, {count['WARN']} warnings, {count['SKIP']} skipped (skipped = not tested)", "",
          "## Findings"]
    for r in ranked:
        if r["status"] != "PASS":
            md += ["", f"### {r['status']} {r['id']} ({r['severity']}): {r['title']}", f"- Expected: {r['expected']}", f"- Evidence: {r['evidence'][:900]}"]
            if r["status"] != "SKIP": md.append(f"- Recommendation: {r['fix']}")
    md += ["", "## Metrics", "```json", json.dumps(METRICS, indent=2), "```", "", "## Limits",
           "- Accuracy figures come from small hand-written fictional datasets; they are indicators, not proof of real-world accuracy.",
           "- Pattern-based security tests are not a penetration test. Real email, Google, GitHub, OSV and local LLMs are not exercised.",
           "- Browser checks cover logged-out pages only."]
    (OUT / "report.md").write_text("\n".join(md), "utf-8")
    e = lambda s: html.escape(str(s))
    colour = {"PASS": "#15803d", "FAIL": "#b91c1c", "WARN": "#b45309", "SKIP": "#64748b"}
    areas = "".join(f"<tr><td>{e(label)}</td>" + "".join(f"<td>{sum(r['area'] == a and r['status'] == s for r in results)}</td>" for s in order) + "</tr>" for a, label in AREAS.items())
    rows = "".join(f"<tr><td><b style='color:{colour[r['status']]}'>{r['status']}</b></td><td>{r['id']}<br><small>{r['severity']}</small></td><td><b>{e(r['title'])}</b><br><small>Expected: {e(r['expected'])}</small>"
                   f"<pre>{e(r['evidence'][:2000])}</pre>{'<small>Fix: ' + e(r['fix']) + '</small>' if r['status'] in ('FAIL', 'WARN') else ''}</td><td>{r['ms']} ms</td></tr>" for r in ranked)
    (OUT / "report.html").write_text(
        "<!doctype html><meta charset=utf-8><meta name=viewport content='width=device-width,initial-scale=1'><title>Evoltrixa audit</title>"
        "<style>body{font:15px system-ui;max-width:1000px;margin:auto;padding:16px;color:#1e293b}table{width:100%;border-collapse:collapse}td,th{border-bottom:1px solid #e2e8f0;padding:8px;text-align:left;vertical-align:top}"
        "pre{white-space:pre-wrap;word-break:break-word;background:#f8fafc;padding:8px;font-size:12px}div.s{overflow-x:auto}</style>"
        f"<h1>Evoltrixa audit</h1><h2>{e(verdict)}</h2><p>{e(summary['generated'])} · {e(summary['platform'])} · {summary['seconds']}s</p>"
        f"<div class=s><table><tr><th>Area</th><th>Fail</th><th>Warn</th><th>Skip</th><th>Pass</th></tr>{areas}</table></div>"
        f"<h2>Metrics</h2><pre>{e(json.dumps(METRICS, indent=2))}</pre><h2>All tests</h2><div class=s><table>{rows}</table></div>", "utf-8")
    return summary, blockers


def main():
    global ARGS
    ap = argparse.ArgumentParser(description="Audit Evoltrixa")
    ap.add_argument("--quick", action="store_true"); ap.add_argument("--offline", action="store_true")
    ap.add_argument("--list", action="store_true"); ap.add_argument("--only", default="")
    ARGS = ap.parse_args()
    if ARGS.list:
        catalogue(); print(f"Wrote qa/TEST_CASES.md ({len(CHECKS)} tests)"); return 0
    # Use the AI service's own environment, where its packages are installed.
    if VENV.exists() and Path(sys.prefix).resolve() != (AI / ".venv").resolve() and not os.getenv("QA_REEXEC"):
        return subprocess.call([str(VENV), __file__, *sys.argv[1:]], env={**os.environ, "QA_REEXEC": "1"})
    for stream in (sys.stdout, sys.stderr):
        stream.reconfigure(errors="replace")
    only = {a.strip() for a in ARGS.only.split(",") if a.strip()}
    results, began = [], time.time()
    try:
        for c in sorted(CHECKS, key=lambda c: list(AREAS).index(c["area"])):
            if only and c["area"] not in only:
                continue
            start = time.perf_counter()
            try:
                if ARGS.quick and c["slow"]:
                    raise Skip("--quick")
                status, evidence = "PASS", c["fn"]() or ""
            except Skip as e:
                status, evidence = "SKIP", str(e)
            except Warn as e:
                status, evidence = "WARN", str(e)
            except AssertionError as e:
                status, evidence = "FAIL", str(e)
            except KeyboardInterrupt:
                raise
            except Exception:
                status, evidence = "FAIL", "the test crashed (application or test fault):\n" + tail(traceback.format_exc(), 8)
            ms = round((time.perf_counter() - start) * 1000)
            results.append({k: c[k] for k in ("id", "area", "severity", "title", "expected", "fix")} | dict(status=status, evidence=str(evidence), ms=ms))
            print(f"{status:4} {c['id']:9} {c['title']}" + ("" if status == "PASS" else f"\n       {str(evidence).strip()[:300]}"), flush=True)
    finally:
        W.close()
    summary, blockers = report(results, time.time() - began)
    print(f"\n{summary['verdict']}\nPASS {summary['PASS']}  FAIL {summary['FAIL']}  WARN {summary['WARN']}  SKIP {summary['SKIP']}\nReport: {OUT / 'report.html'}")
    return 1 if blockers else 0


if __name__ == "__main__":
    sys.exit(main())
