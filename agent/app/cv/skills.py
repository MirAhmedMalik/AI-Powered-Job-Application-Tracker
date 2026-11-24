"""Skill names and their spellings. Used for CVs and for job descriptions, so both use the same words."""
import re
from functools import lru_cache

# "Canonical name": "other spellings, comma separated" (the canonical name always counts)
SKILLS: dict[str, str] = {
    # languages
    "JavaScript": "js, es6, ecmascript", "TypeScript": "ts", "Python": "python3", "Java": "", "C++": "cpp", "C#": "c sharp, csharp",
    "PHP": "", "Ruby": "", "Go": "golang", "Rust": "", "Kotlin": "", "Swift": "", "Dart": "", "Scala": "", "R": "", "C": "",
    "MATLAB": "", "Perl": "", "Bash": "shell scripting, shell script", "PowerShell": "", "SQL": "", "HTML": "html5", "CSS": "css3",
    "Solidity": "", "Elixir": "", "Haskell": "", "Assembly": "",
    # frontend
    "React": "react.js, reactjs", "Next.js": "nextjs, next js", "Vue": "vue.js, vuejs", "Nuxt": "nuxt.js, nuxtjs", "Angular": "angularjs, angular.js",
    "Svelte": "sveltekit", "Redux": "redux toolkit, rtk", "Tailwind CSS": "tailwind, tailwindcss", "Bootstrap": "", "Sass": "scss",
    "Material UI": "mui, material-ui", "shadcn/ui": "shadcn", "Radix UI": "", "jQuery": "", "Three.js": "threejs", "D3": "d3.js", "Vite": "", "Webpack": "",
    "React Query": "tanstack query", "Framer Motion": "", "Storybook": "", "Responsive design": "responsive web design", "Accessibility": "a11y, wcag",
    # backend
    "Node.js": "node, nodejs, node js", "Express": "express.js, expressjs", "NestJS": "nest.js", "Django": "", "Flask": "", "FastAPI": "fast api",
    "Spring Boot": "springboot, spring framework", "Laravel": "", "Ruby on Rails": "rails", "ASP.NET": "asp.net core, .net, dotnet, .net core",
    "GraphQL": "", "REST APIs": "rest api, restful api, restful apis, rest, restful", "WebSockets": "websocket, socket.io", "gRPC": "", "Microservices": "microservice",
    "JWT": "json web token, json web tokens", "OAuth": "oauth2", "Mongoose": "", "Prisma": "", "Sequelize": "", "SQLAlchemy": "", "Hibernate": "",
    # data stores
    "MongoDB": "mongo", "PostgreSQL": "postgres, postgresql, psql", "MySQL": "", "SQLite": "", "Redis": "", "Firebase": "firestore", "Supabase": "",
    "DynamoDB": "", "Elasticsearch": "elastic search, opensearch", "Oracle": "oracle db, pl/sql", "SQL Server": "mssql, ms sql", "Cassandra": "", "Neo4j": "",
    # cloud and devops
    "AWS": "amazon web services, ec2, aws lambda", "Azure": "microsoft azure", "Google Cloud": "gcp, google cloud platform", "Docker": "", "Kubernetes": "k8s",
    "Terraform": "", "Ansible": "", "Jenkins": "", "GitHub Actions": "", "GitLab CI": "gitlab ci/cd", "CI/CD": "ci cd, continuous integration",
    "Linux": "ubuntu", "Nginx": "", "Vercel": "", "Netlify": "", "Heroku": "", "Render": "", "Prometheus": "", "Grafana": "", "Datadog": "", "Kafka": "apache kafka", "RabbitMQ": "",
    # data and AI
    "Machine Learning": "ml", "Deep Learning": "", "NLP": "natural language processing", "Computer Vision": "", "TensorFlow": "", "PyTorch": "", "Keras": "",
    "scikit-learn": "sklearn, scikit learn", "Pandas": "", "NumPy": "", "Matplotlib": "", "OpenCV": "", "Hugging Face": "huggingface", "LangChain": "", "LangGraph": "",
    "LLMs": "llm, large language models, large language model", "RAG": "retrieval augmented generation", "Prompt engineering": "", "OpenAI API": "openai", "Claude API": "anthropic",
    "Data analysis": "data analytics", "Data visualization": "", "Power BI": "powerbi", "Tableau": "", "Excel": "microsoft excel, ms excel", "Spark": "apache spark, pyspark",
    "Hadoop": "", "Airflow": "apache airflow", "dbt": "", "Snowflake": "", "BigQuery": "", "ETL": "", "Statistics": "", "Jupyter": "jupyter notebook",
    # mobile
    "React Native": "", "Flutter": "", "Android": "android studio, jetpack compose", "iOS": "swiftui, uikit", "Expo": "",
    # testing
    "Jest": "", "Vitest": "", "Cypress": "", "Playwright": "", "Selenium": "", "Pytest": "", "JUnit": "", "Mocha": "", "React Testing Library": "testing library",
    "Unit testing": "unit tests, unit test", "Integration testing": "integration tests", "Test automation": "automated testing", "Postman": "", "Manual testing": "",
    # tools and practices
    "Git": "", "GitHub": "", "GitLab": "", "Bitbucket": "", "Jira": "", "Agile": "", "Scrum": "", "Figma": "", "Adobe XD": "", "Photoshop": "adobe photoshop",
    "Illustrator": "adobe illustrator", "UI design": "ui/ux, ui/ux design, user interface design", "UX research": "user research", "Wireframing": "wireframes", "Prototyping": "",
    "Data structures": "data structures and algorithms, dsa", "Algorithms": "", "Object-oriented programming": "oop, object oriented programming", "System design": "",
    "Design patterns": "", "Code review": "code reviews", "Technical writing": "", "SEO": "", "WordPress": "", "Shopify": "", "Webflow": "", "Salesforce": "",
    "Cybersecurity": "cyber security, information security, infosec", "Penetration testing": "pentesting", "Networking": "computer networks", "Blockchain": "", "Unity": "unity3d",
    "Unreal Engine": "", "IoT": "internet of things", "Arduino": "", "Embedded systems": "embedded", "n8n": "", "Zapier": "", "Project management": "", "Product management": "",
}

# Ordinary English words or single letters. They count only written exactly like this, and in free text
# only next to a separator ("Go, Rust") so "go to" or "a C level" are not skills.
STRICT = {"Go", "R", "C", "Swift", "Rust", "Dart", "Render", "Spark", "Express", "Expo", "Unity", "Excel", "Oracle", "Flask", "Ruby", "Scala", "Agile", "Statistics"}
_STRICT_ALWAYS = {"Go", "R", "C", "Render", "Excel"}

_LEFT = r"(?<![A-Za-z0-9+#_])(?<![A-Za-z]\.)"
_RIGHT = r"(?![A-Za-z0-9+#_])"



def _key(text: str) -> str:
    return re.sub(r"[\s-]+", " ", text.lower())


@lru_cache
def _matcher():
    """One pattern for all spellings, longest first: "Tailwind CSS" is found before "CSS"."""
    names: dict[str, str] = {}
    words = []
    for name, aliases in SKILLS.items():
        for w in [name] + [a.strip() for a in aliases.split(",") if a.strip()]:
            names.setdefault(_key(w), name)
            words.append(w)
    words.sort(key=len, reverse=True)
    body = "|".join(re.escape(w).replace(r"\ ", r"[\s-]+").replace(r"\-", r"[\s-]") for w in words)
    # the end: "node.js" must not be found inside "node.json"; a sentence end is fine
    return re.compile(_LEFT + "(?:" + body + ")" + _RIGHT + r"(?!\.[a-z]{2,})", re.I), names


def find_skills(text: str, listing: bool = False) -> list[str]:
    """Skills in the order they appear. listing=True: the text is a skills list, so strict words count too."""
    rx, names = _matcher()
    found: dict[str, None] = {}
    for m in rx.finditer(text):
        name = names[_key(m.group(0))]
        if name in found:
            continue
        if name in STRICT and _key(m.group(0)) == _key(name):
            if m.group(0) != name:
                continue
            if not listing and name in _STRICT_ALWAYS:
                before, after = text[max(0, m.start() - 2):m.start()].strip(), text[m.end():m.end() + 2].strip()
                if not (before[-1:] in ",/|;:(" and before) and not (after[:1] in ",/|;)" and after):
                    continue
        found[name] = None
    return list(found)
