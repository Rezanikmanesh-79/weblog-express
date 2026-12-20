
import "dotenv/config";
import bcrypt from "bcrypt";

import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../generated/prisma/client.js";

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error("DATABASE_URL is not defined");
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const defaultTags = [
  // Programming Languages
  "JavaScript",
  "TypeScript",
  "Python",
  "Java",
  "C",
  "C++",
  "C#",
  "Go",
  "Rust",
  "PHP",
  "Ruby",
  "Dart",
  "Kotlin",
  "Swift",

  // Frontend Development
  "HTML",
  "CSS",
  "Sass",
  "Tailwind CSS",
  "React",
  "Next.js",
  "Vue.js",
  "Angular",
  "Svelte",
  "Vite",
  "Responsive Design",
  "Web Accessibility",

  // Backend Development
  "Node.js",
  "Express.js",
  "NestJS",
  "Django",
  "FastAPI",
  "Flask",
  "REST API",
  "GraphQL",
  "WebSockets",
  "Authentication",
  "Authorization",
  "Microservices",

  // Databases
  "PostgreSQL",
  "MySQL",
  "SQLite",
  "MongoDB",
  "Redis",
  "Prisma",
  "SQL",
  "Database Design",
  "ORM",
  "Database Optimization",
  "Database Migrations",

  // DevOps & Infrastructure
  "Docker",
  "Docker Compose",
  "Kubernetes",
  "Nginx",
  "Linux",
  "Git",
  "GitHub",
  "CI/CD",
  "GitHub Actions",
  "Bash",
  "PowerShell",
  "Networking",
  "DNS",
  "HTTP",
  "HTTPS",
  "Cloud Computing",

  // Cybersecurity
  "Cybersecurity",
  "Ethical Hacking",
  "Penetration Testing",
  "Web Security",
  "Network Security",
  "OWASP",
  "OWASP Top 10",
  "SQL Injection",
  "XSS",
  "CSRF",
  "SSRF",
  "Burp Suite",
  "Nmap",
  "Wireshark",
  "Metasploit",
  "Linux Security",
  "Cryptography",
  "Authentication Security",

  // Computer Science
  "Data Structures",
  "Algorithms",
  "Object-Oriented Programming",
  "Functional Programming",
  "Design Patterns",
  "Software Architecture",
  "Operating Systems",
  "Computer Networks",
  "Concurrency",
  "Multithreading",
  "Memory Management",
  "Compilers",

  // AI & Data Science
  "Artificial Intelligence",
  "Machine Learning",
  "Deep Learning",
  "Neural Networks",
  "Large Language Models",
  "Generative AI",
  "Natural Language Processing",
  "Computer Vision",
  "Data Science",
  "Data Analysis",
  "PyTorch",
  "TensorFlow",
  "Scikit-learn",

  // Hardware & Embedded Systems
  "Embedded Systems",
  "Microcontrollers",
  "Arduino",
  "Raspberry Pi",
  "ESP32",
  "Electronics",
  "Firmware",
  "IoT",
  "FPGA",
  "Digital Logic",
  "PCB Design",
  "Computer Architecture",

  // General
  "Tutorial",
  "Beginner",
  "Intermediate",
  "Advanced",
  "Best Practices",
  "Troubleshooting",
  "Performance Optimization",
  "Open Source",
  "Projects",
  "Tools",
  "Guides",
  "News",
];

async function main() {
  // 1. Create Admin if it doesn't exist
  const email = process.env.ADMIN_EMAIL;
  const password = process.env.ADMIN_PASSWORD;

  if (!email || !password) {
    throw new Error("ADMIN_EMAIL or ADMIN_PASSWORD is missing");
  }

  const existingAdmin = await prisma.admin.findUnique({
    where: { email },
  });

  if (!existingAdmin) {
    const passwordHash = await bcrypt.hash(password, 12);

    const admin = await prisma.admin.create({
      data: {
        email,
        passwordHash,
      },
      select: {
        id: true,
        email: true,
        createAt: true,
      },
    });

    console.log("Admin created:", admin);
  } else {
    console.log("Admin already exists.");
  }

  // 2. Create default Tags
  for (const name of defaultTags) {
    await prisma.tag.upsert({
      where: { name },
      update: {},
      create: { name },
    });
  }

  console.log(`${defaultTags.length} default tags processed.`);
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
