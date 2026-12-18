# AI CloudOps Platform - Software Requirements Document (SRD)

## 1. Project Overview

AI CloudOps Platform is a SaaS application that helps developers analyze deployment logs using Artificial Intelligence, manage cloud projects, predict deployment failures, and search technical documentation using Retrieval-Augmented Generation (RAG).

The platform is designed for students, developers, and DevOps engineers who want an intelligent assistant for cloud deployments.

---

## 2. Objectives

- Simplify deployment debugging
- Reduce time spent analyzing logs
- Provide AI-generated explanations
- Predict deployment risks
- Store deployment history
- Offer a modern cloud dashboard

---

## 3. Target Users

- Students
- Software Developers
- DevOps Engineers
- Small Development Teams

---

## 4. Core Features (Version 1)

### Authentication
- Register
- Login
- JWT Authentication
- User Profile

### Dashboard
- Project Statistics
- Deployment Statistics
- AI Analysis Summary
- Recent Activity

### Project Management
- Create Project
- Update Project
- Delete Project
- View Projects

### Deployment Management
- Create Deployment
- View Deployment History
- Deployment Status

### Log Management
- Upload Logs
- View Uploaded Logs

### AI Analysis
- Root Cause Detection
- Error Explanation
- Suggested Fixes
- Severity Level

### AI Chat
- Ask Questions
- Documentation Search (RAG)

### ML Prediction
- Deployment Risk Score
- Success Probability

### Reports
- Generate PDF Report

---

## 5. Tech Stack

- Frontend: Next.js + React + TypeScript + Tailwind CSS
- Backend: NestJS
- AI Service: FastAPI
- Database: PostgreSQL
- ORM: Prisma
- Job coordination uses PostgreSQL. Redis is optional for future scaling.
- Live language model access uses OpenRouter.
- Vector Database: Qdrant
- Storage: Cloudflare R2 or local files

## Implemented runtime architecture

```mermaid
flowchart LR
  Browser[Operator browser] --> Web[Next.js gateway]
  Web --> API[NestJS API]
  Browser -->|Scoped file transfer| API
  API --> PG[(PostgreSQL)]
  API --> Store[Local files or private R2]
  API --> AI[Private FastAPI service]
  AI --> Vectors[(Qdrant)]
  AI --> Model[Versioned risk coefficients]
  AI -->|Configured live mode| LLM[OpenRouter]
```

Next.js handles navigation, session cookies and browser access to the API. NestJS is the ownership and persistence boundary. PostgreSQL also holds a durable job lease and cleanup queue. Storage providers handle raw log bytes. FastAPI performs redaction, structured model calls, retrieval, risk inference, and snapshot-to-PDF rendering.

Analysis submission returns quickly. The worker starts processing on enqueue, drains available work, and performs periodic recovery checks. On restart, expired leases can be reclaimed. Development uses local files and Qdrant embedded mode. A production deployment can select R2 and Qdrant Cloud through environment configuration. The initial queue uses PostgreSQL so the application can operate without a second coordination service.

The dashboard derives current status counts and seven-day trends from owned deployments, grouping by creation day in UTC. The success rate uses completed outcomes. Pending and in-progress records appear separately. Reports store immutable snapshots of the project and deployment at generation time.
