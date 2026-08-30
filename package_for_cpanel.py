"""
ReliefPulse - 1-Click cPanel Packaging Script
Creates a clean, production-ready 'reliefpulse_deploy.zip' archive.
"""

import os
import zipfile
import shutil

def package_project():
    root_dir = os.path.dirname(os.path.abspath(__file__))
    output_zip = os.path.join(root_dir, 'reliefpulse_deploy.zip')

    print("[*] Packaging ReliefPulse for cPanel deployment...")
    print(f"[*] Source Directory: {root_dir}")

    # Files and folders to include
    include_files = [
        'index.html',
        'database.sql',
        'README.md',
        'install.php',
        'deploy.php'
    ]

    include_dirs = [
        'api',
        'css',
        'js',
        'uploads'
    ]

    # Remove existing zip if present
    if os.path.exists(output_zip):
        os.remove(output_zip)

    # Ensure uploads directory and .htaccess exist
    uploads_dir = os.path.join(root_dir, 'uploads')
    if not os.path.exists(uploads_dir):
        os.makedirs(uploads_dir, exist_ok=True)
    
    htaccess_path = os.path.join(uploads_dir, '.htaccess')
    if not os.path.exists(htaccess_path):
        with open(htaccess_path, 'w') as f:
            f.write("# Prevent execution of any scripts in the uploads directory\n<FilesMatch \"(?i)\\.(php|phtml|php3|php4|php5|php7|php8|phps|pl|py|cgi|sh|asp|aspx|exe|bat|cmd)$\">\n    Order Deny,Allow\n    Deny from all\n</FilesMatch>\nOptions -Indexes -ExecCGI\n")

    total_files = 0

    with zipfile.ZipFile(output_zip, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # Add root files
        for fname in include_files:
            fpath = os.path.join(root_dir, fname)
            if os.path.exists(fpath):
                zipf.write(fpath, arcname=fname)
                print(f"  + Added: {fname}")
                total_files += 1

        # Add directories recursively
        for dname in include_dirs:
            dpath = os.path.join(root_dir, dname)
            if os.path.exists(dpath):
                for root, _, files in os.walk(dpath):
                    for file in files:
                        full_path = os.path.join(root, file)
                        rel_path = os.path.relpath(full_path, root_dir)
                        if '.git' in rel_path or '__pycache__' in rel_path or rel_path.endswith('.tmp') or rel_path in ['api/config.php', 'api\\config.php']:
                            continue
                        zipf.write(full_path, arcname=rel_path)
                        print(f"  + Added: {rel_path}")
                        total_files += 1

    zip_size_kb = os.path.getsize(output_zip) / 1024
    print("\n[+] Packaging Complete!")
    print(f"[+] Output File: {output_zip} ({zip_size_kb:.1f} KB, {total_files} files)")
    print("\n[>] How to deploy to cPanel:")
    print("  1. Log in to cPanel -> File Manager -> public_html/")
    print("  2. Upload 'reliefpulse_deploy.zip' and click 'Extract'")
    print("  3. Open 'https://your-domain.com/install.php' in your browser to configure DB and start!")

if __name__ == '__main__':
    package_project()
