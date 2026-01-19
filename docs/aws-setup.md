# AWS Multi-Account Setup & SST V3 Configuration Guide

**Date:** January 2026
**Context:** Setting up a professional AWS architecture for SST V3 using AWS Organizations, IAM Identity Center (SSO), and WSL (Ubuntu).

---

## 1. Architecture Overview



You have moved away from a "Single Account" model to a professional **Multi-Account Strategy**. This hierarchy ensures security, billing isolation, and production safety.

### The Hierarchy
* **Root (Management Account):**
    * *Purpose:* Billing aggregation, User Management (SSO), and Organization Policies.
    * *Security:* No resources (EC2, Lambda, databases) are deployed here. Access is restricted.
* **Member Accounts (Workloads):**
    * **Dev Account:** A sandbox environment for testing and active development.
    * **Prod Account:** A locked-down environment for live user traffic.
* **IAM Identity Center (The Gatekeeper):**
    * Instead of creating IAM Users with permanent access keys (Access Key ID / Secret Access Key) for every account, you use **Single Sign-On (SSO)**.
    * You log in once to a central portal and assume a temporary role (`AdministratorAccess`) in the target account.

---

## 2. Global Cloud Setup (Detailed Walkthrough)

These are the exact steps performed in the AWS Console to build the infrastructure above.

### Phase 1: Organization & Identity Foundation

#### Step 1: Create the Organization
1.  Logged into the **AWS Management Console** using the **Root Email**.
2.  Navigated to **AWS Organizations**.
3.  Clicked **Create an organization**.
    * *Result:* The current account automatically became the **Management Account**.

#### Step 2: Enable IAM Identity Center
1.  Navigated to **IAM Identity Center** (formerly AWS SSO).
2.  **Region Selection:** Verified the region was set to **US East (N. Virginia) us-east-1**.
    * *Note:* This service is regional. You must always configure your CLI to look for the service in this specific region.
3.  Clicked **Enable**.
4.  **Access Portal:** Customized the URL to make it memorable (e.g., `https://[your-company].awsapps.com/start`) and bookmarked it.

### Phase 2: User & Permissions Management

#### Step 3: Create the Admin User
Instead of using the Root account for daily tasks, you created a dedicated SSO user.
1.  In Identity Center, went to **Users** > **Add user**.
2.  **Details:** Used your work email (`josue...@...`) as the username.
3.  **Groups:** Skipped adding groups for now.
4.  **Password:** Triggered an email invitation to set your password.

#### Step 4: Define Permission Sets
A Permission Set acts as a template of rights that can be assigned to users.
1.  Navigated to **Permission sets** > **Create permission set**.
2.  Selected **Predefined permission set** > **AdministratorAccess**.
3.  **Session Duration:** Changed from 1 hour to **12 hours**.
    * *Benefit:* This prevents the CLI from timing out constantly, allowing you to work a full day with a single login.

### Phase 3: Account Factory & Assignment

#### Step 5: Create Workload Accounts
You used "AWS Organizations" to generate new accounts without needing unique credit cards or phone numbers for each.
1.  Navigated back to **AWS Organizations**.
2.  Clicked **Add an AWS account**.
3.  **Dev Account:**
    * Name: `[company]-dev`
    * Email: Used an alias `aws+dev@gmail.com` (All emails forward to your main inbox).
4.  **Prod Account:**
    * Name: `[company]-prod`
    * Email: Used an alias `aws+prod@gmail.com`.

#### Step 6: Assign Access (The "Glue")
You explicitly granted your User access to the specific accounts using the Permission Set created earlier.
1.  Returned to **IAM Identity Center** > **AWS Accounts**.
2.  Selected an account (e.g., `Dev`).
3.  Clicked **Assign users or groups**.
4.  Selected your **User** -> clicked Next.
5.  Selected the **AdministratorAccess** permission set -> clicked Submit.
6.  *Repeated this step for the Production account and the Management account.*

---

## 3. Local Environment Setup (WSL/Linux)

After configuring the cloud, you configured your local machine to talk to it.

### Step 1: Install AWS CLI (Linux)
Since you are using WSL (Ubuntu), you installed the Linux version of the CLI:

```bash
# Download the installation file
curl "https://awscli.amazonaws.com/awscli-exe-linux-x86_64.zip" -o "awscliv2.zip"

# Unzip the package
unzip awscliv2.zip

# Install with sudo permissions
sudo ./aws/install
```

### Step 2: Configure `~/.aws/config`
Instead of running the interactive wizard (`aws configure sso`), you manually edited the config file for better control over profile naming.

**File Location:** `~/.aws/config`

**The Structure:**
1.  **`[sso-session]`**: Defines *where* to log in (URL & Region).
2.  **`[profile]`**: Defines *which account* to access using that session.

**Final Configuration:**
```ini
# 1. THE SESSION (Links to Phase 1, Step 2)
[sso-session acme]
sso_start_url = https://[YOUR-ID].awsapps.com/start
sso_region = us-east-1
sso_registration_scopes = sso:account:access

# 2. DEV PROFILE (Links to Phase 3, Step 5)
[profile acme-dev]
sso_session = acme
sso_account_id = 819720040576
sso_role_name = AdministratorAccess
region = us-east-1

# 3. PROD PROFILE (Links to Phase 3, Step 5)
[profile acme-production]
sso_session = acme
sso_account_id = 488339498083
sso_role_name = AdministratorAccess
region = us-east-1
```

---

## 3. Project-Specific Setup (Per Repository)

**Critical Concept:** Unlike the AWS CLI config (which is global), SST configuration is **local** to every new project/repository. You must repeat these steps for every new app you build.

### Step 1: Initialize Node Project
If starting from scratch, create the `package.json` file:
```bash
npm init -y
npm install sst
```

### Step 2: Enable ES Modules (Crucial for SST v3)
SST v3 uses modern JavaScript modules. You must explicitly tell Node.js to use them.
Open `package.json` and add `"type": "module"`.

```json
{
  "name": "my-app",
  "version": "1.0.0",
  "type": "module",  <-- ADD THIS LINE
  "scripts": { ... }
}
```

### Step 3: Install Type Definitions
To fix TypeScript errors (like `Cannot find name '$config'`), generate the internal SST types.
*Run this command whenever you clone a repo or start a new one:*

```bash
npx sst install
```

### Step 4: Configure `sst.config.ts`
This file directs SST to use the specific AWS profiles we set up in Section 2.
**Note:** The first line `/// <reference ... />` is mandatory for TypeScript to recognize `$config`.

```typescript
/// <reference path="./.sst/platform/config.d.ts" />

export default $config({
  app(input) {
    return {
      name: "my-sst-app",
      home: "aws",
      providers: {
        aws: {
          // Dynamic profile switching
          profile: input.stage === "production" ? "acme-production" : "acme-dev"
        }
      }
    };
  },
  async run() {
    // Your resources
  }
});
```

### Step 5: Git Ignore Rules
Never commit the `.sst` folder. It is generated locally by `npx sst install`.
**File:** `.gitignore`
```text
node_modules
.sst
.open-next
```

---

## 4. Daily Workflow

### 1. Authenticate (Once every 12 hours)
This opens a browser window to approve access.
```bash
aws sso login --sso-session acme
```

### 2. Develop (Local Stage)
Deploys to your personal/dev environment (uses `acme-dev` profile).
```bash
npx sst dev
```

### 3. Deploy to Production
Deploys to the live environment (uses `acme-production` profile).
```bash
npx sst deploy --stage production
```

---

## 5. Troubleshooting Archive

#### Issue A: "The specified sso-session does not exist"
* **Cause:** The `[sso-session ...]` block was missing from `~/.aws/config`.
* **Fix:** Ensure `~/.aws/config` has the session block defined *before* the profiles that reference it.

#### Issue B: "EROFS: read-only file system"
* **Cause:** WSL (Windows Subsystem for Linux) lost connection to the file system.
* **Fix:**
    1.  Close VS Code.
    2.  Open PowerShell.
    3.  Run `wsl --shutdown`.
    4.  Restart WSL.

#### Issue C: "ECMAScript imports... verbatimModuleSyntax"
* **Cause:** Project is defaulting to CommonJS, but SST v3 uses ES Modules.
* **Fix:** Add `"type": "module"` to `package.json`.

#### Issue D: "Cannot find name '$config'"
* **Cause:** TypeScript cannot find the global definitions because the `.sst` folder is missing or not referenced.
* **Fix:**
    1.  Run `npx sst install` (Not `init`).
    2.  Add `/// <reference path="./.sst/platform/config.d.ts" />` to the top of `sst.config.ts`.

#### Issue E: "SST project already exists"
* **Cause:** Running `npx sst init` on a folder that already has config files.
* **Fix:** Use `npx sst install` instead to hydrate the environment without overwriting files.