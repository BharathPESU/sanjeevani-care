# 🏥 Sanjeevani Care - Backend API

Production-ready backend for the Sanjeevani Care healthcare mobile/web application.

## 📋 Table of Contents

- [Architecture Overview](#architecture-overview)
- [Tech Stack](#tech-stack)
- [Quick Start](#quick-start)
- [GCP Setup Guide](#gcp-setup-guide)
- [API Documentation](#api-documentation)
- [Deployment](#deployment)
- [Security](#security)

---

## 🏗️ Architecture Overview

```
┌─────────────────┐     ┌──────────────────┐     ┌─────────────────┐
│                 │     │                  │     │                 │
│  React Frontend │────▶│  Cloud Run API   │────▶│   Firestore     │
│  (Static Host)  │     │  (Node.js)       │     │   (Database)    │
│                 │     │                  │     │                 │
└─────────────────┘     └──────────────────┘     └─────────────────┘
         │                      │                        │
         │                      ▼                        │
         │              ┌──────────────────┐             │
         │              │                  │             │
         └─────────────▶│ Firebase Auth    │◀────────────┘
                        │ (Authentication) │
                        │                  │
                        └──────────────────┘
                                │
                                ▼
                        ┌──────────────────┐
                        │                  │
                        │ Google Cloud     │
                        │ Storage (Files)  │
                        │                  │
                        └──────────────────┘
                                │
                                ▼
                        ┌──────────────────┐
                        │                  │
                        │  Gemini AI API   │
                        │  (Health Chat)   │
                        │                  │
                        └──────────────────┘
```

---

## 🛠️ Tech Stack

| Component | Technology | Purpose |
|-----------|------------|---------|
| Runtime | Node.js 20 | Server runtime |
| Framework | Express.js | REST API framework |
| Language | TypeScript | Type safety |
| Database | Firestore | NoSQL document database |
| Auth | Firebase Auth | User authentication |
| Storage | Cloud Storage | Medical records, images |
| AI | Gemini API | Health assistant chatbot |
| Hosting | Cloud Run | Serverless containers |
| CI/CD | Cloud Build | Automated deployments |

---

## 🚀 Quick Start

### Prerequisites

- Node.js 20+
- npm or yarn
- Google Cloud account
- Firebase project

### Local Development

1. **Clone and install dependencies:**
   ```bash
   cd backend
   npm install
   ```

2. **Configure environment:**
   ```bash
   cp .env.example .env
   # Edit .env with your values
   ```

3. **Set up Firebase service account:**
   - Go to Firebase Console → Project Settings → Service Accounts
   - Click "Generate new private key"
   - Save as `service-account-key.json` in backend folder
   - Set `GOOGLE_APPLICATION_CREDENTIALS=./service-account-key.json`

4. **Start development server:**
   ```bash
   npm run dev
   ```

5. **Test the API:**
   ```bash
   curl http://localhost:8080/health
   ```

---

## ☁️ GCP Setup Guide

### Step 1: Create GCP Project

```bash
# Install gcloud CLI if not installed
# https://cloud.google.com/sdk/docs/install

# Login to GCP
gcloud auth login

# Create new project
gcloud projects create sanjeevani-care-prod --name="Sanjeevani Care"

# Set as active project
gcloud config set project sanjeevani-care-prod

# Enable billing (required)
# Do this in the GCP Console: https://console.cloud.google.com/billing
```

### Step 2: Enable Required APIs

```bash
# Enable all required APIs
gcloud services enable \
  cloudbuild.googleapis.com \
  run.googleapis.com \
  firestore.googleapis.com \
  storage.googleapis.com \
  secretmanager.googleapis.com \
  artifactregistry.googleapis.com
```

### Step 3: Set Up Firebase

1. **Create Firebase project:**
   - Go to [Firebase Console](https://console.firebase.google.com/)
   - Click "Add Project"
   - Select your GCP project (sanjeevani-care-prod)
   - Enable Google Analytics (optional)

2. **Enable Authentication:**
   - Firebase Console → Authentication → Sign-in method
   - Enable: Email/Password, Google, Phone

3. **Create Firestore Database:**
   - Firebase Console → Firestore Database
   - Click "Create database"
   - Choose "Production mode"
   - Select region: `asia-south1` (Mumbai)

4. **Create Storage Bucket:**
   - Firebase Console → Storage
   - Click "Get started"
   - Accept default rules (we'll update later)

5. **Generate Service Account Key:**
   ```bash
   # Download service account key
   gcloud iam service-accounts keys create service-account-key.json \
     --iam-account=firebase-adminsdk-xxxxx@sanjeevani-care-prod.iam.gserviceaccount.com
   ```

### Step 4: Set Up Secrets

```bash
# Create secrets in Secret Manager
echo -n "your-gemini-api-key" | gcloud secrets create GEMINI_API_KEY --data-file=-

# Grant Cloud Run access to secrets
gcloud secrets add-iam-policy-binding GEMINI_API_KEY \
  --member="serviceAccount:YOUR_PROJECT_NUMBER-compute@developer.gserviceaccount.com" \
  --role="roles/secretmanager.secretAccessor"
```

### Step 5: Deploy Firestore Rules

```bash
# Install Firebase CLI
npm install -g firebase-tools

# Login to Firebase
firebase login

# Deploy rules
firebase deploy --only firestore:rules,storage
```

### Step 6: Deploy to Cloud Run

```bash
# Build and deploy manually (first time)
gcloud run deploy sanjeevani-care-api \
  --source . \
  --region asia-south1 \
  --allow-unauthenticated \
  --set-env-vars "NODE_ENV=production,FIREBASE_PROJECT_ID=sanjeevani-care-prod" \
  --set-secrets "GEMINI_API_KEY=GEMINI_API_KEY:latest"

# Or use Cloud Build (automated)
gcloud builds submit --config cloudbuild.yaml
```

---

## 📚 API Documentation

### Base URL
- **Development:** `http://localhost:8080`
- **Production:** `https://sanjeevani-care-api-xxxxx.run.app`

### Authentication

All protected endpoints require a Firebase ID token:

```
Authorization: Bearer <firebase-id-token>
```

### Endpoints

#### Health Check
```
GET /health
GET /health/ready
```

#### Profile
```
GET    /api/profile              # Get user profile
PUT    /api/profile              # Update profile
POST   /api/profile/emergency-contacts
DELETE /api/profile/emergency-contacts/:id
```

#### Doctors
```
GET /api/doctors                 # List/search doctors
GET /api/doctors/specialties     # Get specialties
GET /api/doctors/:id             # Get doctor details
GET /api/doctors/:id/slots?date= # Get available slots
```

#### Appointments
```
POST   /api/appointments         # Book appointment
GET    /api/appointments         # List appointments
GET    /api/appointments/:id     # Get appointment
PATCH  /api/appointments/:id     # Update appointment
POST   /api/appointments/:id/cancel
```

#### Medicines
```
POST   /api/medicines            # Add medicine
GET    /api/medicines            # List medicines
GET    /api/medicines/today      # Today's schedule
GET    /api/medicines/next-dose  # Next upcoming dose
GET    /api/medicines/:id        # Get medicine
PUT    /api/medicines/:id        # Update medicine
DELETE /api/medicines/:id        # Delete medicine
POST   /api/medicines/:id/log    # Log intake
```

#### Medical Records
```
POST   /api/records              # Upload record (multipart)
GET    /api/records              # List records
GET    /api/records/counts       # Counts by type
GET    /api/records/:id          # Get record
PUT    /api/records/:id          # Update metadata
DELETE /api/records/:id          # Delete record
```

#### AI Chat
```
POST /api/chat/message           # Send message
GET  /api/chat/sessions          # List sessions
GET  /api/chat/sessions/:id/messages
POST /api/chat/sessions/:id/end
POST /api/chat/analyze-document  # Analyze medical doc
```

---

## 🔒 Security

### Implemented Security Measures

1. **Authentication**
   - Firebase Authentication with ID token verification
   - All sensitive endpoints require authentication

2. **Authorization**
   - Users can only access their own data
   - Row-level security in Firestore rules

3. **API Security**
   - Helmet.js security headers
   - CORS configuration
   - Rate limiting (100 requests/15 minutes)
   - Input validation with Zod

4. **Data Security**
   - Firestore security rules
   - Cloud Storage access control
   - No sensitive data in logs

5. **Infrastructure Security**
   - Secrets in Secret Manager
   - Non-root Docker container
   - HTTPS only (Cloud Run)

### HIPAA Considerations

For healthcare apps handling PHI:

- [ ] Enable Cloud Audit Logs
- [ ] Set up VPC Service Controls
- [ ] Configure data retention policies
- [ ] Sign BAA with Google Cloud
- [ ] Enable Cloud KMS for encryption at rest

---

## 📁 Project Structure

```
backend/
├── src/
│   ├── config/          # Configuration
│   │   ├── env.ts       # Environment variables
│   │   └── firebase.ts  # Firebase initialization
│   │
│   ├── middleware/      # Express middleware
│   │   ├── auth.ts      # Authentication
│   │   └── errorHandler.ts
│   │
│   ├── routes/          # API routes
│   │   ├── index.ts
│   │   ├── profile.ts
│   │   ├── doctors.ts
│   │   ├── appointments.ts
│   │   ├── medicines.ts
│   │   ├── records.ts
│   │   └── chat.ts
│   │
│   ├── services/        # Business logic
│   │   ├── profileService.ts
│   │   ├── doctorService.ts
│   │   ├── appointmentService.ts
│   │   ├── medicineService.ts
│   │   ├── recordsService.ts
│   │   └── chatService.ts
│   │
│   ├── types/           # TypeScript types
│   │   └── index.ts
│   │
│   ├── utils/           # Utilities
│   │   ├── errors.ts
│   │   ├── logger.ts
│   │   └── validators.ts
│   │
│   └── index.ts         # Entry point
│
├── firestore.rules      # Firestore security rules
├── storage.rules        # Cloud Storage rules
├── firestore.indexes.json
├── Dockerfile
├── cloudbuild.yaml
├── package.json
└── tsconfig.json
```

---

## 🧪 Testing

```bash
# Run tests
npm test

# Seed test data (development only)
curl -X POST http://localhost:8080/api/doctors/seed
```

---

## 📈 Monitoring

### Cloud Run Monitoring
- Go to Cloud Run Console
- View metrics: Request count, latency, errors
- Set up alerts for error rates

### Logging
- Cloud Logging automatically captures all logs
- Filter by severity: ERROR, WARNING, INFO

### Custom Alerts
```bash
# Create alert policy for high error rate
gcloud alpha monitoring policies create \
  --display-name="High Error Rate" \
  --condition="..." 
```

---

## 💰 Cost Estimation

| Service | Free Tier | Estimated Cost |
|---------|-----------|----------------|
| Cloud Run | 2M requests/month | ~$5-20/month |
| Firestore | 50K reads/day | ~$5-15/month |
| Cloud Storage | 5GB | ~$1-5/month |
| Gemini API | Pay per token | ~$10-30/month |

**Total estimated cost:** $20-70/month for a startup

---

## 🚨 Troubleshooting

### Common Issues

1. **Firebase token verification fails**
   - Ensure `GOOGLE_APPLICATION_CREDENTIALS` is set
   - Verify service account has required permissions

2. **Firestore permission denied**
   - Deploy firestore.rules: `firebase deploy --only firestore:rules`
   - Check if user is authenticated

3. **Cloud Run deployment fails**
   - Check Cloud Build logs
   - Verify Dockerfile builds locally

---

## 📞 Support

For issues, create a GitHub issue or contact the development team.

---

**Built with ❤️ for Indian healthcare**
