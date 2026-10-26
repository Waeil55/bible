# Agent Guidelines & Rules

## Cloud Run Deployment Standards (Mandatory)

Whenever deploying, configuring, or updating services on Google Cloud Run:
- **Minimum instances**: Always set to `0` (`--min-instances=0`). Never set > 0, to avoid 24/7 idle container billing.
- **Maximum instances**: Always set to `1` or `2` (`--max-instances=2`). This prevents unexpected traffic spikes or loops from spinning up dozens/hundreds of containers.
- **Billing**: Always use **Request-based billing** (CPU is allocated only during request processing, meaning $0 cost when idle). Never use CPU always allocated.
- **Example gcloud command**:
  ```bash
  gcloud run deploy SERVICE_NAME \
    --image IMAGE_URL \
    --min-instances 0 \
    --max-instances 2 \
    --no-cpu-throttling=false
  ```
