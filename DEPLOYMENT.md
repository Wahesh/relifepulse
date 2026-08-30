# 🚀 ReliefPulse Automated CI/CD & Deployment Guide

This repository includes fully automated **GitHub Actions CI/CD workflows** to test, validate, and deploy ReliefPulse to your servers on every Git push.

---

## 📋 Overview of Workflows

| Workflow | File | Trigger | Purpose |
| :--- | :--- | :--- | :--- |
| **CI & Quality Checks** | `.github/workflows/ci.yml` | `push`, `pull_request` | Lints PHP across 7.4–8.3, validates database schema and security configurations. |
| **cPanel / FTP Deploy** | `.github/workflows/deploy-ftp.yml` | `push` to `main`, manual | Synchronizes production code to cPanel or shared hosting over FTP/FTPS. |
| **VPS / SSH Deploy** | `.github/workflows/deploy-ssh.yml` | `push` to `main`, manual | Syncs code to Linux VPS via Rsync/SSH and configures file permissions. |

---

## 🔑 Step 1: Configure GitHub Repository Secrets

To enable automated deployment, configure your credentials in GitHub:

1. Open your repository on GitHub: `https://github.com/Wahesh/relifepulse`
2. Go to **Settings** ➔ **Secrets and variables** ➔ **Actions**.
3. Click **New repository secret** for each required variable below:

### For cPanel / Shared Hosting (FTP Deployment)

| Secret Name | Description | Example Value |
| :--- | :--- | :--- |
| `FTP_SERVER` | Your FTP server hostname or IP address | `ftp.yourdomain.com` or `192.0.2.1` |
| `FTP_USERNAME` | Your cPanel or FTP user account | `relief_ftp_user` |
| `FTP_PASSWORD` | The password for your FTP account | `YourStrongPassword123` |
| `FTP_SERVER_DIR` *(Optional)* | Remote directory where files should go | `/public_html/` or `/public_html/relief/` |
| `FTP_PORT` *(Optional)* | FTP port (default is 21) | `21` |

---

### For VPS / Dedicated / Cloud Servers (SSH Deployment)

| Secret Name | Description | Example Value |
| :--- | :--- | :--- |
| `SSH_HOST` | Server IP or domain name | `192.0.2.50` or `vps.yourdomain.com` |
| `SSH_USER` | SSH username | `ubuntu` or `root` |
| `SSH_KEY` | Private SSH Key content (`id_rsa` or `id_ed25519`) | `-----BEGIN OPENSSH PRIVATE KEY----- ...` |
| `SSH_TARGET_DIR` *(Optional)* | Path on the server where the app lives | `/var/www/html/` |
| `SSH_PORT` *(Optional)* | SSH port (default is 22) | `22` |

> [!TIP]
> **To generate an SSH Key pair for GitHub Actions:**
> ```bash
> ssh-keygen -t ed25519 -C "github-actions-deploy" -f ./deploy_key
> ```
> - Add the **public key** (`deploy_key.pub`) to your server's `~/.ssh/authorized_keys`.
> - Paste the **private key** (`deploy_key`) into GitHub Secrets as `SSH_KEY`.

---

## 🚀 Step 2: Triggering Deployments

### Automated Push Deployment:
Any commit pushed to the `main` or `master` branch will automatically run tests and trigger the deployment workflow.

```bash
git add .
git commit -m "Update application features"
git push origin main
```

### Manual Trigger (Workflow Dispatch):
1. In your GitHub repository, navigate to the **Actions** tab.
2. Select **Deploy to cPanel / FTP** or **Deploy to VPS / Cloud via SSH** from the left sidebar.
3. Click **Run workflow** ➔ Select branch (`main`) ➔ Click **Run workflow**.

---

## 🛠️ Step 3: Initial Database Setup After First Deployment

Once files are synchronized to your hosting server:
1. Open your browser and navigate to:
   ```
   https://your-domain.com/install.php
   ```
2. Enter your MySQL database credentials (Database Host, Database Name, User, and Password).
3. The installer will automatically write `api/config.php` and import `database.sql`.
4. Delete `install.php` after setup is complete for security.

---

## 🔒 Security Best Practices

- **Never commit credentials** into git repository files.
- The `.gitignore` file automatically excludes logs, temporary files, and local sensitive data.
- Upload security is maintained with `uploads/.htaccess` which prevents PHP/script execution within the uploads folder.
