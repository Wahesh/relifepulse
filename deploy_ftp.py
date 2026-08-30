"""
ReliefPulse - Automated cPanel FTP/FTPS Deployment Script
Uploads all application files directly to your cPanel hosting account.
"""

import os
import ftplib
import getpass

def deploy_via_ftp():
    print("============================================================")
    print("  ReliefPulse - Automated cPanel FTP Deployment")
    print("============================================================\n")

    host = input("cPanel FTP Host (e.g. ftp.yourdomain.com or server IP): ").strip()
    user = input("cPanel FTP Username: ").strip()
    password = getpass.getpass("cPanel FTP Password: ")
    remote_dir = input("Remote Target Directory (default: /public_html): ").strip() or "/public_html"

    local_root = os.path.dirname(os.path.abspath(__file__))

    # Files & directories to upload
    include_files = ['index.html', 'database.sql', 'install.php', 'README.md']
    include_dirs = ['api', 'css', 'js', 'uploads']

    try:
        print(f"\n[*] Connecting to FTP host: {host} ...")
        ftp = ftplib.FTP(host)
        ftp.login(user, password)
        print("[+] Connected & Authenticated successfully!")

        # Navigate to target directory
        try:
            ftp.cwd(remote_dir)
        except Exception:
            print(f"[*] Creating remote directory: {remote_dir}")
            ftp.mkd(remote_dir)
            ftp.cwd(remote_dir)

        print(f"[*] Current Remote Directory: {ftp.pwd()}\n")

        def upload_file(local_path, remote_file_name):
            with open(local_path, 'rb') as f:
                ftp.storbinary(f'STOR {remote_file_name}', f)
                print(f"  + Uploaded: {remote_file_name}")

        def upload_directory(local_dir, remote_sub_dir):
            try:
                ftp.mkd(remote_sub_dir)
            except Exception:
                pass

            ftp.cwd(remote_sub_dir)

            for item in os.listdir(local_dir):
                item_local = os.path.join(local_dir, item)
                if os.path.isfile(item_local):
                    if not item.endswith('.tmp') and not item.startswith('.'):
                        with open(item_local, 'rb') as f:
                            ftp.storbinary(f'STOR {item}', f)
                            print(f"  + Uploaded: {remote_sub_dir}/{item}")
                elif os.path.isdir(item_local):
                    if item not in ['.git', '__pycache__', 'logs']:
                        upload_directory(item_local, item)

            ftp.cwd("..")

        # 1. Upload root files
        for fname in include_files:
            fpath = os.path.join(local_root, fname)
            if os.path.exists(fpath):
                upload_file(fpath, fname)

        # 2. Upload directories
        for dname in include_dirs:
            dpath = os.path.join(local_root, dname)
            if os.path.exists(dpath):
                upload_directory(dpath, dname)

        ftp.quit()
        print("\n[+] Deployment Upload Complete!")
        print("[>] Now open in your browser: https://your-domain.com/install.php")

    except Exception as e:
        print(f"\n[-] Deployment Error: {e}")

if __name__ == '__main__':
    deploy_via_ftp()
