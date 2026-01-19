# 🧠 SST v3 + AWS Bedrock: Sentiment Analysis AI

**Project:** Serverless NLP Application
**Stack:** Next.js 15, TypeScript, SST v3 (Ion), AWS Bedrock (Amazon Nova)
**Author:** Josue Daniel Caldas Velasquez
**Date:** January 2026

---

## 1. Project Overview & Context

This project represents a modern **Serverless AI Application**. Unlike traditional setups where you manage Python servers for AI, this application uses **Next.js Server Actions** to communicate directly with **AWS Bedrock**, a fully managed service for Foundation Models.

**The Goal:** Build a "Sentiment Detector" where a user inputs text, and an AI model (Amazon Nova) analyzes the emotion and provides a suggestion.

**Key Architecture:**
1.  **Frontend:** Next.js (React) Client Component for user interaction.
2.  **Backend:** Next.js Server Action (running on AWS Lambda) acts as the secure bridge.
3.  **Intelligence:** AWS Bedrock (using the `us.amazon.nova-2-lite-v1:0` model).
4.  **Infrastructure:** Defined entirely in TypeScript using **SST v3**.



---

## 2. Construction Guide: Step-by-Step Implementation

This section documents the exact process followed to build this application from scratch.

### Step 2.1: Project Scaffolding
We started by generating a clean Next.js project optimized for performance and type safety.
* **Command:** `npx create-next-app@latest sst-ai-app`
* **Configuration Choices:**
    * TypeScript: **Yes** (For end-to-end type safety).
    * ESLint: **No** (To speed up the prototype phase).
    * Tailwind CSS: **Yes** (For rapid UI styling).
    * App Router: **Yes** (To use Server Components/Actions).
    * React Compiler: **No** (To ensure stability with current SST versions).

### Step 2.2: SST Initialization
We transformed the standard Next.js app into a Serverless app.
* **Command:** `npx sst@latest init`
* **Outcome:** This generated the `sst.config.ts` file and the `sst-env.d.ts` type definitions, effectively linking our local code to our AWS account.

### Step 2.3: Dependency Installation
We installed the specific AWS SDK package required to communicate with the AI models.
* **Command:** `npm install @aws-sdk/client-bedrock-runtime`
* **Why:** This allows the Node.js runtime (Lambda) to send commands to AWS Bedrock.

### Step 2.4: Infrastructure Definition (Security)
We modified `sst.config.ts` to implement a "Least Privilege" security model.
* **Action:** Instead of creating S3 buckets (storage), we defined **IAM Permissions**.
* **Config:** Added `permissions: [{ actions: ["bedrock:InvokeModel"], resources: ["*"] }]`.
* **Result:** The application is authorized *only* to invoke AI models, preventing unauthorized access to other AWS services.

### Step 2.5: Backend Logic Implementation (Server Action)
We created `app/actions.ts` to handle the business logic.
* **Evolution:**
    1.  We initially tried the `amazon.titan-text-express-v1` model.
    2.  **Obstacle:** Received a "Model End of Life" error.
    3.  **Pivot:** Switched to the newer **Amazon Nova** family (`amazon.nova-2-lite-v1:0`).
    4.  **Refinement:** Amazon Nova requires using an **Inference Profile** for on-demand throughput. We updated the model ID to `us.amazon.nova-2-lite-v1:0` to route traffic correctly through US regions.
    5.  **Payload Adjustment:** Adapted the JSON payload from the Titan format (`inputText`) to the Nova format (`messages` API).

### Step 2.6: Frontend Interface Implementation
We created `app/page.tsx` as a Client Component.
* **Action:** Built a responsive form using Tailwind CSS.
* **Logic:** Integrated React `useState` to handle user input and display the asynchronous result returned by the Server Action.

---

## 3. Infrastructure Setup (`sst.config.ts`)

The infrastructure is defined as code. We are using a **Multi-Account Strategy** (Dev vs. Prod) using AWS SSO profiles.

### Key Configuration
We do not create S3 buckets here. Instead, we configure **IAM Permissions** to allow the application to invoke AI models.

```typescript
// sst.config.ts
export default $config({
  app(input) {
    return {
      name: "sst-ai-app",
      home: "aws",
      providers: {
        aws: {
          // Dynamic Profile Switching:
          // Uses 'acme-prod' for production, 'acme-dev' for local development.
          profile: input.stage === "production" ? "acme-production" : "acme-dev",
          // CRITICAL: Bedrock models are most available in N. Virginia
          region: "us-east-1", 
        },
      },
    };
  },
  async run() {
    new sst.aws.Nextjs("MyAIWeb", {
      // SECURITY:
      // We grant specific permission to invoke Bedrock models.
      // We do not grant full Admin access.
      permissions: [
        {
          actions: ["bedrock:InvokeModel"],
          resources: ["*"], 
        },
      ],
    });
  },
});
```

---

## 4. The AI Logic (`app/actions.ts`)

This is the core "Brain" of the application.

**The Solution:**
Amazon Nova requires a specific JSON structure (`messages` API) and the use of **Inference Profiles** (adding the `us.` prefix).

```typescript
// app/actions.ts
"use server"; // Indicates this code runs on the Server/Lambda

import { BedrockRuntimeClient, InvokeModelCommand } from "@aws-sdk/client-bedrock-runtime";

const client = new BedrockRuntimeClient({ region: "us-east-1" });

export async function analyzeSentiment(text: string) {
  // Prompt Engineering: We instruct the AI to return ONLY JSON.
  const prompt = `...`;

  // NOVA PAYLOAD STRUCTURE:
  // Unlike Titan, Nova uses a 'messages' array (similar to Claude/GPT).
  const payload = {
    inferenceConfig: { max_new_tokens: 1000, temperature: 0.0 },
    messages: [
      { role: "user", content: [{ text: prompt }] }
    ]
  };

  const command = new InvokeModelCommand({
    // THE FIX: "us." prefix is required for On-Demand Throughput (Inference Profile)
    modelId: "us.amazon.nova-2-lite-v1:0", 
    contentType: "application/json",
    accept: "application/json",
    body: JSON.stringify(payload),
  });

  // ... Sending command and parsing response ...
}
```

---

## 5. Troubleshooting Log (Challenges & Solutions)

During development, we encountered several real-world engineering hurdles. Here is how we solved them:

### Issue A: WSL File System Lock (`EROFS`)
* **Error:** `npm error code EROFS ... read-only file system`.
* **Cause:** The Linux subsystem (WSL) locked up due to a Windows hibernation or update.
* **Solution:** Executed `wsl --shutdown` in PowerShell to hard-reset the Linux kernel.

### Issue B: Next.js Server Not Starting
* **Error:** `npm run dev` exited immediately without logs.
* **Cause:** Corrupted `node_modules` from the previous file system crash.
* **Solution:** Performed a "Nuclear Clean": `rm -rf node_modules .next package-lock.json` followed by `npm install`.

### Issue C: Model Deprecation
* **Error:** `ResourceNotFoundException - This model version has reached the end of its life.`
* **Context:** We tried using an old Titan model.
* **Solution:** Upgraded to the new **Amazon Nova 2 Lite** model.

### Issue D: Inference Profile Requirement
* **Error:** `ValidationException ... with on-demand throughput isn’t supported.`
* **Cause:** Amazon Nova models cannot be invoked directly by ID in some regions; they require a Cross-Region Inference Profile.
* **Solution:** Changed `modelId` from `amazon.nova...` to `us.amazon.nova...`.

---

## 6. Project Structure Explanation

Based on the file tree, here is what each critical file represents:

```text
sst-ai-app/
├── sst.config.ts        <-- The Architect. Defines AWS Region, Profiles, and IAM Permissions.
├── sst-env.d.ts         <-- The Bridge. Auto-generated types linking AWS resources to TS.
├── package.json         <-- The Inventory. Lists dependencies (@aws-sdk/client-bedrock-runtime).
├── app/
│   ├── layout.tsx       <-- The Skeleton. Global HTML/CSS wrapper.
│   ├── page.tsx         <-- The Interface. Client Component (React) handling UI state.
│   └── actions.ts       <-- The Brain. Server Component (Node.js) handling AWS Bedrock calls.
└── next.config.ts       <-- The Compiler Settings.
```

### Flow of Data
1.  **User** types text in `page.tsx`.
2.  **React** calls the asynchronous function `analyzeSentiment` in `actions.ts`.
3.  **Next.js** securely executes this function on the server (Lambda).
4.  **SDK** sends the JSON payload to **AWS Bedrock** (US East 1).
5.  **Amazon Nova** processes the text and returns a JSON string.
6.  **Server Action** cleans the response and returns it to the UI.
7.  **User** sees the sentiment result (Positive/Negative).

---

## 7. How to Run

1.  **Authenticate:**
    ```bash
    aws sso login --sso-session acme
    ```
2.  **Start Development Server:**
    ```bash
    npx sst dev
    ```
3.  **Access:**
    Open `http://localhost:3000`.

---