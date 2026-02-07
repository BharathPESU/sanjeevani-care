#!/bin/bash

# ===========================================
# Sanjeevani Care Backend - Deployment Script
# ===========================================
# Deploys to Google Cloud Run with proper setup

set -e

# Colors for output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m' # No Color

echo -e "${GREEN}🏥 Sanjeevani Care Backend Deployment${NC}"
echo "========================================"

# Check if gcloud is installed
if ! command -v gcloud &> /dev/null; then
    echo -e "${RED}❌ gcloud CLI is not installed. Install from: https://cloud.google.com/sdk/docs/install${NC}"
    exit 1
fi

# Get project ID
PROJECT_ID=$(gcloud config get-value project 2>/dev/null)
if [ -z "$PROJECT_ID" ]; then
    echo -e "${YELLOW}⚠️  No project set. Please enter your GCP project ID:${NC}"
    read -r PROJECT_ID
    gcloud config set project "$PROJECT_ID"
fi

echo -e "${GREEN}📦 Project: $PROJECT_ID${NC}"

# Region
REGION="asia-south1"
echo -e "${GREEN}🌍 Region: $REGION${NC}"

# Service account name
SA_NAME="sanjeevani-api"
SA_EMAIL="${SA_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"

echo ""
echo -e "${YELLOW}Step 1: Enabling required APIs...${NC}"
gcloud services enable \
    run.googleapis.com \
    cloudbuild.googleapis.com \
    artifactregistry.googleapis.com \
    secretmanager.googleapis.com \
    firestore.googleapis.com \
    storage.googleapis.com \
    firebase.googleapis.com \
    --quiet

echo ""
echo -e "${YELLOW}Step 2: Creating Artifact Registry repository...${NC}"
gcloud artifacts repositories create sanjeevani-care \
    --repository-format=docker \
    --location=$REGION \
    --description="Sanjeevani Care container images" \
    --quiet 2>/dev/null || echo "Repository already exists"

echo ""
echo -e "${YELLOW}Step 3: Creating service account...${NC}"
gcloud iam service-accounts create $SA_NAME \
    --display-name="Sanjeevani API Service Account" \
    --quiet 2>/dev/null || echo "Service account already exists"

echo ""
echo -e "${YELLOW}Step 4: Granting IAM roles to service account...${NC}"
ROLES=(
    "roles/datastore.user"
    "roles/storage.objectAdmin"
    "roles/secretmanager.secretAccessor"
    "roles/firebase.sdkAdminServiceAgent"
    "roles/logging.logWriter"
    "roles/cloudtrace.agent"
)

for ROLE in "${ROLES[@]}"; do
    gcloud projects add-iam-policy-binding $PROJECT_ID \
        --member="serviceAccount:${SA_EMAIL}" \
        --role="$ROLE" \
        --quiet --no-user-output-enabled
    echo "  ✓ Granted $ROLE"
done

echo ""
echo -e "${YELLOW}Step 5: Creating secrets in Secret Manager...${NC}"

# Check if GEMINI_API_KEY secret exists
if ! gcloud secrets describe gemini-api-key --quiet 2>/dev/null; then
    echo -e "${YELLOW}Enter your Gemini API Key:${NC}"
    read -rs GEMINI_KEY
    echo -n "$GEMINI_KEY" | gcloud secrets create gemini-api-key \
        --data-file=- \
        --replication-policy="automatic" \
        --quiet
    echo "  ✓ Created gemini-api-key secret"
else
    echo "  ✓ gemini-api-key secret already exists"
fi

# Grant service account access to secrets
gcloud secrets add-iam-policy-binding gemini-api-key \
    --member="serviceAccount:${SA_EMAIL}" \
    --role="roles/secretmanager.secretAccessor" \
    --quiet --no-user-output-enabled

echo ""
echo -e "${YELLOW}Step 6: Creating GCS bucket for uploads...${NC}"
BUCKET_NAME="${PROJECT_ID}-uploads"
gsutil mb -l $REGION gs://$BUCKET_NAME 2>/dev/null || echo "Bucket already exists"
gsutil cors set - gs://$BUCKET_NAME << EOF
[
  {
    "origin": ["*"],
    "method": ["GET", "PUT", "POST", "DELETE"],
    "responseHeader": ["Content-Type", "Authorization"],
    "maxAgeSeconds": 3600
  }
]
EOF
echo "  ✓ Bucket gs://$BUCKET_NAME configured"

echo ""
echo -e "${YELLOW}Step 7: Building and deploying to Cloud Run...${NC}"

# Build the Docker image locally and push
docker build -t ${REGION}-docker.pkg.dev/${PROJECT_ID}/sanjeevani-care/api:latest .

# Configure Docker for Artifact Registry
gcloud auth configure-docker ${REGION}-docker.pkg.dev --quiet

# Push the image
docker push ${REGION}-docker.pkg.dev/${PROJECT_ID}/sanjeevani-care/api:latest

# Deploy to Cloud Run
gcloud run deploy sanjeevani-care-api \
    --image=${REGION}-docker.pkg.dev/${PROJECT_ID}/sanjeevani-care/api:latest \
    --region=$REGION \
    --platform=managed \
    --allow-unauthenticated \
    --memory=512Mi \
    --cpu=1 \
    --min-instances=0 \
    --max-instances=10 \
    --concurrency=80 \
    --timeout=300s \
    --set-env-vars="NODE_ENV=production,FIREBASE_PROJECT_ID=${PROJECT_ID},FIREBASE_STORAGE_BUCKET=${PROJECT_ID}.appspot.com,GCS_BUCKET_NAME=${BUCKET_NAME},ALLOWED_ORIGINS=*" \
    --set-secrets="GEMINI_API_KEY=gemini-api-key:latest" \
    --service-account="${SA_EMAIL}" \
    --quiet

echo ""
echo -e "${GREEN}✅ Deployment complete!${NC}"
echo ""

# Get the service URL
SERVICE_URL=$(gcloud run services describe sanjeevani-care-api --region=$REGION --format='value(status.url)')

echo "========================================"
echo -e "${GREEN}🌐 API URL: ${SERVICE_URL}${NC}"
echo "========================================"
echo ""
echo -e "${YELLOW}Test your deployment:${NC}"
echo "  curl ${SERVICE_URL}/health"
echo ""
echo -e "${YELLOW}View logs:${NC}"
echo "  gcloud run logs read sanjeevani-care-api --region=$REGION --limit=50"
echo ""
echo -e "${YELLOW}Update ALLOWED_ORIGINS for production:${NC}"
echo "  gcloud run services update sanjeevani-care-api --region=$REGION \\"
echo "    --set-env-vars=\"ALLOWED_ORIGINS=https://your-frontend-domain.com\""
