# ☁️ Cloud Drive (Google Drive-like)

A cloud-based file storage system built using:

* Node.js (Backend)
* AWS S3 (Storage)
* Docker (Containerization)
* Nginx (Frontend hosting)

---

## 🚀 Features

* Upload files to AWS S3
* View all uploaded files
* Delete files from S3
* Fully Dockerized (frontend + backend)

---

## 🛠️ Setup Instructions

### 1. Clone the repo

```bash
git clone https://github.com/YOUR_USERNAME/cloud-drive.git
cd cloud-drive
```

### 2. Run with Docker

```bash
docker compose up --build
```

---

## 🌐 Access App

Open in browser:

```
http://localhost
```

---

## ⚠️ AWS Setup (IMPORTANT)

This project requires AWS S3 access.

### Option 1 (Recommended)

Attach an IAM Role to your EC2 instance:

* Policy: `AmazonS3FullAccess`

### Option 2 (Local Machine)

Run:

```bash
aws configure
```

---

## 📁 Project Structure

```
frontend → UI (HTML, CSS, JS)
backend → Node.js API
S3 → File storage
```

---

## 🧠 Architecture

Browser → Nginx → Node.js → AWS S3

---

## 📌 Author

Abhishek Patade

