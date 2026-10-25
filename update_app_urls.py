import re

def update_app_js():
    path = "static/app.js"
    with open(path, "r", encoding="utf-8") as f:
        content = f.read()

    # Replace fetch('/api/...' with fetch(getApiUrl('/api/...'
    # and fetch(`/api/...` with fetch(getApiUrl(`/api/...`
    content = re.sub(r"fetch\('(/api/[^']+)'", r"fetch(getApiUrl('\1')", content)
    content = re.sub(r"fetch\(`(/api/[^`]+)`", r"fetch(getApiUrl(`\1`)", content)
    
    with open(path, "w", encoding="utf-8") as f:
        f.write(content)
    print("Updated static/app.js successfully!")

if __name__ == "__main__":
    update_app_js()
