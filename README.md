# ReliefPulse | Humanitarian Need Assessment & Dispatch Logistics Portal

An enterprise-grade, responsive emergency management platform built for **PHP (7.4 - 8.3) and MySQL (5.7+ / MariaDB 10.2+)** on standard **Port 80 (cPanel / Apache / Nginx / LiteSpeed)** with an interactive **HTML5/CSS3/JavaScript** frontend.

---

## 🌟 Core System Capabilities

1. **Structured Needs Assessment & Intake**:
   - **Sectors**: Power & Emergency Lighting, Food Rations & Potable Water, Search & Rescue / Medical Aid, Emergency Shelter & Bedding, Specialized Supplies (e.g. cold-chain insulin, infant nutrition), Sanitation & Public Health.
   - **Triage Priorities**: Priority 1 (Life Safety / Critical), Priority 2 (High Urgency - 24h), Priority 3 (Medium - 48-72h), Priority 4 (Standard Supply).
   - **Itemized Manifest**: Dynamic line-item entry specifying items, quantities, units, and technical specifications.
   - **Demographic Context**: Total population count and vulnerable populations breakdown (infants, elderly, injured, pregnant).
   - **Tentative GIS Coordinates**: Drag-and-drop Leaflet map pin, device GPS integration, spatial uncertainty perimeters (Exact, ±500m, ±2km), and terrain access notes.
   - **Field Photo Attachment**: Situation photo uploads or remote image URLs with client-side preview.

2. **Public Operations Dashboard**:
   - **Live Metric Aggregate Counters**: Total Assessed, Priority 1 Critical, Dispatched In-Transit, Handover Verified, Total Impacted Population.
   - **Interactive GIS Map**: Urgency-coded custom pins, in-transit pulsing indicators, tentative spatial boundary circles, and popup cards.
   - **Multi-attribute Query Engine**: Instant text search across items, locations, vehicles, and contacts; sector filter chips; status and priority selectors.
   - **Layout Modes**: Split Map/List, Full Map, and Full Records Grid.

3. **Logistics Dispatch & In-Transit Tracking**:
   - **Operational Workflow**: `Open` ➔ `Scheduled for Dispatch` ➔ `Dispatched / In Transit` ➔ `Partially Delivered` ➔ `Delivered & Resolved`.
   - **Dispatch Scheduling**: Scheduled departure timestamp, vehicle/craft designation, driver contact / VHF radio channel, Estimated Arrival Time (ETA), and transit notes.
   - **Departure Verification**: Real-time transit status updates with cargo loading photos.

4. **Field Collaboration & Verification**:
   - Public and volunteer status reporting thread with image attachments.
   - 5-Stage visual lifecycle tracker (`Recorded` ➔ `Verified` ➔ `Scheduled` ➔ `Dispatched` ➔ `Resolved`).
   - Official coordinator action log with immutable timestamps.

5. **Handover & Fulfillment Closure**:
   - Formal resolution modal recording delivering taskforce/NGO, itemized delivery summary, remarks, and on-site distribution proof photo.
   - Archives record with green verified status badge.

---

## 🔒 Security Architecture

- **True Prepared Statements**: All SQL queries execute via PDO with `ATTR_EMULATE_PREPARES => false`.
- **Upload Hardening**:
  - MIME type inspection via `finfo_file` and header validation via `getimagesize()`.
  - Cryptographically randomized file names.
  - `uploads/.htaccess` prohibiting PHP script execution inside the media folder.
- **XSS Prevention**: Strict input sanitization (`cleanStr()`) and HTML entity escaping on the client.
- **Security Headers**: `X-Content-Type-Options: nosniff`, `X-Frame-Options: SAMEORIGIN`, `X-XSS-Protection: 1; mode=block`, and `Referrer-Policy`.
- **Zero Absolute Port Hardcoding**: All endpoints and static assets utilize relative paths (`api/...`, `css/...`, `js/...`), ensuring instant execution on port 80, port 443, subdomains, or subdirectories.

---

## 🤖 Automated CI/CD Deployment (GitHub Actions)

This repository includes continuous integration and automated deployment workflows:
- **cPanel / Shared Hosting**: Auto-deploys via FTP/FTPS on push (`.github/workflows/deploy-ftp.yml`).
- **VPS / Cloud Servers**: Auto-deploys via SSH/Rsync on push (`.github/workflows/deploy-ssh.yml`).
- **PHP Matrix Quality Checks**: Tests across PHP 7.4, 8.0, 8.1, 8.2, 8.3 (`.github/workflows/ci.yml`).

👉 **Read the full [Deployment Guide](file:///d:/NeedAssessment/DEPLOYMENT.md) for secrets and setup instructions.**

---

## 🚀 Manual 3-Step cPanel Deployment Guide

### Step 1: Copy Files to cPanel
Copy or upload all files from this directory into your cPanel `public_html/` directory (or a subfolder such as `public_html/relief/`):
```
├── index.html
├── database.sql
├── uploads/
│   └── .htaccess
├── api/
│   ├── config.php
│   ├── setup.php
│   ├── needs.php
│   ├── admin.php
│   ├── comments.php
│   ├── stats.php
│   └── upload.php
├── css/
└── js/
```

### Step 2: Create MySQL Database in cPanel
1. In cPanel, navigate to **MySQL Database Wizard**.
2. Create a database (e.g. `cpaneluser_relief_db`).
3. Create a user (e.g. `cpaneluser_dbuser`) with a strong password.
4. Assign **ALL PRIVILEGES** to the user.

### Step 3: Configure Database Credentials
Open `api/config.php` in the cPanel File Manager Code Editor and enter your credentials (lines 27–31):
```php
define('DB_HOST', 'localhost');
define('DB_PORT', '3306');
define('DB_NAME', 'cpaneluser_relief_db');
define('DB_USER', 'cpaneluser_dbuser');
define('DB_PASS', 'YourStrongPasswordHere');
```

### Step 4: 1-Click Database Setup
Open in your browser:
```
http://your-domain.com/api/setup.php
```
*(Or import `database.sql` directly into phpMyAdmin).*

The platform is immediately live, secure, and operational!
