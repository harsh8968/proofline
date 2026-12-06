// Standards-aligned skill taxonomy. ESCO labels are the ESCO preferred terms; O*NET codes are occupation
// codes for roles; NSQF level is the expected entry level for the role (B.E./B.Tech graduate ≈ level 6).

export interface Skill {
  id: string;
  name: string;
  category: "Language" | "Framework" | "Data" | "Infra" | "Core CS" | "AI" | "Aptitude";
  esco: string;
  aliases: string[];
}

export const SKILLS: Skill[] = [
  { id: "python", name: "Python", category: "Language", esco: "Python (computer programming)", aliases: ["python", "py", "pandas", "numpy", "flask", "fastapi"] },
  { id: "java", name: "Java", category: "Language", esco: "Java (computer programming)", aliases: ["java", "jvm"] },
  { id: "javascript", name: "JavaScript", category: "Language", esco: "JavaScript", aliases: ["javascript", "js", "es6", "ecmascript"] },
  { id: "typescript", name: "TypeScript", category: "Language", esco: "TypeScript", aliases: ["typescript", "ts"] },
  { id: "cpp", name: "C++", category: "Language", esco: "C++", aliases: ["c++", "cpp", "stl"] },
  { id: "sql", name: "SQL & Databases", category: "Data", esco: "SQL", aliases: ["sql", "mysql", "postgresql", "postgres", "database", "databases", "dbms", "plsql", "joins"] },
  { id: "react", name: "React", category: "Framework", esco: "JavaScript Framework", aliases: ["react", "reactjs", "react.js", "next.js", "nextjs"] },
  { id: "node", name: "Node.js", category: "Framework", esco: "Node.js", aliases: ["node", "nodejs", "node.js", "express", "expressjs"] },
  { id: "spring", name: "Spring Boot", category: "Framework", esco: "Java (computer programming)", aliases: ["spring", "spring boot", "springboot", "hibernate"] },
  { id: "django", name: "Django", category: "Framework", esco: "Python (computer programming)", aliases: ["django", "django rest framework", "drf"] },
  { id: "html_css", name: "HTML & CSS", category: "Framework", esco: "HTML", aliases: ["html", "css", "html5", "css3", "tailwind", "sass"] },
  { id: "rest", name: "REST APIs", category: "Core CS", esco: "web programming", aliases: ["rest", "rest api", "restful", "api design", "apis"] },
  { id: "git", name: "Git", category: "Infra", esco: "Git", aliases: ["git", "github", "version control"] },
  { id: "docker", name: "Docker", category: "Infra", esco: "containerisation", aliases: ["docker", "containers", "containerization", "dockerfile", "docker-compose"] },
  { id: "kubernetes", name: "Kubernetes", category: "Infra", esco: "cloud technologies", aliases: ["kubernetes", "k8s", "helm"] },
  { id: "cloud", name: "Cloud (AWS/Azure/GCP)", category: "Infra", esco: "cloud technologies", aliases: ["aws", "azure", "gcp", "cloud", "ec2", "s3", "lambda"] },
  { id: "linux", name: "Linux", category: "Infra", esco: "Linux", aliases: ["linux", "bash", "shell scripting", "unix"] },
  { id: "cicd", name: "CI/CD", category: "Infra", esco: "DevOps", aliases: ["ci/cd", "cicd", "github actions", "jenkins", "pipelines"] },
  { id: "dsa", name: "Data Structures & Algorithms", category: "Core CS", esco: "algorithms", aliases: ["dsa", "data structures", "algorithms", "problem solving", "leetcode", "competitive programming"] },
  { id: "oop", name: "Object-Oriented Design", category: "Core CS", esco: "object-oriented modelling", aliases: ["oop", "oops", "object oriented", "design patterns"] },
  { id: "system_design", name: "System Design", category: "Core CS", esco: "ICT system architecture", aliases: ["system design", "scalability", "distributed systems", "microservices", "caching"] },
  { id: "os_networks", name: "OS & Networks", category: "Core CS", esco: "operating systems", aliases: ["operating systems", "computer networks", "tcp/ip", "networking", "os"] },
  { id: "testing", name: "Software Testing", category: "Core CS", esco: "ICT testing", aliases: ["testing", "unit testing", "jest", "pytest", "junit", "selenium", "qa"] },
  { id: "data_analysis", name: "Data Analysis", category: "Data", esco: "data analytics", aliases: ["data analysis", "pandas", "excel", "power bi", "tableau", "analytics", "visualization"] },
  { id: "statistics", name: "Statistics", category: "Data", esco: "statistics", aliases: ["statistics", "probability", "hypothesis testing", "regression"] },
  { id: "ml", name: "Machine Learning", category: "AI", esco: "machine learning", aliases: ["machine learning", "ml", "scikit-learn", "sklearn", "xgboost", "classification"] },
  { id: "dl", name: "Deep Learning", category: "AI", esco: "deep learning", aliases: ["deep learning", "pytorch", "tensorflow", "keras", "cnn", "neural networks"] },
  { id: "genai", name: "Generative AI & LLMs", category: "AI", esco: "artificial intelligence", aliases: ["generative ai", "genai", "llm", "llms", "rag", "prompt engineering", "langchain", "openai", "vector database"] },
  { id: "aptitude", name: "Quantitative & Logical Aptitude", category: "Aptitude", esco: "think analytically", aliases: ["aptitude", "quantitative", "logical reasoning"] },
];

export const SKILL_BY_ID: Record<string, Skill> = Object.fromEntries(SKILLS.map((s) => [s.id, s]));
export const skillName = (id: string): string => SKILL_BY_ID[id]?.name ?? id;

// GitHub language → skill. Bytes of code in these languages count as observed signal for the skill.
export const LANGUAGE_SKILLS: Record<string, string[]> = {
  Python: ["python"],
  Java: ["java", "oop"],
  JavaScript: ["javascript"],
  TypeScript: ["typescript", "javascript"],
  "C++": ["cpp", "dsa"],
  HTML: ["html_css"],
  CSS: ["html_css"],
  SCSS: ["html_css"],
  Dockerfile: ["docker"],
  Shell: ["linux"],
  PLpgSQL: ["sql"],
  TSQL: ["sql"],
  "Jupyter Notebook": ["python", "data_analysis"],
};

export interface RoleReq {
  skill: string;
  weight: number; // 1 = core, 0.5 = nice-to-have
}

export interface Role {
  id: string;
  name: string;
  onet: string;
  escoOccupation: string;
  nsqf: number;
  requires: RoleReq[];
  interviewTopics: string[];
}

export const ROLES: Role[] = [
  {
    id: "backend", name: "Backend Developer", onet: "15-1252.00", escoOccupation: "software developer", nsqf: 6,
    requires: [{ skill: "sql", weight: 1 }, { skill: "rest", weight: 1 }, { skill: "dsa", weight: 1 }, { skill: "python", weight: 0.7 }, { skill: "java", weight: 0.7 }, { skill: "git", weight: 0.5 }, { skill: "docker", weight: 0.5 }, { skill: "system_design", weight: 0.5 }],
    interviewTopics: ["sql", "rest", "system_design", "oop", "dsa"],
  },
  {
    id: "frontend", name: "Frontend Developer", onet: "15-1254.00", escoOccupation: "web developer", nsqf: 6,
    requires: [{ skill: "javascript", weight: 1 }, { skill: "react", weight: 1 }, { skill: "html_css", weight: 1 }, { skill: "typescript", weight: 0.7 }, { skill: "git", weight: 0.5 }, { skill: "testing", weight: 0.5 }, { skill: "dsa", weight: 0.5 }],
    interviewTopics: ["javascript", "react", "html_css", "testing", "rest"],
  },
  {
    id: "fullstack", name: "Full Stack Developer", onet: "15-1252.00", escoOccupation: "software developer", nsqf: 6,
    requires: [{ skill: "javascript", weight: 1 }, { skill: "react", weight: 1 }, { skill: "node", weight: 1 }, { skill: "sql", weight: 1 }, { skill: "rest", weight: 0.7 }, { skill: "git", weight: 0.5 }, { skill: "docker", weight: 0.5 }, { skill: "dsa", weight: 0.5 }],
    interviewTopics: ["javascript", "react", "sql", "rest", "system_design"],
  },
  {
    id: "data_analyst", name: "Data Analyst", onet: "15-2051.01", escoOccupation: "data analyst", nsqf: 6,
    requires: [{ skill: "sql", weight: 1 }, { skill: "data_analysis", weight: 1 }, { skill: "statistics", weight: 1 }, { skill: "python", weight: 0.7 }, { skill: "ml", weight: 0.3 }],
    interviewTopics: ["sql", "statistics", "data_analysis", "python"],
  },
  {
    id: "ml_engineer", name: "ML Engineer", onet: "15-2051.00", escoOccupation: "data scientist", nsqf: 6,
    requires: [{ skill: "python", weight: 1 }, { skill: "ml", weight: 1 }, { skill: "statistics", weight: 0.7 }, { skill: "dl", weight: 0.7 }, { skill: "genai", weight: 0.7 }, { skill: "sql", weight: 0.5 }, { skill: "docker", weight: 0.3 }],
    interviewTopics: ["ml", "statistics", "dl", "genai", "python"],
  },
  {
    id: "devops", name: "DevOps / Cloud Engineer", onet: "15-1244.00", escoOccupation: "ICT system administrator", nsqf: 6,
    requires: [{ skill: "linux", weight: 1 }, { skill: "docker", weight: 1 }, { skill: "cloud", weight: 1 }, { skill: "cicd", weight: 0.7 }, { skill: "kubernetes", weight: 0.7 }, { skill: "git", weight: 0.5 }, { skill: "python", weight: 0.5 }],
    interviewTopics: ["linux", "docker", "cloud", "cicd", "os_networks"],
  },
];

export const ROLE_BY_ID: Record<string, Role> = Object.fromEntries(ROLES.map((r) => [r.id, r]));

/** Deterministic, explainable skill extraction from free text (JDs, project descriptions). */
export function extractSkills(text: string): string[] {
  const t = ` ${text.toLowerCase().replace(/[^a-z0-9+#./\s-]/g, " ")} `;
  const found = new Set<string>();
  for (const s of SKILLS) {
    for (const a of s.aliases) {
      const esc = a.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
      if (new RegExp(`(^|[\\s,(])${esc}($|[\\s,).])`).test(t)) {
        found.add(s.id);
        break;
      }
    }
  }
  return [...found];
}
