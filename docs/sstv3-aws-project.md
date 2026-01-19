# SST v3 (Ion) & AWS Serverless Setup Guide
**Author:** Josue Daniel Caldas Velasquez
**Date:** January 2026
**Context:** Deployment of a Next.js Serverless application using SST v3 with a professional AWS Multi-Account architecture.

---

## Phase 1: AWS Global Architecture Setup
**Goal:** To establish a secure, enterprise-grade foundation before writing any code. We moved away from a "Single Account" model to a "Multi-Account" strategy.

### 1.1 Organization & SSO
* **Action:** Created an AWS Organization and enabled IAM Identity Center (SSO).
* **Why:** Security and Isolation.
    * **Root Account:** Used only for billing/management. No resources deployed here.
    * **Dev Account:** A sandbox for testing.
    * **Prod Account:** Locked down for live traffic.
    * **SSO:** Replaces permanent Access Keys (which can be stolen) with temporary session tokens.

### 1.2 CLI Configuration (`~/.aws/config`)
* **Action:** Configured the local AWS CLI to recognize our specific SSO profiles.
* **Why:** The terminal needs to know *where* to log in and *which* account ID belongs to "Dev" vs "Production".
* **Configuration:**
    * `[profile acme-dev]`: Linked to the Dev Account ID.
    * `[profile acme-production]`: Linked to the Prod Account ID.

### 1.3 Authentication
* **Command:** `aws sso login --sso-session acme`
* **Why:** This authorizes your local machine (WSL) to issue commands to AWS for the next 12 hours. Without this, SST cannot create resources.

---

## Phase 2: Project Initialization
**Goal:** Create the application codebase and install the necessary tools.

### 2.1 Create Next.js App
* **Command:** `npx create-next-app@latest aws-nextjs`
* **Settings:** TypeScript (Yes), ESLint (No), Tailwind (Yes), App Router (Yes).
* **Why:** Next.js is the React framework we are using for the frontend and backend (API).

### 2.2 Initialize SST
* **Command:** `npx sst@latest init`
* **Why:** This installs the SST library and generates the crucial `sst.config.ts` file in the root of the project. This file is where we define our "Infrastructure as Code".

### 2.3 Install AWS SDKs
* **Command:** `npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`
* **Why:** While SST creates the infrastructure, our application code (TypeScript) still needs standard AWS libraries to actually *talk* to that infrastructure (e.g., to generate upload URLs).

---

## Phase 3: Infrastructure Configuration (`sst.config.ts`)
**Goal:** Define resources and programmatically select the correct AWS account based on the deployment stage.

### 3.1 The Configuration File
We customized the default `sst.config.ts` to merge **Security Best Practices** with our **Multi-Account Strategy**.

```typescript
/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "aws-nextjs",
      // SECURITY LOGIC:
      // In Production: "retain" keeps data if stack is deleted, "protect" prevents accidental deletion.
      // In Dev: "remove" cleans up everything when done to save money.
      removal: input?.stage === "production" ? "retain" : "remove",
      protect: ["production"].includes(input?.stage),
      
      home: "aws",
      
      // MULTI-ACCOUNT STRATEGY:
      // This tells SST: "If the stage is production, use the Prod Account credentials.
      // Otherwise, use the Dev Account credentials."
      providers: {
        aws: {
          profile: input.stage === "production" ? "acme-production" : "acme-dev",
          region: "us-east-1", 
        }
      }
    };
  },
  
  async run() {
    // RESOURCE DEFINITION:
    // 1. Create a Public S3 Bucket (The "Hard Drive" of the cloud)
    const bucket = new sst.aws.Bucket("MyBucket", { 
      access: "public" 
    });
    
    // 2. Deploy Next.js and give it permission to access the Bucket
    new sst.aws.Nextjs("MyWeb", {
      link: [bucket]
    });
  },
});
```

### 3.2 Key Concepts Explained
* **`link: [bucket]`**: This is SST's "Magic Glue". It does two things:
    1.  **Permissions:** Automatically updates AWS IAM policies so the Next.js app is allowed to talk to the S3 Bucket.
    2.  **Bindings:** Injects the Bucket name into the application environment so we can use `Resource.MyBucket.name` in our code.

---

## Phase 4: Development Execution
**Goal:** Run the application locally while connected to real cloud resources.

### 4.1 Start Dev Mode
* **Command:** `npx sst dev`
* **What happens:**
    1.  **Bootstrapping:** SST checks the AWS Dev account.
    2.  **Provisioning:** It creates the S3 Bucket defined in `run()` within AWS.
    3.  **Tunneling:** It starts the Next.js server on your *local machine* but connects it securely to the *remote* AWS resources.

### 4.2 Accessing the App
* **The Confusion:** The terminal outputs a link like `https://console.sst.dev/...`. Accessing this results in a 404/JSON error if the SST Console is not set up.
* **The Solution:** The application is running locally.
    * **URL:** `http://localhost:3000`
* **Current State:** The app is running, connected to AWS, and ready for feature implementation (Upload Form).



## Phase 5: Feature Implementation (Secure File Upload)
**Goal:** Implement the logic to allow users to select a file and upload it directly to S3 without passing through our server (Presigned URLs).

### 5.1 Install Required Dependencies
Before writing code, we needed the AWS SDK to communicate with S3 from our Next.js backend.
* **Command:** `npm install @aws-sdk/client-s3 @aws-sdk/s3-request-presigner`
* **Purpose:**
    * `client-s3`: To create the command to put an object.
    * `s3-request-presigner`: To cryptographically sign that command, allowing a temporary upload slot.

### 5.2 The Backend Logic (`app/page.tsx`)
This is a **Server Component**. It runs on the server (or Lambda) and communicates with AWS.

* **Key Concept:** We do *not* handle the file stream here. We only generate a "permission slip" (Signed URL).
* **Dynamic Rendering:** We export `dynamic = "force-dynamic"` to ensure Next.js doesn't cache the page, as we need a fresh, unique upload URL for every request.
* **SST Integration:** We use `Resource.MyBucket.name`. SST automatically injects the correct real bucket name from AWS based on the stage.

```tsx
// app/page.tsx
import { Resource } from "sst"; 
import Form from "@/components/form";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { S3Client, PutObjectCommand } from "@aws-sdk/client-s3";

export const dynamic = "force-dynamic";

export default async function Home() {
  // 1. Define the operation (PutObject) and the target (Bucket + Key)
  const command = new PutObjectCommand({
    Key: crypto.randomUUID(), // We generate a random UUID for the filename
    Bucket: Resource.MyBucket.name, 
  });

  // 2. Generate the Signed URL (valid for a short duration)
  const url = await getSignedUrl(new S3Client({}), command);

  // 3. Pass the URL to the Client Component
  return (
    <main style={{ padding: "2rem" }}>
      <h1>SST v3 Upload Demo</h1>
      <Form url={url} />
    </main>
  );
}
```

### 5.3 The Frontend Logic (`components/form.tsx`)
This is a **Client Component** (`"use client"`). It handles the user interaction.

* **The "Download" Fix:** Initially, the uploaded files were forcing a download when viewed. We fixed this by setting the header `"Content-Disposition": "inline"`.
* **Direct Upload:** The `fetch` request goes to the `url` provided by AWS, not our Next.js backend.

```tsx
// components/form.tsx
"use client";
import { useState } from "react";
import styles from "./form.module.css";

export default function Form({ url }: { url: string }) {
  const [uploadedUrl, setUploadedUrl] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  return (
    <div className={styles.container}>
      <form
        className={styles.form}
        onSubmit={async (e) => {
          e.preventDefault();
          setUploading(true);
          const file = (e.target as HTMLFormElement).file.files?.[0] ?? null;
          if (!file) return;

          // Upload directly to S3
          await fetch(url, {
            body: file,
            method: "PUT",
            headers: {
              "Content-Type": file.type,
              "Content-Disposition": `inline; filename="${file.name}"`, // Ensures browser displays it
            },
          });

          // Clean URL and show image
          setUploadedUrl(url.split("?")[0]);
          setUploading(false);
        }}
      >
        <input name="file" type="file" accept="image/png, image/jpeg" />
        <button type="submit" disabled={uploading}>
          {uploading ? "Uploading..." : "Upload"}
        </button>
      </form>
      {/* Visual Feedback */}
      {uploadedUrl && <img src={uploadedUrl} alt="Uploaded" width="300" />}
    </div>
  );
}
```

---

## Phase 6: Verification & Debugging
**Goal:** Verify that the infrastructure was correctly provisioned in the cloud and understand where the data lives.

### 6.1 Identifying the Target Account
Since we are running `npx sst dev` without flags:
* **Active Stage:** `phaxssi` (Default username stage).
* **Active Account:** **DEV Account** (ID ending in `...0576`).
* **Logic:** As defined in `sst.config.ts`, `input.stage !== "production"` triggers the `acme-dev` profile.

### 6.2 AWS Console Verification
To verify the upload, we navigated to the AWS S3 Console in the **US East (N. Virginia)** region.

**Bucket Types Identified:**
1.  **The App Bucket:** `aws-nextjs-phaxssi-mybucket...`
    * This is the resource defined in `sst.config.ts`.
    * Contains the actual images uploaded via the app (named with UUIDs).
2.  **SST State Bucket:** `sst-state-botaf...`
    * Contains the Terraform/Pulumi state files that SST uses to track your infrastructure. *Do not delete.*
3.  **SST Asset Bucket:** `sst-asset-botaf...`
    * Contains the zipped code for Lambda functions and static site assets.
4.  **Ghost Buckets (Ohio):** `sst-state-ttxsz...` (us-east-2)
    * Remnants of an early initialization before the region was locked to `us-east-1`. These are safe to delete.

---

## Phase 7: Project Architecture Deep Dive
**Goal:** Understanding the complete project structure and file roles.



### 7.1 Infrastructure Layer (The Foundation)
* **`sst.config.ts`:** The **Architect**. Defines the S3 bucket, the Next.js app, and the security rules. It is the single source of truth for the cloud resources.
* **`sst-env.d.ts`:** The **Bridge**. Automatically generated by SST. It maps the cloud resources (like `Bucket Name`) to TypeScript types, allowing code autocomplete (e.g., `Resource.MyBucket`).
* **`package.json`:** The **Manifest**. Lists dependencies (`sst`, `next`, `react`, `@aws-sdk`) and scripts (`dev`, `deploy`).

### 7.2 Application Layer (Next.js App Router)
* **`app/` Folder:** Contains the core application logic and routing.
    * **`layout.tsx`:** The application shell. Contains global HTML structure (`<html>`, `<body>`) and wraps all pages.
    * **`page.tsx`:** The home route (`/`). Acts as the **Server-Side Controller**. It authenticates with AWS to generate Signed URLs but delegates the UI to components.
    * **`globals.css`:** CSS styles applied to the entire application.
* **`components/` Folder:** Contains reusable UI elements.
    * **`form.tsx`:** The **Interactive UI**. It runs in the browser (`use client`). It handles file selection and the `PUT` request to S3.
    * **`form.module.css`:** Scoped styles for the form to prevent CSS conflicts.

### 7.3 Configuration Layer
* **`tsconfig.json`:** Controls TypeScript strictness. SST requires specific settings here to ensure type safety between cloud resources and application code.
* **`next.config.ts`:** Configures the Next.js build process.
* **`eslint.config.mjs`:** Enforces code quality and formatting rules.

### 7.4 The Execution Flow
1.  **Init:** `npx sst dev` reads `sst.config.ts` -> Provisions S3 Bucket in AWS Dev Account.
2.  **Render:** User visits `localhost:3000` -> `app/page.tsx` asks AWS for a secure upload URL.
3.  **Interact:** `page.tsx` sends HTML + URL to browser.
4.  **Upload:** User selects file -> `components/form.tsx` pushes file directly to S3 using the URL.
5.  **Verify:** User views image -> Browser requests image from S3.


## Phase 8: Core Concepts Deep Dive
**Goal:** Understand the technologies powering the stack to answer interview questions confidently.

### 8.1 What is Next.js?
Next.js is a **React Framework for Production**. Unlike vanilla React (which is a UI library), Next.js provides a full architectural structure.
* **Server Components:** It allows us to run backend logic (like securely creating AWS Signed URLs) directly inside our file structure (`app/page.tsx`) without needing a separate backend server like Express.
* **Router:** It uses the file system for routing. `app/page.tsx` becomes the home route `/`.

### 8.2 The Role of TypeScript (End-to-End Safety)
TypeScript is not just for the application code; in SST v3, it bridges the gap between **Infrastructure** and **Application**.

* **Infrastructure Layer:** Defined in `sst.config.ts`. TypeScript ensures our AWS resource definitions are valid.
* **Application Layer:** Defined in `app/` and `components/`. TypeScript ensures our logic is sound.
* **The "Magic" Link (`sst-env.d.ts`):**
    * SST automatically generates TypeScript definitions for our cloud resources.
    * **Benefit:** If we define a bucket named `MyBucket` in the config, we get autocomplete for `Resource.MyBucket` in our application code. If we delete the bucket in the config, the application code immediately shows a compilation error. This prevents deploying broken code.

### 8.3 Compilation: The "Where" and "How"
Browsers and AWS Lambda do not understand TypeScript directly. It must be compiled to JavaScript.

1.  **Development (`sst dev`):**
    * Uses **Just-in-Time (JIT)** compilation.
    * Compiles only the files you are currently editing for instant feedback (Hot Module Replacement).
    * Happens locally in memory.

2.  **Production (`sst deploy`):**
    * Uses **Ahead-of-Time (AOT)** compilation.
    * **Step 1 (Type Check):** Scans the entire project for errors. If strict types fail, the deploy aborts (Safety Net).
    * **Step 2 (Build):** Next.js (via OpenNext) bundles the code into optimized chunks.
    * **Step 3 (Adapt):** The code is transformed to run specifically inside **AWS Lambda** environments (Serverless), removing the need for managing virtual machines.