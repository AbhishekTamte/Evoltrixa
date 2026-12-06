"""Regenerates the JSON reference data. Hand-curated project data, not an industry standard."""
import json, pathlib
ROOT = pathlib.Path(__file__).parent / "datasets"
# name | category | type | synonyms(;) | related(;)
S = """
Python|Programming Language|technical|python3|Django;Flask;Pandas
Java|Programming Language|technical|core java|Spring Boot
JavaScript|Programming Language|technical|js;ecmascript;es6|TypeScript;React
TypeScript|Programming Language|technical|ts|JavaScript
C++|Programming Language|technical|cpp|Data Structures and Algorithms
C|Programming Language|technical|c language;c programming|C++
Go|Programming Language|technical|golang|Docker
R|Programming Language|technical|r programming|Statistics
SQL|Database|technical|structured query language|PostgreSQL;MySQL
MySQL|Database|technical|my sql|SQL
PostgreSQL|Database|technical|postgres|SQL
MongoDB|Database|technical|mongo;mongoose|SQL
HTML|Web|technical|html5|CSS
CSS|Web|technical|css3|HTML;Tailwind CSS
Tailwind CSS|Web|technical|tailwind;tailwindcss|CSS
React|Web Framework|technical|react.js;reactjs|JavaScript;Next.js
Next.js|Web Framework|technical|nextjs|React
Angular|Web Framework|technical|angularjs|TypeScript
Node.js|Web Framework|technical|node;nodejs|Express.js;JavaScript
Express.js|Web Framework|technical|express;expressjs|Node.js
Django|Web Framework|technical|django rest framework|Python;Flask
Flask|Web Framework|technical||Python;FastAPI
FastAPI|Web Framework|technical|fast api|Python;Flask
Spring Boot|Web Framework|technical|springboot;spring framework|Java
REST APIs|Web|technical|rest api;restful api;restful apis;rest|Node.js
Git|Tooling|technical|github;gitlab;version control|CI/CD
Linux|Operating System|technical|ubuntu;unix|Shell Scripting
Shell Scripting|Tooling|technical|bash;shell script|Linux
Docker|DevOps|technical|dockerfile;docker compose|Kubernetes
Kubernetes|DevOps|technical|k8s|Docker
CI/CD|DevOps|technical|continuous integration;github actions;jenkins|Git
Terraform|DevOps|technical|infrastructure as code|AWS
AWS|Cloud|technical|amazon web services;ec2;s3;rds;boto3;api gateway;amazon sns|Azure
Azure|Cloud|technical|microsoft azure|AWS
Google Cloud|Cloud|technical|gcp;google cloud platform|AWS
Computer Networking|Systems|technical|networking;tcp/ip|Network Security
Network Security|Security|technical|firewalls|Computer Networking
Cybersecurity Fundamentals|Security|technical|cyber security;cybersecurity;information security|Network Security
Penetration Testing|Security|technical|pentesting;ethical hacking|Network Security
SIEM|Security|technical|splunk|Cybersecurity Fundamentals
Statistics|Mathematics|technical|statistical analysis;probability|Machine Learning
Linear Algebra|Mathematics|technical||Machine Learning
Excel|Analytics|technical|ms excel;microsoft excel|Data Visualization
Power BI|Analytics|technical|powerbi|Data Visualization;Tableau
Tableau|Analytics|technical||Power BI
Data Visualization|Analytics|technical|matplotlib;seaborn;plotly|Power BI
Pandas|Data Library|technical||NumPy;Python
NumPy|Data Library|technical||Pandas
Data Cleaning|Analytics|technical|data wrangling;data preprocessing|Pandas
Machine Learning|AI|technical|regression;classification;model evaluation;smote;supervised learning;predictive modeling|Scikit-learn;Statistics
Scikit-learn|AI|technical|sklearn;scikit learn|Machine Learning
Deep Learning|AI|technical|neural networks|TensorFlow;PyTorch
TensorFlow|AI|technical|keras|PyTorch;Deep Learning
PyTorch|AI|technical|torch|TensorFlow;Deep Learning
Natural Language Processing|AI|technical|nlp;spacy;tf-idf;nltk|Large Language Models
Computer Vision|AI|technical|opencv|Deep Learning
Large Language Models|AI|technical|llm;llms;generative ai;langchain|Natural Language Processing
MLOps|AI|technical|mlflow;model deployment|CI/CD
Data Structures and Algorithms|Computer Science|technical|dsa;data structures;algorithms|C++;Java
Object-Oriented Programming|Computer Science|technical|oop;oops;object oriented programming|Java
System Design|Computer Science|technical|software architecture|REST APIs
Software Testing|Quality|technical|unit testing;pytest;jest;junit|CI/CD
Communication|Soft Skill|non-technical|communication skills|Presentation
Teamwork|Soft Skill|non-technical|collaboration;team work|Leadership
Problem Solving|Soft Skill|non-technical|problem-solving|Critical Thinking
Critical Thinking|Soft Skill|non-technical|analytical thinking|Problem Solving
Leadership|Soft Skill|non-technical|team leadership|Teamwork
Presentation|Soft Skill|non-technical|public speaking;presentation skills|Communication
Time Management|Soft Skill|non-technical||Leadership
Exploratory Data Analysis|Analytics|technical|eda|Pandas
Feature Engineering|AI|technical||Machine Learning
XGBoost|AI|technical|lightgbm;gradient boosting|Scikit-learn
DAX|Analytics|technical||Power BI
ETL|Data Engineering|technical|etl pipelines;data pipelines|SQL
Data Warehousing|Data Engineering|technical|data warehouse;snowflake;redshift;bigquery|SQL
Apache Spark|Data Engineering|technical|pyspark;spark|Python
Apache Kafka|Data Engineering|technical|kafka|System Design
Apache Airflow|Data Engineering|technical|airflow|ETL
Redis|Database|technical||MongoDB
Oracle Database|Database|technical|oracle db;pl/sql;oracle|SQL
DynamoDB|Database|technical|dynamo db|MongoDB
Database Administration|Database|technical|dba;database management|SQL
AWS Lambda|Cloud|technical|lambda functions|AWS
Microservices|Web|technical|microservice architecture|System Design
GraphQL|Web|technical||REST APIs
C#|Programming Language|technical|csharp;c sharp|.NET
.NET|Web Framework|technical|dotnet;asp.net|C#
PHP|Programming Language|technical||Laravel
Laravel|Web Framework|technical||PHP
Kotlin|Mobile|technical||Java;Android Development
Swift|Mobile|technical|swiftui|iOS Development
Android Development|Mobile|technical|android;android studio|Kotlin;Java
iOS Development|Mobile|technical|ios app development|Swift
Flutter|Mobile|technical||Dart
Dart|Programming Language|technical||Flutter
React Native|Mobile|technical||React
Figma|Design|technical||UI Design
UI Design|Design|technical|user interface design|Figma
UX Research|Design|technical|user research;usability testing|UI Design
Wireframing and Prototyping|Design|technical|wireframing;prototyping|Figma
Selenium|Quality|technical||Test Automation
Test Automation|Quality|technical|automation testing;cypress;playwright|Software Testing
Manual Testing|Quality|technical|test case design|Software Testing
Monitoring and Observability|DevOps|technical|prometheus;grafana;observability|Linux
Windows Server Administration|Systems|technical|active directory;windows server|Linux
Cryptography|Security|technical|encryption|Network Security
Application Security|Security|technical|owasp;appsec|Cybersecurity Fundamentals
Blockchain|Blockchain|technical|web3|Solidity
Solidity|Blockchain|technical|smart contracts|Blockchain
Unity|Game Development|technical|unity3d;unity engine|C#
Unreal Engine|Game Development|technical|unreal|C++
Embedded C|Embedded|technical|embedded systems programming|C
Microcontrollers|Embedded|technical|arduino;stm32;esp32;raspberry pi|Embedded C
RTOS|Embedded|technical|freertos;real-time operating systems|Embedded C
IoT|Embedded|technical|internet of things;mqtt|Microcontrollers
Requirements Analysis|Business|technical|requirement gathering;business requirements|Communication
Agile|Business|technical|scrum;agile methodology;jira|Project Management
Project Management|Business|non-technical|project planning|Leadership
Product Management|Business|non-technical|product strategy;product roadmap|Project Management
Technical Writing|Writing|non-technical|api documentation|Communication
Streamlit|Web Framework|technical||Python
Jupyter Notebook|Tooling|technical|jupyter;google colab|Python
VS Code|Tooling|technical|visual studio code;vscode|Git
SEO|Marketing|technical|search engine optimization|Digital Marketing
Digital Marketing|Marketing|technical|google analytics;social media marketing|SEO
"""
skills = []
for line in S.strip().splitlines():
    n, cat, typ, syn, rel = line.split("|")
    skills.append({"name": n, "category": cat, "type": typ,
        "synonyms": [x for x in syn.split(";") if x], "related": [x for x in rel.split(";") if x],
        "description": f"{n} ({cat.lower()} skill)."})
# name: description | required skill:importance(1-5):level(1-4) | preferred | education keywords | projects | related
R = {
"Data Analyst": ("Turns business data into reports, dashboards and decisions.", "SQL:5:3,Excel:4:3,Data Visualization:4:3,Statistics:4:2,Data Cleaning:3:2,Communication:3:3", "Python,Power BI,Tableau,Pandas", "computer,statistics,mathematics,economics,data,commerce", ["Sales dashboard","Exploratory data analysis"], ["Data Scientist"]),
"Data Scientist": ("Builds statistical and machine learning models to answer questions with data.", "Python:5:3,Statistics:5:3,Machine Learning:5:3,SQL:4:2,Pandas:4:3,Scikit-learn:4:2,Data Visualization:3:2", "Deep Learning,Linear Algebra,Communication,NumPy", "computer,statistics,mathematics,data,physics", ["Prediction model","Customer segmentation"], ["Data Analyst","Machine Learning Engineer"]),
"Machine Learning Engineer": ("Takes machine learning models into reliable production systems.", "Python:5:3,Machine Learning:5:3,Deep Learning:4:2,Scikit-learn:3:3,Git:3:2,MLOps:3:2,Data Structures and Algorithms:3:2", "PyTorch,TensorFlow,Docker,AWS,FastAPI", "computer,mathematics,data,electronics,artificial intelligence", ["Model serving API","Recommendation system"], ["Data Scientist","AI Engineer"]),
"AI Engineer": ("Builds applications on top of modern AI models.", "Python:5:3,Deep Learning:4:2,Natural Language Processing:4:2,Large Language Models:4:2,REST APIs:3:2,Git:3:2", "PyTorch,Computer Vision,Docker,FastAPI,MLOps", "computer,artificial intelligence,data,electronics", ["Document question answering","Chat assistant"], ["Machine Learning Engineer"]),
"Python Developer": ("Develops applications, services and automation in Python.", "Python:5:3,Object-Oriented Programming:4:3,Git:4:2,SQL:3:2,REST APIs:4:2,Software Testing:3:2", "Django,Flask,FastAPI,Docker,Linux", "computer,information technology", ["Automation tool","Web API"], ["Backend Developer"]),
"Backend Developer": ("Designs the server-side logic, APIs and data storage of applications.", "REST APIs:5:3,SQL:4:3,Git:4:2,Data Structures and Algorithms:3:2,Node.js:3:2,System Design:3:2", "Java,Python,Express.js,Spring Boot,MongoDB,PostgreSQL,Docker", "computer,information technology,software", ["Authentication service","Inventory API"], ["Full Stack Developer","Python Developer"]),
"Full Stack Developer": ("Builds both the user interface and the server side of web applications.", "JavaScript:5:3,HTML:4:3,CSS:4:3,React:4:3,Node.js:4:3,REST APIs:4:2,SQL:3:2,Git:4:2", "TypeScript,MongoDB,Express.js,Docker,Next.js", "computer,information technology,software", ["E-commerce app","Social platform"], ["Frontend Developer","Backend Developer"]),
"Frontend Developer": ("Builds accessible, responsive web interfaces.", "JavaScript:5:3,HTML:5:3,CSS:5:3,React:4:3,Git:3:2", "TypeScript,Tailwind CSS,Next.js,REST APIs,Software Testing", "computer,information technology,software,design", ["Portfolio site","Dashboard UI"], ["Full Stack Developer"]),
"Cloud Engineer": ("Designs and operates infrastructure on cloud platforms.", "AWS:5:3,Linux:4:3,Computer Networking:4:2,Docker:3:2,Terraform:3:2", "Azure,Google Cloud,Kubernetes,Python,Shell Scripting", "computer,information technology,electronics", ["Static site on cloud","Infrastructure as code setup"], ["DevOps Engineer"]),
"DevOps Engineer": ("Automates building, releasing and operating software.", "Linux:5:3,Docker:5:3,CI/CD:5:3,Git:4:3,Kubernetes:4:2,Shell Scripting:4:2", "Terraform,AWS,Python,Computer Networking", "computer,information technology,electronics", ["Deployment pipeline","Container orchestration"], ["Cloud Engineer"]),
"Cybersecurity Analyst": ("Monitors, investigates and reduces security risk.", "Cybersecurity Fundamentals:5:3,Network Security:5:3,Computer Networking:4:3,Linux:4:2,Critical Thinking:3:3", "SIEM,Penetration Testing,Python,Shell Scripting", "computer,information technology,security,electronics", ["Home lab monitoring","Vulnerability assessment report"], ["Cloud Engineer"]),
"Software Engineer": ("Designs, builds and maintains software systems.", "Data Structures and Algorithms:5:3,Object-Oriented Programming:4:3,Git:4:2,Problem Solving:4:3,SQL:3:2,Software Testing:3:2", "Java,C++,Python,System Design,REST APIs,Teamwork", "computer,information technology,software,electronics", ["Library system","Command line tool"], ["Backend Developer","Full Stack Developer"]),
}
R['Business Analyst'] = ('Connects business needs with data and technology solutions.', 'Requirements Analysis:5:3,SQL:3:2,Excel:4:3,Communication:5:3,Critical Thinking:4:3', 'Power BI,Tableau,Agile,Presentation', 'business,computer,commerce,management,information technology', ['Requirement specification', 'KPI dashboard'], ['Data Analyst', 'Product Manager'])
R['Business Intelligence Developer'] = ('Builds reporting models and dashboards for decision makers.', 'SQL:5:3,Power BI:5:3,Data Warehousing:4:2,Data Visualization:4:3,DAX:3:2', 'Tableau,ETL,Excel,Python', 'computer,statistics,mathematics,data,information technology', ['BI dashboard', 'Data model'], ['Data Analyst', 'Data Engineer'])
R['Data Engineer'] = ('Builds the pipelines and stores that deliver reliable data.', 'Python:5:3,SQL:5:3,ETL:5:3,Data Warehousing:4:2,Apache Spark:3:2,Git:3:2', 'Apache Airflow,Apache Kafka,AWS,Docker,Linux', 'computer,statistics,mathematics,data,information technology', ['ETL pipeline', 'Streaming ingestion'], ['Data Scientist', 'Backend Developer'])
R['NLP Engineer'] = ('Builds systems that process and understand language.', 'Python:5:3,Natural Language Processing:5:3,Machine Learning:4:3,Deep Learning:4:2', 'Large Language Models,PyTorch,Scikit-learn,FastAPI', 'computer,statistics,mathematics,data,information technology,artificial intelligence', ['Text classifier', 'Semantic search'], ['AI Engineer'])
R['Computer Vision Engineer'] = ('Builds systems that interpret images and video.', 'Python:5:3,Computer Vision:5:3,Deep Learning:5:3,Linear Algebra:3:2', 'PyTorch,TensorFlow,C++,Docker', 'computer,statistics,mathematics,data,information technology,electronics,artificial intelligence', ['Object detection', 'Image classifier'], ['Machine Learning Engineer'])
R['MLOps Engineer'] = ('Operates the lifecycle of machine learning models.', 'MLOps:5:3,Python:4:3,Docker:5:3,CI/CD:4:3,Linux:4:2', 'Kubernetes,AWS,Machine Learning,Monitoring and Observability,Terraform', 'computer,statistics,mathematics,data,information technology', ['Model deployment pipeline'], ['DevOps Engineer', 'Machine Learning Engineer'])
R['Java Developer'] = ('Develops services and applications in Java.', 'Java:5:3,Object-Oriented Programming:5:3,Spring Boot:4:2,SQL:4:2,Git:4:2', 'Microservices,REST APIs,Data Structures and Algorithms,Software Testing', 'computer,information technology,software', ['Banking API', 'Inventory system'], ['Backend Developer'])
R['C++ Developer'] = ('Builds performance-sensitive software in C++.', 'C++:5:3,Data Structures and Algorithms:5:3,Object-Oriented Programming:4:3,Git:3:2', 'Linux,System Design,Software Testing,C', 'computer,information technology,software,electronics', ['Systems utility', 'Game engine component'], ['Software Engineer'])
R['.NET Developer'] = ('Builds applications on the Microsoft .NET platform.', 'C#:5:3,.NET:5:3,SQL:4:2,Object-Oriented Programming:4:3,Git:3:2', 'REST APIs,Azure,Microservices,Software Testing', 'computer,information technology,software', ['Business web application'], ['Backend Developer'])
R['PHP Developer'] = ('Builds server-side web applications in PHP.', 'PHP:5:3,MySQL:4:3,HTML:4:2,CSS:3:2,Git:3:2', 'Laravel,JavaScript,REST APIs,Linux', 'computer,information technology,software', ['Content management site'], ['Full Stack Developer'])
R['MERN Stack Developer'] = ('Builds web applications with MongoDB, Express, React and Node.', 'MongoDB:5:3,Express.js:5:3,React:5:3,Node.js:5:3,JavaScript:5:3', 'TypeScript,REST APIs,Git,Tailwind CSS,Docker', 'computer,information technology,software', ['Full stack web app'], ['Full Stack Developer'])
R['Android Developer'] = ('Builds native Android applications.', 'Android Development:5:3,Kotlin:5:3,Java:3:2,Git:3:2,REST APIs:3:2', 'Object-Oriented Programming,UI Design,Software Testing', 'computer,information technology,software', ['Android app'], ['Mobile App Developer'])
R['iOS Developer'] = ('Builds applications for Apple devices.', 'Swift:5:3,iOS Development:5:3,Git:3:2,REST APIs:3:2', 'UI Design,Object-Oriented Programming,Software Testing', 'computer,information technology,software', ['iOS app'], ['Mobile App Developer'])
R['Mobile App Developer'] = ('Builds cross-platform mobile applications.', 'Flutter:4:3,Dart:3:2,React Native:3:2,REST APIs:4:2,Git:4:2', 'Android Development,iOS Development,UI Design,JavaScript', 'computer,information technology,software', ['Cross-platform app'], ['Android Developer'])
R['UI/UX Designer'] = ('Designs usable and clear digital experiences.', 'Figma:5:3,UI Design:5:3,UX Research:4:2,Wireframing and Prototyping:5:3,Communication:4:3', 'HTML,CSS,Presentation,Problem Solving', 'design,computer,information technology', ['App redesign case study'], ['Frontend Developer'])
R['QA Engineer'] = ('Verifies software quality and finds defects.', 'Software Testing:5:3,Manual Testing:5:3,Agile:3:2,Critical Thinking:4:3', 'Selenium,SQL,Test Automation,Communication', 'computer,information technology,software', ['Test plan', 'Defect report'], ['Automation Test Engineer'])
R['Automation Test Engineer'] = ('Automates testing of software.', 'Test Automation:5:3,Selenium:4:3,Software Testing:5:3,Git:3:2', 'Java,Python,CI/CD,JavaScript', 'computer,information technology,software', ['Automated test suite'], ['QA Engineer'])
R['Database Administrator'] = ('Keeps databases secure, fast and recoverable.', 'Database Administration:5:3,SQL:5:3,Linux:3:2', 'Oracle Database,MySQL,PostgreSQL,MongoDB,Shell Scripting', 'computer,information technology,software', ['Backup and tuning project'], ['Data Engineer'])
R['Network Engineer'] = ('Designs and maintains computer networks.', 'Computer Networking:5:3,Network Security:4:2,Linux:3:2,Problem Solving:3:3', 'Windows Server Administration,Shell Scripting,AWS,Monitoring and Observability', 'electronics,computer,electrical,instrumentation', ['Network lab design'], ['System Administrator'])
R['System Administrator'] = ('Maintains servers, accounts and operating systems.', 'Linux:5:3,Windows Server Administration:4:2,Computer Networking:4:2,Shell Scripting:4:2', 'Monitoring and Observability,Docker,AWS,Network Security', 'electronics,computer,electrical,instrumentation', ['Server automation'], ['DevOps Engineer'])
R['Site Reliability Engineer'] = ('Keeps production services reliable using engineering.', 'Linux:5:3,Monitoring and Observability:5:3,Python:3:2,Kubernetes:4:2,System Design:4:2', 'Go,Terraform,CI/CD,Docker,AWS', 'computer,information technology,software', ['Service monitoring setup'], ['DevOps Engineer'])
R['Cloud Architect'] = ('Designs cloud systems at an organization level; usually a senior role.', 'AWS:5:4,System Design:5:3,Computer Networking:4:3,Microservices:4:3', 'Azure,Google Cloud,Terraform,Kubernetes,Communication', 'computer,information technology,software', ['Reference architecture'], ['Cloud Engineer'])
R['Security Engineer'] = ('Builds security controls into systems.', 'Application Security:5:3,Network Security:4:3,Cryptography:3:2,Python:3:2,Linux:4:2', 'Penetration Testing,SIEM,AWS,Docker', 'computer,information technology,software', ['Security hardening'], ['Cybersecurity Analyst'])
R['Penetration Tester'] = ('Tests authorised systems for security weaknesses.', 'Penetration Testing:5:3,Network Security:4:3,Linux:5:3,Application Security:4:2,Computer Networking:4:3', 'Python,Shell Scripting,Cryptography,Technical Writing', 'computer,information technology,software', ['Lab assessment report'], ['Security Engineer'])
R['Blockchain Developer'] = ('Builds decentralised applications and smart contracts.', 'Blockchain:5:3,Solidity:5:3,JavaScript:4:2,Cryptography:3:2', 'Node.js,React,Go,Software Testing', 'computer,information technology,software', ['Smart contract'], ['Backend Developer'])
R['Game Developer'] = ('Builds interactive games.', 'Unity:4:3,C#:4:3,Object-Oriented Programming:4:3,Problem Solving:3:3', 'Unreal Engine,C++,Linear Algebra,Git', 'computer,information technology,software,game', ['2D or 3D game'], ['C++ Developer'])
R['Embedded Systems Engineer'] = ('Writes software for dedicated hardware.', 'Embedded C:5:3,Microcontrollers:5:3,C:4:3,RTOS:3:2', 'C++,IoT,Linux,Git', 'electronics,computer,electrical,instrumentation', ['Firmware project'], ['IoT Engineer'])
R['IoT Engineer'] = ('Connects devices to software systems.', 'IoT:5:3,Microcontrollers:4:2,Python:3:2,Computer Networking:3:2', 'Embedded C,AWS,Network Security,REST APIs', 'electronics,computer,electrical,instrumentation', ['Sensor monitoring system'], ['Embedded Systems Engineer'])
R['Product Manager'] = ('Decides what to build and why.', 'Product Management:5:3,Communication:5:3,Requirements Analysis:4:3,Leadership:4:3,Agile:3:2', 'UX Research,SQL,Presentation,Excel', 'business,management,computer,information technology', ['Product requirement document'], ['Business Analyst'])
R['Project Manager'] = ('Plans and delivers projects with a team.', 'Project Management:5:3,Agile:4:3,Communication:5:3,Leadership:5:3,Time Management:4:3', 'Presentation,Excel,Teamwork', 'business,management,computer,engineering', ['Project plan'], ['Product Manager'])
R['Technical Writer'] = ('Writes clear documentation for technical products.', 'Technical Writing:5:3,Communication:5:3,Git:2:2', 'HTML,REST APIs,Teamwork,UX Research', 'english,computer,information technology,communication', ['Developer guide'], ['Business Analyst'])
R['Digital Marketing Analyst'] = ('Measures and improves online marketing.', 'Digital Marketing:5:3,SEO:4:3,Excel:3:2,Data Visualization:3:2,Communication:4:3', 'SQL,Presentation,HTML', 'marketing,business,commerce,management', ['Campaign analysis'], ['Business Analyst'])
roles, maps = [], []
cats = {s["name"]: s["category"] for s in skills}
for n, (d, req, pref, edu, proj, rel) in R.items():
    rq = [(a, int(b), int(c)) for a, b, c in (x.split(":") for x in req.split(","))]
    items = [{"skill": a, "kind": "required", "importance": b, "level": c} for a, b, c in rq]
    items += [{"skill": a, "kind": "preferred", "importance": 2, "level": 2} for a in pref.split(",")]
    for i in items: assert i["skill"] in cats, i
    roles.append({"name": n, "description": d, "education": edu.split(","), "projectTypes": proj, "relatedRoles": rel,
                  "relatedCategories": sorted({cats[i["skill"]] for i in items})})
    maps.append({"role": n, "skills": items})
for path, data in [("skills/skills.json", skills), ("career_roles/roles.json", roles), ("career_role_skills/mappings.json", maps)]:
    (ROOT / path).write_text(json.dumps(data, indent=1))
print(len(skills), "skills,", len(roles), "roles")
